#!/usr/bin/env python3
"""Generate episode voiceover and word-level Whisper timestamps."""

import argparse
import json
import os
import subprocess
import sys
import wave
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

SAMPLE_RATE = 24000
CHANNELS = 1
SAMPLE_WIDTH = 2
DEFAULT_PAUSE_AFTER_SHOT_MS = 120


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def request_audio(url: str, headers: dict[str, str], payload: dict) -> bytes:
    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={**headers, "Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=120) as response:
        content_type = response.headers.get("Content-Type", "")
        result = response.read()
    if not result or "application/json" in content_type:
        raise RuntimeError(f"Speech provider returned no audio (content-type {content_type})")
    return result


def fish_audio(text: str, output: Path) -> None:
    voice_id = os.environ.get("FISH_AUDIO_VOICE_ID")
    if not voice_id:
        raise RuntimeError("FISH_AUDIO_API_KEY is set but FISH_AUDIO_VOICE_ID is missing")
    audio = request_audio(
        "https://api.fish.audio/v1/tts",
        {"Authorization": f"Bearer {os.environ['FISH_AUDIO_API_KEY']}"},
        {"text": text, "reference_id": voice_id, "format": "mp3", "mp3_bitrate": 128},
    )
    output.write_bytes(audio)


def elevenlabs(text: str, output: Path) -> None:
    voice_id = os.environ.get("ELEVENLABS_VOICE_ID", "21m00Tcm4TlvDq8ikWAM")
    audio = request_audio(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128",
        {"xi-api-key": os.environ["ELEVENLABS_API_KEY"]},
        {
            "text": text,
            "model_id": "eleven_multilingual_v2",
            "voice_settings": {"stability": 0.42, "similarity_boost": 0.78},
        },
    )
    output.write_bytes(audio)


def edge_tts(text: str, output: Path) -> None:
    run(
        [
            sys.executable,
            "-m",
            "edge_tts",
            "--voice",
            "en-US-JennyNeural",
            "--rate=+8%",
            "--pitch=+2Hz",
            "--text",
            text,
            "--write-media",
            str(output),
        ]
    )


def kokoro_tts(text: str, output: Path) -> None:
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline

    pipeline = KPipeline(lang_code="a")
    chunks = [result[2] for result in pipeline(text, voice="af_bella", speed=1.08) if result[2] is not None]
    if not chunks:
        raise RuntimeError("Kokoro returned no speech audio")
    sf.write(str(output), np.concatenate(chunks), SAMPLE_RATE)


def synthesize(text: str, wav_output: Path, temporary_dir: Path, shot_id: int) -> None:
    failures: list[str] = []
    for name, provider in (
        ("Fish Audio", fish_audio if os.environ.get("FISH_AUDIO_API_KEY") else None),
        ("ElevenLabs", elevenlabs if os.environ.get("ELEVENLABS_API_KEY") else None),
        ("edge-tts", edge_tts),
        ("Kokoro", kokoro_tts),
    ):
        if provider is None:
            continue
        source = temporary_dir / f"shot-{shot_id:02d}-{name.lower().replace(' ', '-')}.audio"
        try:
            provider(text, source)
            if source.suffix == ".audio":
                normalized = temporary_dir / f"shot-{shot_id:02d}.wav"
                run(
                    [
                        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
                        "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-c:a", "pcm_s16le", str(normalized),
                    ]
                )
                source = normalized
            elif source.suffix != ".wav":
                normalized = temporary_dir / f"shot-{shot_id:02d}.wav"
                run(
                    [
                        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
                        "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-c:a", "pcm_s16le", str(normalized),
                    ]
                )
                source = normalized
            wav_output.write_bytes(source.read_bytes())
            print(f"Shot {shot_id}: synthesized with {name}")
            return
        except (HTTPError, URLError, OSError, RuntimeError, subprocess.CalledProcessError, ImportError) as error:
            reason = f"{name}: {error}"
            failures.append(reason)
            print(f"Shot {shot_id}: {reason}; trying next provider", file=sys.stderr)
    raise RuntimeError(f"All voice providers failed for shot {shot_id}: {'; '.join(failures)}")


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


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("episode_file", type=Path)
    parser.add_argument("--output-dir", type=Path)
    args = parser.parse_args()
    episode = json.loads(args.episode_file.read_text(encoding="utf-8"))
    episode_id = episode["episode_id"]
    fps = episode["format"]["fps"]
    if not isinstance(fps, int) or fps <= 0:
        raise RuntimeError("Episode format must provide a positive integer fps")
    output_dir = args.output_dir or Path("build") / episode_id
    output_dir.mkdir(parents=True, exist_ok=True)
    temporary_dir = output_dir / "tts-tmp"
    temporary_dir.mkdir(exist_ok=True)
    master = output_dir / "master_vo.wav"
    try:
        with wave.open(str(master), "wb") as output:
            output.setnchannels(CHANNELS)
            output.setsampwidth(SAMPLE_WIDTH)
            output.setframerate(SAMPLE_RATE)
            for shot in episode["shots"]:
                text = shot["vo"].strip()
                if not text:
                    raise RuntimeError(f"Shot {shot['id']} has empty narration")
                clip = temporary_dir / f"shot-{shot['id']:02d}.wav"
                synthesize(text, clip, temporary_dir, shot["id"])
                pause_ms = shot.get("pause_after_ms", DEFAULT_PAUSE_AFTER_SHOT_MS)
                if not isinstance(pause_ms, int) or not 0 <= pause_ms <= 3000:
                    raise RuntimeError(f"Shot {shot['id']} pause_after_ms must be between 0 and 3000")
                segment_frames = round(shot["duration_frames"] * SAMPLE_RATE / fps)
                pause_frames = round(SAMPLE_RATE * pause_ms / 1000)
                if pause_frames >= segment_frames:
                    raise RuntimeError(f"Shot {shot['id']} leaves no time for narration")
                fitted_clip = temporary_dir / f"shot-{shot['id']:02d}-fitted.wav"
                clip = fit_speech_to_shot(clip, fitted_clip, segment_frames - pause_frames)
                append_pcm(output, clip)
                silence_frames = segment_frames - frame_count(clip)
                if silence_frames < 0:
                    raise RuntimeError(f"Fitted voiceover exceeds the duration for shot {shot['id']}")
                output.writeframes(bytes(silence_frames * SAMPLE_WIDTH))
    finally:
        for file in temporary_dir.iterdir():
            file.unlink()
        temporary_dir.rmdir()

    print("Transcribing word-level timestamps with faster-whisper base.en...")
    from faster_whisper import WhisperModel

    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    segments, _ = model.transcribe(str(master), word_timestamps=True, vad_filter=True)
    words = []
    for segment in segments:
        for item in segment.words or []:
            if item.word.strip():
                words.append(
                    {
                        "word": item.word.strip(),
                        "start": round(max(0.0, item.start), 3),
                        "end": round(max(item.start, item.end), 3),
                    }
                )
    if not words:
        raise RuntimeError("faster-whisper returned no word timestamps")
    (output_dir / "words.json").write_text(json.dumps(words, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {master} and {output_dir / 'words.json'} ({len(words)} words)")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # Report failures to Actions and retain a nonzero status.
        print(f"Voiceover generation failed: {error}", file=sys.stderr)
        sys.exit(1)
