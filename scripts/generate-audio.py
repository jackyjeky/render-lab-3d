#!/usr/bin/env python3
"""Generate episode voiceover and word-level Whisper timestamps."""

import argparse
import io
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

if __package__:
    from . import generate_audio_v4 as tts_engine
else:
    import generate_audio_v4 as tts_engine

SAMPLE_RATE = 24000
CHANNELS = 1
SAMPLE_WIDTH = 2
DEFAULT_PAUSE_AFTER_SHOT_MS = 120
MIN_AUDIO_RMS_DBFS = -70.0


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def wave_metrics(audio: bytes) -> dict[str, int | float]:
    try:
        with wave.open(io.BytesIO(audio), "rb") as stream:
            sample_rate = stream.getframerate()
            channels = stream.getnchannels()
            sample_width = stream.getsampwidth()
            frame_count = stream.getnframes()
            if stream.getcomptype() != "NONE":
                raise RuntimeError("WAV audio is not uncompressed PCM")
            pcm = stream.readframes(frame_count)
    except (EOFError, wave.Error) as error:
        raise RuntimeError("Invalid or truncated WAV audio") from error
    expected_size = frame_count * channels * sample_width
    if sample_rate <= 0 or channels <= 0 or frame_count <= 0 or len(pcm) != expected_size:
        raise RuntimeError("WAV audio has an empty or incomplete PCM payload")
    if sample_width not in {1, 2, 3, 4}:
        raise RuntimeError(f"Unsupported PCM sample width: {sample_width}")

    sample_count = frame_count * channels
    peak = 0
    square_sum = 0
    for index in range(sample_count):
        offset = index * sample_width
        if sample_width == 1:
            sample = pcm[offset] - 128
        else:
            sample = int.from_bytes(pcm[offset:offset + sample_width], "little", signed=True)
        magnitude = abs(sample)
        peak = max(peak, magnitude)
        square_sum += sample * sample
    max_value = float(1 << (sample_width * 8 - 1))
    peak_dbfs = 20 * math.log10(peak / max_value) if peak else float("-inf")
    rms = math.sqrt(square_sum / sample_count) / max_value
    rms_dbfs = 20 * math.log10(rms) if rms else float("-inf")
    return {
        "sample_rate": sample_rate,
        "channels": channels,
        "sample_width": sample_width,
        "frames": frame_count,
        "duration": frame_count / sample_rate,
        "peak_dbfs": peak_dbfs,
        "rms_dbfs": rms_dbfs,
    }


def valid_provider_audio(audio: bytes) -> bool:
    try:
        metrics = wave_metrics(audio)
    except RuntimeError:
        return False
    return metrics["peak_dbfs"] > float("-inf") and metrics["rms_dbfs"] > MIN_AUDIO_RMS_DBFS


def inspect_master_audio(master: Path) -> dict[str, int | float]:
    try:
        size_bytes = master.stat().st_size
        with master.open("rb") as source:
            audio = source.read()
        metrics = wave_metrics(audio)
    except (OSError, RuntimeError) as error:
        raise RuntimeError(f"master_vo.wav is empty or invalid: {error}") from error
    print(
        "master_vo.wav diagnostics: "
        f"size_bytes={size_bytes} duration_s={metrics['duration']:.3f} "
        f"sample_rate={metrics['sample_rate']} channels={metrics['channels']} "
        f"peak_dbfs={metrics['peak_dbfs']:.2f} rms_dbfs={metrics['rms_dbfs']:.2f}"
    )
    if metrics["peak_dbfs"] == float("-inf") or metrics["rms_dbfs"] <= MIN_AUDIO_RMS_DBFS:
        raise RuntimeError(
            f"master_vo.wav is silent or near-silent (RMS {metrics['rms_dbfs']:.2f} dBFS)"
        )
    if (
        metrics["sample_rate"] != SAMPLE_RATE
        or metrics["channels"] != CHANNELS
        or metrics["sample_width"] != SAMPLE_WIDTH
    ):
        raise RuntimeError("master_vo.wav is not PCM 24 kHz mono 16-bit audio")
    return metrics


def normalize_wav(audio: bytes, source: Path, target: Path) -> Path:
    if not tts_engine.is_wave_audio(audio):
        raise RuntimeError("Provider returned invalid WAV audio")
    source.write_bytes(audio)
    try:
        with wave.open(str(source), "rb") as stream:
            is_expected_format = (
                stream.getframerate() == SAMPLE_RATE
                and stream.getnchannels() == CHANNELS
                and stream.getsampwidth() == SAMPLE_WIDTH
                and stream.getcomptype() == "NONE"
            )
    except (EOFError, wave.Error):
        is_expected_format = False
    if is_expected_format:
        shutil.copyfile(source, target)
    else:
        run(
            [
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
                "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-c:a", "pcm_s16le", str(target),
            ]
        )
    return target


def synthesize_provider_segments(
    episode: dict,
    temporary_dir: Path,
    providers: list[str],
    allow_local_fallback: bool,
) -> tuple[list[Path], dict[str, object]]:
    environment = dict(os.environ)
    failures: list[str] = []
    for provider in providers:
        config, skipped = tts_engine.provider_config(provider, environment)
        if config is None:
            skipped_reason = f"{provider}=skip: {skipped}"
            failures.append(skipped_reason)
            print(f"TTS provider fallback: {skipped_reason}", file=sys.stderr)
            continue

        provider_dir = temporary_dir / provider
        provider_dir.mkdir()
        segment_files: list[Path] = []
        segment_results = []
        failure: str | None = None
        for shot in episode["shots"]:
            text = shot["vo"].strip()
            result, statuses = tts_engine.select_provider_audio(
                [provider],
                text,
                env=environment,
                cache_dir=tts_engine.TTS_CACHE_DIR,
                audio_validator=valid_provider_audio,
            )
            if result is None:
                status = statuses[-1][1] if statuses else "provider failed"
                failure = f"shot {shot['id']}: {status[:250]}"
                break

            source = provider_dir / f"shot-{shot['id']:02d}-source.wav"
            normalized = provider_dir / f"shot-{shot['id']:02d}.wav"
            try:
                wave_metrics(result.audio)
                normalize_wav(result.audio, source, normalized)
            except (OSError, RuntimeError, subprocess.CalledProcessError, EOFError, wave.Error) as error:
                failure = f"shot {shot['id']}: {tts_engine.redact_secrets(error, environment)[:250]}"
                break
            segment_files.append(normalized)
            segment_results.append(result)

        if failure is None:
            return segment_files, {
                "vo_provider": provider,
                "vo_model": config.model,
                "vo_voice": config.voice,
                "vo_cached": all(result.cached for result in segment_results),
            }
        safe_failure = f"{provider}={failure[:250]}"
        failures.append(safe_failure)
        print(f"TTS provider fallback: {safe_failure}", file=sys.stderr)

    summary = "; ".join(failures) or "no provider configured"
    if not allow_local_fallback:
        raise RuntimeError(f"All configured API TTS providers failed: {summary}")

    print(f"TTS provider results: {summary}", file=sys.stderr)
    kokoro = tts_engine.load_kokoro()
    voice_name = "am_michael"
    voice = tts_engine.voice_for(kokoro, voice_name)
    local_files: list[Path] = []
    for shot in episode["shots"]:
        source = temporary_dir / f"local-shot-{shot['id']:02d}-source.wav"
        normalized = temporary_dir / f"local-shot-{shot['id']:02d}.wav"
        tts_engine.kokoro_clip(shot["vo"].strip(), source, kokoro, voice, 1.08)
        normalize_wav(source.read_bytes(), source, normalized)
        local_files.append(normalized)
    return local_files, {
        "vo_provider": "kokoro-onnx",
        "vo_model": "kokoro-v1.0.int8",
        "vo_voice": voice_name,
        "vo_cached": False,
    }


def append_pcm(target: wave.Wave_write, source: Path) -> None:
    with wave.open(str(source), "rb") as clip:
        if clip.getframerate() != SAMPLE_RATE or clip.getnchannels() != CHANNELS or clip.getsampwidth() != SAMPLE_WIDTH:
            raise RuntimeError(f"Unexpected WAV format in {source}")
        target.writeframes(clip.readframes(clip.getnframes()))


def frame_count(source: Path) -> int:
    with wave.open(str(source), "rb") as clip:
        return clip.getnframes()


def fit_speech_to_shot(source: Path, target: Path, max_speech_frames: int) -> Path:
    source_frames = frame_count(source)
    if source_frames <= max_speech_frames:
        return source
    if max_speech_frames <= 0:
        raise RuntimeError(f"Shot leaves no time for narration: {source}")
    tempo = source_frames / max_speech_frames
    filters: list[str] = []
    while tempo > 2:
        filters.append("atempo=2")
        tempo /= 2
    filters.append(f"atempo={tempo:.8f}")
    filters.append(f"atrim=duration={max_speech_frames / SAMPLE_RATE:.6f}")
    run(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
            "-af", ",".join(filters),
            "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-c:a", "pcm_s16le", str(target),
        ]
    )
    return target


def extract_words(segments: list[object]) -> list[dict[str, str | float]]:
    words = []
    for segment in segments:
        for item in getattr(segment, "words", None) or []:
            if item.word.strip():
                words.append(
                    {
                        "word": item.word.strip(),
                        "start": round(max(0.0, item.start), 3),
                        "end": round(max(item.start, item.end), 3),
                    }
                )
    return words


def whisper_diagnostics(segments: list[object], info: object, duration: float) -> None:
    diagnostic_segments = [
        {
            "no_speech_prob": getattr(segment, "no_speech_prob", None),
            "text": tts_engine.redact_secrets(getattr(segment, "text", "") or "")[:250],
        }
        for segment in segments[:12]
    ]
    print(
        "faster-whisper diagnostics: "
        f"segments={len(segments)} duration_s={duration:.3f} "
        f"language={getattr(info, 'language', None)} "
        f"segments_detail={json.dumps(diagnostic_segments, ensure_ascii=True)}"
    )


def transcribe_words(master: Path) -> list[dict[str, str | float]]:
    metrics = inspect_master_audio(master)
    print("Transcribing word-level timestamps with faster-whisper base.en (language=en, VAD enabled)...")
    from faster_whisper import WhisperModel

    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    vad_segments_iter, vad_info = model.transcribe(
        str(master),
        word_timestamps=True,
        vad_filter=True,
        language="en",
    )
    vad_segments = list(vad_segments_iter)
    words = extract_words(vad_segments)
    selected_segments = vad_segments
    selected_info = vad_info
    if not words:
        print("faster-whisper returned 0 words with VAD; retrying once with vad_filter=False.")
        raw_segments_iter, raw_info = model.transcribe(
            str(master),
            word_timestamps=True,
            vad_filter=False,
            language="en",
        )
        selected_segments = list(raw_segments_iter)
        selected_info = raw_info
        words = extract_words(selected_segments)
    print(
        f"faster-whisper transcription complete: segments={len(selected_segments)} "
        f"words={len(words)} duration_s={metrics['duration']:.3f} "
        f"language={getattr(selected_info, 'language', None)}"
    )
    if not words:
        whisper_diagnostics(selected_segments, selected_info, metrics["duration"])
        raise RuntimeError(
            "faster-whisper returned no word timestamps after VAD and non-VAD transcription"
        )
    return words


def generate_audio(
    episode_file: Path,
    output_dir: Path | None = None,
    providers: list[str] | None = None,
    allow_local_fallback: bool = False,
) -> dict[str, object]:
    episode = json.loads(episode_file.read_text(encoding="utf-8"))
    episode_id = episode["episode_id"]
    fps = episode["format"]["fps"]
    if not isinstance(fps, int) or fps <= 0:
        raise RuntimeError("Episode format must provide a positive integer fps")
    for shot in episode["shots"]:
        if not shot["vo"].strip():
            raise RuntimeError(f"Shot {shot['id']} has empty narration")
    output_dir = output_dir or Path("build") / episode_id
    output_dir.mkdir(parents=True, exist_ok=True)
    provider_order = providers or tts_engine.parse_provider_list(os.environ.get("TTS_PROVIDERS"))
    master = output_dir / "master_vo.wav"

    with tempfile.TemporaryDirectory(prefix="tts-tmp-", dir=output_dir) as temporary_path:
        temporary_dir = Path(temporary_path)
        segment_files, metadata = synthesize_provider_segments(
            episode,
            temporary_dir,
            provider_order,
            allow_local_fallback,
        )
        temporary_master = temporary_dir / "master_vo.wav"
        with wave.open(str(temporary_master), "wb") as output:
            output.setnchannels(CHANNELS)
            output.setsampwidth(SAMPLE_WIDTH)
            output.setframerate(SAMPLE_RATE)
            for shot, source in zip(episode["shots"], segment_files, strict=True):
                pause_ms = shot.get("pause_after_ms", DEFAULT_PAUSE_AFTER_SHOT_MS)
                if not isinstance(pause_ms, int) or not 0 <= pause_ms <= 3000:
                    raise RuntimeError(f"Shot {shot['id']} pause_after_ms must be between 0 and 3000")
                segment_frames = round(shot["duration_frames"] * SAMPLE_RATE / fps)
                pause_frames = round(SAMPLE_RATE * pause_ms / 1000)
                if pause_frames >= segment_frames:
                    raise RuntimeError(f"Shot {shot['id']} leaves no time for narration")
                fitted_clip = temporary_dir / f"shot-{shot['id']:02d}-fitted.wav"
                clip = fit_speech_to_shot(source, fitted_clip, segment_frames - pause_frames)
                append_pcm(output, clip)
                silence_frames = segment_frames - frame_count(clip)
                if silence_frames < 0:
                    raise RuntimeError(f"Fitted voiceover exceeds the duration for shot {shot['id']}")
                output.writeframes(bytes(silence_frames * SAMPLE_WIDTH))
        temporary_master.replace(master)

    print(
        "VO selection: "
        f"provider={metadata['vo_provider']} model={metadata['vo_model']} "
        f"voice={metadata['vo_voice']} cached={metadata['vo_cached']}"
    )
    words = transcribe_words(master)
    words_path = output_dir / "words.json"
    words_path.write_text(json.dumps(words, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {master} and {words_path} ({len(words)} words)")
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("episode_file", type=Path)
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--tts-providers", help="Comma-separated provider order (default: TTS_PROVIDERS or gemini,fish,elevenlabs)")
    parser.add_argument("--allow-local-fallback", action="store_true", help="Allow Kokoro if every configured API TTS provider fails")
    args = parser.parse_args()
    try:
        providers = tts_engine.parse_provider_list(args.tts_providers or os.environ.get("TTS_PROVIDERS"))
    except ValueError as error:
        parser.error(str(error))
    generate_audio(args.episode_file, args.output_dir, providers, args.allow_local_fallback)


def run_cli() -> None:
    try:
        main()
    except Exception as error:  # Report failures to Actions and retain a nonzero status.
        print(f"Voiceover generation failed: {tts_engine.redact_secrets(error)}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    run_cli()
