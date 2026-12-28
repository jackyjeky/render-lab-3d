#!/usr/bin/env python3
"""Build and loudness-master the episode audio with FFmpeg."""

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def run(command: list[str]) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(command, check=False, capture_output=True, text=True)
    if result.returncode != 0:
        details = result.stderr.strip()[-4000:]
        raise RuntimeError(f"{command[0]} failed with exit code {result.returncode}: {details}")
    return result


def gain(db: float) -> float:
    return 10 ** (db / 20)


def parse_loudnorm(log: str) -> dict[str, str]:
    matches = re.findall(r"\{\s*\"input_i\".*?\}", log, re.DOTALL)
    if not matches:
        raise RuntimeError("FFmpeg loudnorm analysis did not return measurement data")
    values = json.loads(matches[-1])
    required = ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")
    if any(values.get(key) in (None, "inf", "-inf", "nan") for key in required):
        raise RuntimeError(f"FFmpeg returned invalid loudness measurements: {values}")
    return values


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("episode_file", type=Path)
    parser.add_argument("video_file", type=Path)
    parser.add_argument("output_file", type=Path)
    parser.add_argument("--audio-dir", type=Path, default=Path("public/audio"))
    parser.add_argument("--voice-file", type=Path)
    args = parser.parse_args()
    episode = json.loads(args.episode_file.read_text(encoding="utf-8"))
    fps = episode["format"]["fps"]
    total_frames = sum(shot["duration_frames"] for shot in episode["shots"])
    duration = total_frames / fps
    voice = args.voice_file or Path("build") / episode["episode_id"] / "master_vo.wav"
    if not voice.is_file():
        raise FileNotFoundError(f"Voiceover file is missing: {voice}")

    shot_starts: dict[int, int] = {}
    cursor = 0
    for shot in episode["shots"]:
        shot_starts[shot["id"]] = cursor
        cursor += shot["duration_frames"]

    inputs = ["-i", str(args.video_file), "-i", str(voice)]
    filters = [
        "[1:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
        f"volume=0dB,apad,atrim=duration={duration:.6f},asetpts=PTS-STARTPTS[vo]"
    ]
    music_labels: list[str] = []
    sfx_labels: list[str] = []
    input_index = 2

    for track_id, track in episode["music"].items():
        first = track["start_shot"]
        last = track["end_shot"]
        if first not in shot_starts or last not in shot_starts:
            raise RuntimeError(f"BGM {track_id} references a missing shot")
        track_start = shot_starts[first] / fps
        track_end = (shot_starts[last] + episode["shots"][last - 1]["duration_frames"]) / fps
        track_duration = track_end - track_start
        audio_path = args.audio_dir / "bgm" / track["file"]
        if not audio_path.is_file():
            raise FileNotFoundError(f"BGM asset is missing: {audio_path}")
        inputs.extend(["-stream_loop", "-1", "-i", str(audio_path)])
        delay_ms = round(track_start * 1000)
        label = f"music{len(music_labels)}"
        filters.append(
            f"[{input_index}:a]aresample=48000,"
            "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
            f"atrim=duration={track_duration:.6f},asetpts=PTS-STARTPTS,"
            f"volume={gain(track['gain_db']):.8f},adelay={delay_ms}|{delay_ms},"
            f"apad,atrim=duration={duration:.6f}[{label}]"
        )
        music_labels.append(f"[{label}]")
        input_index += 1

    for shot in episode["shots"]:
        for cue in shot["sfx"]:
            audio_path = args.audio_dir / "sfx" / f"{cue['name']}.wav"
            if not audio_path.is_file():
                raise FileNotFoundError(f"SFX asset is missing: {audio_path}")
            inputs.extend(["-i", str(audio_path)])
            delay_ms = round((shot_starts[shot["id"]] + cue["offset_frames"]) * 1000 / fps)
            label = f"sfx{len(sfx_labels)}"
            filters.append(
                f"[{input_index}:a]aresample=48000,"
                "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
                f"volume={gain(cue['gain_db']):.8f},"
                f"adelay={delay_ms}|{delay_ms},apad,atrim=duration={duration:.6f}[{label}]"
            )
            sfx_labels.append(f"[{label}]")
            input_index += 1

    filters.append(
        f"{''.join(music_labels)}amix=inputs={len(music_labels)}:normalize=0:dropout_transition=0,"
        f"apad,atrim=duration={duration:.6f}[bgm]"
    )
    filters.append(
        "[vo]asplit=2[voice_duck][voice_mix];"
        "[bgm][voice_duck]sidechaincompress=threshold=0.04:ratio=3:attack=30:release=1400:"
        "detection=rms:mix=0.60[ducked]"
    )
    mix_inputs = ["[voice_mix]", "[ducked]", *sfx_labels]
    filters.append(
        f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:normalize=0:dropout_transition=0,"
        "alimiter=level=0:latency=1[mix]"
    )
    graph = ";".join(filters)

    args.output_file.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="mix-master-", dir=args.output_file.parent) as temporary:
        mixed_audio = Path(temporary) / "mixed-audio.wav"
        run(
            [
                "ffmpeg", "-hide_banner", "-y", "-i", str(args.video_file), *inputs[2:],
                "-filter_complex", graph,
                "-map", "[mix]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le",
                str(mixed_audio),
            ]
        )
        analysis = run(
            [
                "ffmpeg", "-hide_banner", "-i", str(mixed_audio),
                "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
                "-f", "null", "-",
            ]
        )
        measurements = parse_loudnorm(analysis.stderr)
        loudnorm = (
            "loudnorm=I=-14:TP=-1.5:LRA=11:"
            f"measured_I={measurements['input_i']}:measured_TP={measurements['input_tp']}:"
            f"measured_LRA={measurements['input_lra']}:measured_thresh={measurements['input_thresh']}:"
            f"offset={measurements['target_offset']}:linear=true:print_format=summary,"
            "alimiter=level=0:latency=1"
        )
        run(
            [
                "ffmpeg", "-hide_banner", "-y",
                "-i", str(args.video_file), "-i", str(mixed_audio),
                "-map", "0:v:0", "-map", "1:a:0",
                "-af", loudnorm,
                "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                "-t", f"{duration:.6f}", "-movflags", "+faststart",
                str(args.output_file),
            ]
        )
    print(f"Mastered {args.output_file}: -14 LUFS, -1.5 dBTP, {duration:.2f}s")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # A failed mix must fail the workflow, not produce a silent deliverable.
        print(f"Audio mastering failed: {error}", file=sys.stderr)
        sys.exit(1)
