#!/usr/bin/env python3
"""Generate V4.1 voiceover, word timings, CC0 cue mix, and episode audio link."""

import json
import math
import os
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

SAMPLE_RATE = 24000
CHANNELS = 1
SAMPLE_WIDTH = 2
ROOT = Path(__file__).resolve().parent.parent
EPISODE_PATH = ROOT / "episodes" / "ep001.json"
ASSET_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "out"
AUDIO_PATH = Path("out/ep001_audio.wav")


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def ffmpeg() -> str:
    configured = os.environ.get("FFMPEG_PATH")
    if configured:
        return configured
    try:
        bundled = subprocess.check_output(
            ["node", "--input-type=module", "-e", "import ffmpeg from 'ffmpeg-static'; console.log(ffmpeg ?? '')"],
            cwd=ROOT,
            text=True,
        ).strip()
        if bundled:
            return bundled
    except (OSError, subprocess.CalledProcessError):
        pass
    return shutil.which("ffmpeg") or "ffmpeg"


def convert_to_wav(source: Path, target: Path, duration: float | None = None) -> None:
    filters = []
    if duration is not None:
        probe = subprocess.run(
            [ffmpeg(), "-hide_banner", "-i", str(source), "-f", "null", "-"],
            check=False,
            capture_output=True,
            text=True,
        )
        match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", probe.stderr)
        if not match:
            raise RuntimeError(f"FFmpeg could not read audio duration from {source}")
        hours, minutes, seconds = match.groups()
        source_duration = int(hours) * 3600 + int(minutes) * 60 + float(seconds)
        if source_duration > duration:
            tempo = source_duration / duration
            while tempo > 2:
                filters.append("atempo=2")
                tempo /= 2
            filters.append(f"atempo={tempo:.8f}")
        filters.extend(["apad", f"atrim=duration={duration:.6f}"])
    run(
        [
            ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
            *(["-af", ",".join(filters)] if filters else []),
            "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-c:a", "pcm_s16le", str(target),
        ]
    )


def kokoro_clip(text: str, target: Path, pipeline) -> None:
    import numpy as np
    import soundfile as sf

    segments = [result[2] for result in pipeline(text, voice="af_bella", speed=1.0) if result[2] is not None]
    if not segments:
        raise RuntimeError("Kokoro returned no audio")
    sf.write(str(target), np.concatenate(segments), SAMPLE_RATE)


def edge_clip(text: str, target: Path) -> None:
    run(
        [
            sys.executable, "-m", "edge_tts",
            "--voice", "en-US-AndrewNeural",
            "--rate=+0%", "--pitch=+0Hz",
            "--text", text, "--write-media", str(target),
        ]
    )


def wav_frames(source: Path) -> bytes:
    with wave.open(str(source), "rb") as stream:
        if stream.getframerate() != SAMPLE_RATE or stream.getnchannels() != CHANNELS or stream.getsampwidth() != SAMPLE_WIDTH:
            raise RuntimeError(f"Unexpected PCM format: {source}")
        return stream.readframes(stream.getnframes())


def build_voiceover(episode: dict, temporary: Path) -> Path:
    override = next(
        (ASSET_DIR / f"ep001_vo{suffix}" for suffix in (".wav", ".mp3") if (ASSET_DIR / f"ep001_vo{suffix}").is_file()),
        None,
    )
    master = OUT_DIR / "ep001_vo.wav"
    total_frames = episode["shots"][-1]["to"]
    total_seconds = total_frames / episode["fps"]
    if override:
        convert_to_wav(override, master, total_seconds)
        print(f"Using voiceover override: {override.relative_to(ROOT)}")
        return master

    pipeline = None
    try:
        from kokoro import KPipeline
        pipeline = KPipeline(lang_code="a")
        print("Using local Kokoro-82M CPU voiceover")
    except ImportError:
        print("Kokoro is unavailable; using free edge-tts en-US-AndrewNeural", file=sys.stderr)

    with wave.open(str(master), "wb") as output:
        output.setnchannels(CHANNELS)
        output.setsampwidth(SAMPLE_WIDTH)
        output.setframerate(SAMPLE_RATE)
        for index, shot in enumerate(episode["shots"]):
            text = shot["vo"].strip()
            source = temporary / f"shot-{index:02d}.audio"
            normalized = temporary / f"shot-{index:02d}.wav"
            duration = (shot["to"] - shot["from"]) / episode["fps"]
            try:
                if pipeline is None:
                    edge_clip(text, source)
                else:
                    kokoro_clip(text, source, pipeline)
            except (ImportError, OSError, RuntimeError, subprocess.CalledProcessError) as error:
                if pipeline is None:
                    raise RuntimeError(f"Both Kokoro and edge-tts are unavailable at shot {shot['id']}: {error}") from error
                print(f"Kokoro failed on shot {shot['id']}; falling back to edge-tts: {error}", file=sys.stderr)
                pipeline = None
                edge_clip(text, source)
            convert_to_wav(source, normalized, duration)
            pcm = wav_frames(normalized)
            expected = round(duration * SAMPLE_RATE) * SAMPLE_WIDTH * CHANNELS
            if len(pcm) < expected:
                pcm += bytes(expected - len(pcm))
            output.writeframes(pcm[:expected])
    return master


def word_events(master: Path, fps: int, total_frames: int) -> list[dict]:
    try:
        from faster_whisper import WhisperModel
        import numpy as np
    except ImportError as error:
        raise RuntimeError("Install scripts/requirements.txt to transcribe word timestamps locally") from error
    audio_bytes = subprocess.check_output(
        [
            ffmpeg(), "-hide_banner", "-loglevel", "error", "-i", str(master),
            "-f", "f32le", "-ar", "16000", "-ac", "1", "pipe:1",
        ],
        cwd=ROOT,
    )
    audio = np.frombuffer(audio_bytes, dtype="<f4")
    if audio.size == 0:
        raise RuntimeError("FFmpeg returned empty audio for Whisper")
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    segments, _ = model.transcribe(np.asarray(audio), word_timestamps=True, vad_filter=True)
    raw = [
        (item.start, item.end, item.word.strip())
        for segment in segments
        for item in (segment.words or [])
        if item.word and item.word.strip()
    ]
    if not raw:
        raise RuntimeError("Whisper returned no word-level timestamps")
    output = []
    previous_end = 0
    for start_seconds, end_seconds, text in raw:
        start = max(previous_end, round(max(0.0, start_seconds) * fps))
        end = min(total_frames, max(start + 5, math.ceil(max(start_seconds, end_seconds) * fps)))
        if end - start < 5:
            raise RuntimeError("Whisper words cannot fit non-overlapping five-frame subtitle events")
        word = text.upper()
        output.append(
            {
                "start": start,
                "end": end,
                "text": word,
                "accent": word.strip(".,!?;:'\"") in {"BELL", "WARDEN", "SEAL", "SILENCE", "STRIKE"},
            }
        )
        previous_end = end
    return output


def cue_events(episode: dict) -> list[tuple[Path, int, float]]:
    cues = []
    for shot in episode["shots"]:
        for actor in shot["actors"]:
            action = actor["action"]
            if action in {"strike", "slam"}:
                cues.append((ASSET_DIR / "whoosh.wav", shot["from"] + 6, 0.0))
                if shot["action"] != "bell":
                    cues.append((ASSET_DIR / "bronze_bell.wav", shot["from"] + 9, -5.0))
            elif action == "dash":
                cues.append((ASSET_DIR / "whoosh.wav", shot["from"], -3.0))
            elif action == "walk":
                cues.append((ASSET_DIR / "footsteps.wav", shot["from"], -14.0))
        if shot["action"] == "bell":
            cues.append((ASSET_DIR / "bronze_bell.wav", shot["from"] + 9, -2.0))
        elif shot["action"] == "seal":
            cues.append((ASSET_DIR / "bronze_bell.wav", shot["from"], -6.0))
    return cues


def mix_audio(episode: dict, voice: Path) -> None:
    ambient = ASSET_DIR / "dark_ambient.wav"
    cues = cue_events(episode)
    required = [ambient, *(source for source, _, _ in cues)]
    missing = [path for path in required if not path.is_file()]
    if missing:
        raise FileNotFoundError(
            "Missing CC0 audio assets; run scripts/fetch_audio_cc0.mjs first:\n"
            + "\n".join(f" - {path.relative_to(ROOT)}" for path in missing)
        )

    duration = episode["shots"][-1]["to"] / episode["fps"]
    inputs = ["-i", str(voice), "-stream_loop", "-1", "-i", str(ambient)]
    filters = [
        f"[0:a]aresample={SAMPLE_RATE},apad,atrim=duration={duration:.6f},asetpts=PTS-STARTPTS[vo]",
        "[vo]asplit=2[vo_main][vo_side]",
        "[1:a]aresample=24000,volume=0.35[bgm0]",
    ]
    impacts = [
        (shot["from"] + 9) / episode["fps"]
        for shot in episode["shots"]
        if shot["action"] in {"slam", "impact"}
    ]
    bed = "bgm0"
    for index, impact in enumerate(impacts):
        next_bed = f"bgm{index + 1}"
        start = max(0.0, impact - 4 / episode["fps"])
        filters.append(
            f"[{bed}]volume='if(between(t,{start:.6f},{impact:.6f}),0.32,1)':eval=frame[{next_bed}]"
        )
        bed = next_bed
    filters.append(
        f"[{bed}][vo_side]sidechaincompress=threshold=0.035:ratio=3:attack=30:release=700:detection=rms[ducked]"
    )
    labels = ["[vo_main]", "[ducked]"]
    for index, (source, frame, gain_db) in enumerate(cues):
        input_index = index + 2
        inputs.extend(["-i", str(source)])
        delay_ms = round(frame * 1000 / episode["fps"])
        label = f"sfx{index}"
        filters.append(
            f"[{input_index}:a]aresample=24000,volume={10 ** (gain_db / 20):.8f},"
            f"adelay={delay_ms}|{delay_ms},apad,atrim=duration={duration:.6f}[{label}]"
        )
        labels.append(f"[{label}]")
    filters.append(
        f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=longest,"
        "alimiter=limit=0.96,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
    )
    output = OUT_DIR / "ep001_audio.wav"
    run(
        [
            ffmpeg(), "-hide_banner", "-loglevel", "error", "-y",
            *inputs, "-filter_complex", ";".join(filters),
            "-map", "[aout]", "-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le", str(output),
        ]
    )


def main() -> None:
    episode = json.loads(EPISODE_PATH.read_text(encoding="utf-8"))
    if episode.get("fps") != 30 or not episode.get("shots"):
        raise RuntimeError("Expected a V4 episode with 30 fps and a non-empty shot list")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    temporary = OUT_DIR / "ep001-audio-tmp"
    temporary.mkdir(exist_ok=True)
    try:
        voice = build_voiceover(episode, temporary)
        total_frames = episode["shots"][-1]["to"]
        episode["words"] = word_events(voice, episode["fps"], total_frames)
        mix_audio(episode, voice)
        episode["audio"] = AUDIO_PATH.as_posix()
        EPISODE_PATH.write_text(json.dumps(episode, indent=2) + "\n", encoding="utf-8")
    finally:
        for child in temporary.iterdir():
            child.unlink()
        temporary.rmdir()
    print(f"Saved {AUDIO_PATH}, {len(episode['words'])} word events, and the episode audio link")


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, TypeError, KeyError, subprocess.CalledProcessError) as error:
        print(f"V4.1 audio generation failed: {error}", file=sys.stderr)
        sys.exit(1)
