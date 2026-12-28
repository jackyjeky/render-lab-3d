#!/usr/bin/env python3
"""Generate V4.1 voiceover, word timings, CC0 cue mix, and episode audio link."""

import argparse
import difflib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import traceback
import urllib.request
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
KOKORO_DIR = ROOT / ".cache" / "kokoro"
KOKORO_MODEL = KOKORO_DIR / "kokoro-v1.0.int8.onnx"
KOKORO_VOICES = KOKORO_DIR / "voices-v1.0.bin"
KOKORO_FILES = (
    (
        KOKORO_MODEL,
        "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.int8.onnx",
        "ae315a79b623f244700e4afb9246c46a26066782e049ba174bf3ba433970ee9c",
    ),
    (
        KOKORO_VOICES,
        "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin",
        "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
    ),
)
AUDITION_VOICES = ("am_michael", "am_onyx", "am_fenrir", "am_adam", "bm_george")
AUDITION_TEXT = (
    "One clap silenced every voice across the island. "
    "Below, rooftops crowd the streets beneath distant peaks."
)


def run(command: list[str]) -> None:
    subprocess.run(command, check=True)


def ensure_kokoro_files() -> None:
    import hashlib

    KOKORO_DIR.mkdir(parents=True, exist_ok=True)
    for target, url, expected_hash in KOKORO_FILES:
        if target.is_file():
            digest = hashlib.sha256()
            with target.open("rb") as cached:
                while chunk := cached.read(1024 * 1024):
                    digest.update(chunk)
            if digest.hexdigest() == expected_hash:
                print(f"Verified cached {target.name}")
                continue
        temporary = target.with_suffix(f"{target.suffix}.part")
        digest = hashlib.sha256()
        try:
            print(f"Downloading {target.name} to {target.relative_to(ROOT)}")
            request = urllib.request.Request(url, headers={"User-Agent": "vexas-ledger-factory/1.0"})
            with urllib.request.urlopen(request, timeout=60) as response, temporary.open("wb") as output:
                while chunk := response.read(1024 * 1024):
                    digest.update(chunk)
                    output.write(chunk)
            actual_hash = digest.hexdigest()
            if actual_hash != expected_hash:
                raise RuntimeError(f"SHA-256 mismatch for {target.name}: {actual_hash}")
            temporary.replace(target)
        finally:
            temporary.unlink(missing_ok=True)


def load_kokoro():
    import onnxruntime as ort
    from kokoro_onnx import Kokoro

    ensure_kokoro_files()
    options = ort.SessionOptions()
    options.intra_op_num_threads = max(1, min(4, os.cpu_count() or 1))
    session = ort.InferenceSession(
        str(KOKORO_MODEL),
        sess_options=options,
        providers=["CPUExecutionProvider"],
    )
    kokoro = Kokoro.from_session(session, str(KOKORO_VOICES))
    print(f"Kokoro voices in {KOKORO_VOICES.name}: {', '.join(kokoro.voices.files)}")
    return kokoro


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


def kokoro_clip(text: str, target: Path, kokoro, voice, speed: float) -> None:
    import soundfile as sf

    samples, sample_rate = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
    if samples.size == 0:
        raise RuntimeError("Kokoro returned no audio")
    sf.write(str(target), samples, sample_rate)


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


def voice_for(kokoro, voice_name: str):
    available = set(kokoro.voices.files)
    if voice_name == "blend_michael_onyx":
        required = {"am_michael", "am_onyx"}
        missing = required - available
        if missing:
            raise RuntimeError(f"Kokoro v1.0 voice bundle is missing: {', '.join(sorted(missing))}")
        return 0.6 * kokoro.get_voice_style("am_michael") + 0.4 * kokoro.get_voice_style("am_onyx")
    if voice_name not in available:
        raise RuntimeError(f"Kokoro voice {voice_name!r} not found; available voices: {', '.join(sorted(available))}")
    return voice_name


def shot_speed(shot: dict) -> float:
    if shot["from"] < 45 or shot["type"] in {"whip", "punch"} or shot["action"] in {
        "advance", "approach", "bell", "circle", "dash", "dodge", "feint", "impact",
        "recoil", "resolve", "serve", "signal", "slam", "strike", "stumble", "sweep",
        "tap", "trade", "turn", "windup",
    }:
        return 1.04
    if shot["action"] in {"confide", "explain", "listen", "observe", "plan", "realize", "reveal", "teaser", "think", "warn"}:
        return 0.97
    return 1.0


def build_voiceover(episode: dict, temporary: Path, voice_name: str, allow_edge_fallback: bool) -> Path:
    master = OUT_DIR / "ep001_vo.wav"
    try:
        kokoro = load_kokoro()
        voice = voice_for(kokoro, voice_name)
        print(f"Using Kokoro v1.0 INT8 CPU voiceover: {voice_name}")
    except Exception:
        if not allow_edge_fallback:
            raise
        traceback.print_exc()
        print("Explicit --allow-edge-fallback enabled; using edge-tts for this run.", file=sys.stderr)
        kokoro = None
        voice = None

    with wave.open(str(master), "wb") as output:
        output.setnchannels(CHANNELS)
        output.setsampwidth(SAMPLE_WIDTH)
        output.setframerate(SAMPLE_RATE)
        for index, shot in enumerate(episode["shots"]):
            text = shot["vo"].strip()
            source = temporary / f"shot-{index:02d}-kokoro.wav"
            edge_source = temporary / f"shot-{index:02d}.mp3"
            normalized = temporary / f"shot-{index:02d}-normalized.wav"
            duration = (shot["to"] - shot["from"]) / episode["fps"]
            if kokoro is not None:
                try:
                    kokoro_clip(text, source, kokoro, voice, shot_speed(shot))
                except Exception:
                    if not allow_edge_fallback:
                        raise
                    traceback.print_exc()
                    print(f"Explicitly falling back to edge-tts for shot {shot['id']}.", file=sys.stderr)
                    edge_clip(text, edge_source)
                    source = edge_source
            else:
                edge_clip(text, edge_source)
                source = edge_source
            convert_to_wav(source, normalized, duration)
            pcm = wav_frames(normalized)
            expected = round(duration * SAMPLE_RATE) * SAMPLE_WIDTH * CHANNELS
            if len(pcm) < expected:
                pcm += bytes(expected - len(pcm))
            output.writeframes(pcm[:expected])
    return master


def audition() -> None:
    import numpy as np
    import soundfile as sf

    kokoro = load_kokoro()
    available = set(kokoro.voices.files)
    missing = set(AUDITION_VOICES) - available
    if missing:
        raise RuntimeError(f"Audition voices absent from Kokoro v1.0 bundle: {', '.join(sorted(missing))}")
    candidates = {name: name for name in AUDITION_VOICES}
    candidates["blend_michael_onyx"] = (
        0.6 * kokoro.get_voice_style("am_michael") + 0.4 * kokoro.get_voice_style("am_onyx")
    )
    destination = OUT_DIR / "vo_audition"
    destination.mkdir(parents=True, exist_ok=True)
    for name, voice in candidates.items():
        samples, sample_rate = kokoro.create(AUDITION_TEXT, voice=voice, speed=1.04, lang="en-us")
        if samples.size == 0:
            raise RuntimeError(f"Kokoro returned empty audition audio for {name}")
        if samples.size < sample_rate * 6:
            samples = np.pad(samples, (0, sample_rate * 6 - samples.size))
        if samples.size > sample_rate * 10:
            raise RuntimeError(f"Kokoro audition for {name} exceeded 10 seconds")
        target = destination / f"{name}.wav"
        sf.write(str(target), samples, sample_rate)
        print(f"Saved {target.relative_to(ROOT)} ({samples.size / sample_rate:.2f}s)")


def word_events(master: Path, fps: int, shots: list[dict]) -> list[dict]:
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
    expected = [
        (shot, match.group())
        for shot in shots
        for match in re.finditer(r"[A-Za-z0-9]+(?:[’'-][A-Za-z0-9]+)*", shot["vo"])
    ]
    segments, _ = model.transcribe(
        np.asarray(audio),
        word_timestamps=True,
        vad_filter=True,
        condition_on_previous_text=False,
        beam_size=5,
    )
    recognized = [
        (item.start, item.end, item.word.strip())
        for segment in segments
        for item in (segment.words or [])
        if item.word and item.word.strip()
    ]
    if not expected or not recognized:
        raise RuntimeError("Whisper returned no usable word-level timestamps")

    normalize = lambda value: re.sub(r"[^a-z0-9]", "", value.lower())
    expected_normalized = [normalize(text) for _, text in expected]
    recognized_normalized = [normalize(text) for _, _, text in recognized]
    aligned = [None] * len(expected)
    matcher = difflib.SequenceMatcher(None, expected_normalized, recognized_normalized, autojunk=False)
    for tag, exp_start, exp_end, rec_start, rec_end in matcher.get_opcodes():
        if tag == "equal":
            for offset in range(exp_end - exp_start):
                aligned[exp_start + offset] = recognized[rec_start + offset][:2]
        elif tag == "replace" and rec_end > rec_start:
            exp_count = exp_end - exp_start
            rec_count = rec_end - rec_start
            for offset in range(exp_count):
                first = rec_start + (offset * rec_count // exp_count)
                after = rec_start + ((offset + 1) * rec_count + exp_count - 1) // exp_count
                aligned[exp_start + offset] = (recognized[first][0], recognized[after - 1][1])

    centers = [
        (timing[0] + timing[1]) * 0.5 if timing is not None else None
        for timing in aligned
    ]
    for index, center in enumerate(centers):
        if center is not None:
            continue
        left = next((i for i in range(index - 1, -1, -1) if centers[i] is not None), None)
        right = next((i for i in range(index + 1, len(centers)) if centers[i] is not None), None)
        if left is not None and right is not None:
            fraction = (index - left) / (right - left)
            centers[index] = centers[left] + (centers[right] - centers[left]) * fraction
        elif left is not None:
            centers[index] = centers[left] + min(0.18, (expected[index][0]["to"] - expected[index][0]["from"]) / fps / 12)
        elif right is not None:
            centers[index] = max(0.0, centers[right] - min(0.18, (expected[index][0]["to"] - expected[index][0]["from"]) / fps / 12))
        else:
            raise RuntimeError(f"Whisper could not align {expected[index][1]!r}")

    output = []
    cursor = 0
    for shot in shots:
        shot_expected = []
        while cursor < len(expected) and expected[cursor][0] is shot:
            shot_expected.append((cursor, expected[cursor][1]))
            cursor += 1
        shot_start, shot_end = shot["from"], shot["to"]
        previous_end = shot_start
        for word_index, (index, text) in enumerate(shot_expected):
            remaining = len(shot_expected) - word_index - 1
            timing = aligned[index]
            if timing is None:
                start_seconds = max(0.0, centers[index] - 0.07)
                end_seconds = centers[index] + 0.07
            else:
                start_seconds, end_seconds = timing
            candidate_start = shot_start + round(max(0.0, start_seconds) * fps)
            candidate_end = shot_start + math.ceil(max(start_seconds, end_seconds) * fps)
            start = max(previous_end, min(candidate_start, shot_end - (remaining + 1) * 5))
            end = max(start + 5, min(candidate_end, shot_end - remaining * 5))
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
    parser = argparse.ArgumentParser(description="Generate EP001 audio with Kokoro ONNX v1.0.")
    parser.add_argument("--voice", default="am_michael", help="Kokoro v1.0 voice id or blend_michael_onyx")
    parser.add_argument("--audition", action="store_true", help="Generate short clips for the required Kokoro voices")
    parser.add_argument("--allow-edge-fallback", action="store_true", help="Explicitly allow edge-tts if Kokoro fails")
    parser.add_argument("--download-model-only", action="store_true", help="Download and validate the model and v1.0 voices")
    args = parser.parse_args()
    if args.audition and args.download_model_only:
        parser.error("--audition cannot be combined with --download-model-only")

    if args.audition:
        audition()
        return
    if args.download_model_only:
        load_kokoro()
        return

    episode = json.loads(EPISODE_PATH.read_text(encoding="utf-8"))
    if episode.get("fps") != 30 or not episode.get("shots"):
        raise RuntimeError("Expected a V4 episode with 30 fps and a non-empty shot list")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    temporary = OUT_DIR / "ep001-audio-tmp"
    temporary.mkdir(exist_ok=True)
    try:
        voice = build_voiceover(episode, temporary, args.voice, args.allow_edge_fallback)
        total_frames = episode["shots"][-1]["to"]
        episode["words"] = word_events(voice, episode["fps"], episode["shots"])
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
    except Exception as error:
        traceback.print_exc()
        print(f"V4.1 audio generation failed: {error}", file=sys.stderr)
        sys.exit(1)
