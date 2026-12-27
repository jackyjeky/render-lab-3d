#!/usr/bin/env python3
"""Automated Lore-Short Video Factory pipeline (Vexa's Ledger).

Usage:
    python produce.py episodes/episode_01.json
    python produce.py episodes/episode_01.json --dry-run
    python produce.py episodes/episode_01.json --skip-veo --force --verbose
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
import logging
import os
import re
import shutil
import struct
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import wave
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent
ASSETS_DIR = ROOT_DIR / "assets"
SFX_DIR = ASSETS_DIR / "sfx"
BGM_DIR = ASSETS_DIR / "bgm"
FONTS_DIR = ASSETS_DIR / "fonts"
BUILD_DIR = ROOT_DIR / "build"

FONT_FILENAME = "Montserrat-ExtraBold.ttf"
FONT_URLS = [
    "https://github.com/JulietaUla/Montserrat/raw/master/fonts/ttf/Montserrat-ExtraBold.ttf",
    "https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/static/Montserrat-ExtraBold.ttf",
    "https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf",
]
SYSTEM_FONT_FALLBACKS = [
    Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    Path("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"),
]
STANDARD_SFX = {"whoosh_fast", "impact_heavy", "bell_chime", "riser_tension", "bass_drop"}
USER_AGENT = "VexasLedgerFactory/1.0 (+https://github.com/jackyjeky/vexas-ledger-factory)"
MIN_ASSET_BYTES = 10 * 1024

LOG = logging.getLogger("video_factory")


def setup_logging(verbose: bool = False) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(level=level, format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")


def run_cmd(cmd: list[str], cwd: Path | None = None, check: bool = True) -> subprocess.CompletedProcess[str]:
    LOG.debug("CMD: %s (cwd=%s)", " ".join(str(c) for c in cmd), cwd or os.getcwd())
    res = subprocess.run(cmd, cwd=cwd, text=True, capture_output=True)
    if check and res.returncode != 0:
        raise RuntimeError(
            f"Command failed ({res.returncode}): {' '.join(cmd)}\n"
            f"STDOUT:\n{res.stdout[-1500:]}\nSTDERR:\n{res.stderr[-2500:]}"
        )
    return res


def check_ffmpeg_tools() -> tuple[str | None, str | None, str]:
    ffmpeg_bin = shutil.which("ffmpeg")
    ffprobe_bin = shutil.which("ffprobe")
    version_line = ""
    if ffmpeg_bin:
        res = run_cmd([ffmpeg_bin, "-version"], check=False)
        if res.returncode == 0 and res.stdout:
            version_line = res.stdout.splitlines()[0].strip()
    return ffmpeg_bin, ffprobe_bin, version_line


def probe_duration(path: Path) -> float:
    ffprobe = shutil.which("ffprobe")
    if not ffprobe or not path.exists():
        return 0.0
    res = run_cmd(
        [ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        check=False,
    )
    if res.returncode != 0:
        return 0.0
    try:
        return float(res.stdout.strip())
    except ValueError:
        return 0.0


def probe_media_info(path: Path) -> dict[str, Any]:
    ffprobe = shutil.which("ffprobe")
    if not ffprobe or not path.exists():
        return {}
    res = run_cmd(
        [ffprobe, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)],
        check=False,
    )
    if res.returncode != 0:
        return {}
    try:
        return json.loads(res.stdout)
    except json.JSONDecodeError:
        return {}


def parse_resolution(res_str: str) -> tuple[int, int]:
    parts = res_str.lower().split("x")
    if len(parts) != 2:
        raise ValueError(f"Invalid resolution format: {res_str!r} (expected WxH)")
    w, h = int(parts[0]), int(parts[1])
    if w <= 0 or h <= 0:
        raise ValueError(f"Resolution must be positive: {res_str!r}")
    return w, h


def load_and_validate_episode(episode_path: Path) -> dict[str, Any]:
    if not episode_path.exists():
        raise FileNotFoundError(f"Episode JSON not found: {episode_path}")
    data = json.loads(episode_path.read_text(encoding="utf-8"))

    for key in ("episode_id", "format", "voiceover_config", "locked_tokens", "scenes"):
        if key not in data:
            raise ValueError(f"Missing required top-level key: {key}")

    fmt = data["format"]
    for key in ("resolution", "fps", "target_lufs"):
        if key not in fmt:
            raise ValueError(f"Missing format.{key}")
    parse_resolution(fmt["resolution"])
    if int(fmt["fps"]) <= 0:
        raise ValueError("format.fps must be > 0")

    scenes = data["scenes"]
    if not isinstance(scenes, list) or not scenes:
        raise ValueError("scenes must be a non-empty list")

    tokens = data["locked_tokens"]
    if not isinstance(tokens, dict):
        raise ValueError("locked_tokens must be a dict")

    seen_ids: set[int] = set()
    token_re = re.compile(r"\{([a-zA-Z0-9_]+)\}")
    for idx, scene in enumerate(scenes):
        for req in ("scene_id", "vo_text", "image_prompt"):
            if req not in scene or not str(scene[req]).strip():
                raise ValueError(f"Scene index {idx} missing or empty {req!r}")
        sid = int(scene["scene_id"])
        if sid in seen_ids:
            raise ValueError(f"Duplicate scene_id: {sid}")
        seen_ids.add(sid)

        prompt = str(scene["image_prompt"])
        for k, v in tokens.items():
            prompt = prompt.replace(f"{{{k}}}", str(v))
        leftover = token_re.findall(prompt)
        if leftover:
            LOG.warning("Scene %02d has unreplaced tokens in image_prompt: %s", sid, leftover)
        scene["expanded_prompt"] = prompt
        scene.setdefault("render_mode", "still")
        scene.setdefault("pause_after_ms", 200)
        scene.setdefault("motion", "zoom_in")
        scene.setdefault("vfx", ["none"])
        scene.setdefault("transition", "hard_cut")
        scene.setdefault("sfx", [])

    return data


def collect_referenced_sfx(episode: dict[str, Any]) -> list[str]:
    names = set(STANDARD_SFX)
    for scene in episode["scenes"]:
        for item in scene.get("sfx", []):
            name = str(item.get("name", "")).strip()
            if name:
                names.add(name)
    return sorted(names)


def print_dry_run_report(episode: dict[str, Any], episode_path: Path) -> int:
    episode_id = episode["episode_id"]
    fmt = episode["format"]
    print(f"=== DRY RUN: {episode.get('title', episode_id)} ({episode_id}) ===")
    print(f"Episode JSON : {episode_path}")
    print(f"Format       : {fmt['resolution']} @ {fmt['fps']}fps, target {fmt['target_lufs']} LUFS")
    vo = episode["voiceover_config"]
    print(f"Voiceover    : {vo.get('provider')} ({vo.get('voice')}, rate={vo.get('rate')}, pitch={vo.get('pitch')})")
    print(f"Scenes       : {len(episode['scenes'])} validated")
    print()

    for s in episode["scenes"]:
        preview = s["expanded_prompt"]
        if len(preview) > 130:
            preview = preview[:127] + "..."
        sfx_list = ", ".join(f"{x['name']}@{x.get('offset_ms', 0)}ms" for x in s.get("sfx", [])) or "none"
        print(
            f"  [{s['scene_id']:02d}] mode={s['render_mode']:5s} motion={s['motion']:10s} "
            f"vfx={s['vfx']} trans={s['transition']} sfx=[{sfx_list}]"
        )
        print(f"       prompt: {preview}")

    print()
    font_path = FONTS_DIR / FONT_FILENAME
    print("Expected assets:")
    print(f"  Font   : {font_path.relative_to(ROOT_DIR)} ({'present' if font_path.exists() else 'will auto-download'})")
    for name in collect_referenced_sfx(episode):
        p = SFX_DIR / f"{name}.wav"
        print(f"  SFX    : {p.relative_to(ROOT_DIR)} ({'present' if p.exists() else 'will auto-synthesize'})")
    for bgm in episode.get("bgm_tracks", []):
        p = ROOT_DIR / bgm["file"]
        print(f"  BGM    : {bgm['file']} ({'present' if p.exists() else 'will auto-synthesize'})")
    print(f"  Output : build/{episode_id}/final.mp4")

    ffmpeg_bin, ffprobe_bin, version_line = check_ffmpeg_tools()
    print()
    if ffmpeg_bin:
        print(f"FFmpeg  : OK -> {ffmpeg_bin} ({version_line})")
    else:
        print("FFmpeg  : MISSING (install ffmpeg before running full render)", file=sys.stderr)
    if ffprobe_bin:
        print(f"FFprobe : OK -> {ffprobe_bin}")
    else:
        print("FFprobe : MISSING", file=sys.stderr)

    print("Dry-run complete (no downloads, API calls, or rendering performed).")
    return 0 if ffmpeg_bin else 1


def is_valid_font_file(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < MIN_ASSET_BYTES:
        return False
    magic = path.read_bytes()[:4]
    return magic in (b"\x00\x01\x00\x00", b"OTTO", b"true", b"ttcf")


def read_ttf_family_name(font_path: Path) -> str:
    """Read NameID 1 (Font Family) from a TTF/OTF name table using stdlib struct."""
    try:
        data = font_path.read_bytes()
        if len(data) < 12:
            return "Montserrat ExtraBold"
        num_tables = struct.unpack_from(">H", data, 4)[0]
        name_offset = None
        for i in range(num_tables):
            off = 12 + i * 16
            tag = data[off : off + 4]
            if tag == b"name":
                name_offset = struct.unpack_from(">I", data, off + 8)[0]
                break
        if name_offset is None:
            return "Montserrat ExtraBold"
        count, string_offset = struct.unpack_from(">HH", data, name_offset + 2)
        storage = name_offset + string_offset
        fallback_name = ""
        for i in range(count):
            rec = name_offset + 6 + i * 12
            platform_id, encoding_id, lang_id, name_id, length, str_off = struct.unpack_from(">HHHHHH", data, rec)
            if name_id != 1:
                continue
            raw = data[storage + str_off : storage + str_off + length]
            if platform_id in (0, 3):
                decoded = raw.decode("utf-16-be", errors="ignore").strip("\x00 ").strip()
            else:
                decoded = raw.decode("mac_roman", errors="ignore").strip("\x00 ").strip()
            if not decoded:
                continue
            if platform_id == 3 and lang_id == 0x0409:
                return decoded
            if not fallback_name:
                fallback_name = decoded
        return fallback_name or "Montserrat ExtraBold"
    except Exception as exc:
        LOG.debug("Could not parse font family name from %s: %s", font_path, exc)
        return "Montserrat ExtraBold"


def ensure_font() -> tuple[Path, str]:
    FONTS_DIR.mkdir(parents=True, exist_ok=True)
    target = FONTS_DIR / FONT_FILENAME
    if is_valid_font_file(target):
        fam = read_ttf_family_name(target)
        LOG.info("Using cached font: %s (family=%r)", target.name, fam)
        return target, fam

    for url in FONT_URLS:
        try:
            LOG.info("Downloading font from %s ...", url)
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read()
            if len(raw) >= MIN_ASSET_BYTES and raw[:4] in (b"\x00\x01\x00\x00", b"OTTO", b"true", b"ttcf"):
                tmp = target.with_suffix(".tmp")
                tmp.write_bytes(raw)
                tmp.replace(target)
                fam = read_ttf_family_name(target)
                LOG.info("Font saved: %s (%d bytes, family=%r)", target, len(raw), fam)
                return target, fam
            LOG.warning("Downloaded file from %s was not a valid TTF/OTF (%d bytes)", url, len(raw))
        except Exception as exc:
            LOG.warning("Font download failed from %s: %s", url, exc)

    for fb in SYSTEM_FONT_FALLBACKS:
        if is_valid_font_file(fb):
            LOG.warning("Falling back to system font: %s", fb)
            shutil.copy2(fb, target)
            return target, read_ttf_family_name(target)

    raise RuntimeError("Failed to download Montserrat-ExtraBold.ttf and no system fallback font found.")


def _synth_sfx(name: str, out_wav: Path) -> None:
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_wav.with_suffix(".tmp.wav")
    if name == "whoosh_fast":
        cmd = [
            "ffmpeg", "-y", "-f", "lavfi", "-i", "anoisesrc=c=pink:r=44100:d=0.35:a=0.85",
            "-af", "bandpass=f=900:width_type=o:w=2.0,afade=t=in:st=0:d=0.14,afade=t=out:st=0.14:d=0.21,volume=1.5",
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp),
        ]
    elif name == "impact_heavy":
        cmd = [
            "ffmpeg", "-y",
            "-f", "lavfi", "-i", "aevalsrc=exprs=0.9*sin(2*PI*(110*t-65*t*t))*exp(-8*t):s=44100:d=0.55",
            "-f", "lavfi", "-i", "anoisesrc=c=white:r=44100:d=0.18:a=0.55",
            "-filter_complex",
            "[1:a]lowpass=f=600,afade=t=out:st=0.04:d=0.14[nz];[0:a][nz]amix=inputs=2:normalize=0,afade=t=out:st=0.40:d=0.15",
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp),
        ]
    elif name == "bell_chime":
        expr = (
            "0.45*sin(2*PI*587*t)*exp(-2.6*t)+0.30*sin(2*PI*1174*t)*exp(-3.8*t)"
            "+0.18*sin(2*PI*1761*t)*exp(-5.0*t)+0.10*sin(2*PI*2480*t)*exp(-6.5*t)"
        )
        cmd = [
            "ffmpeg", "-y", "-f", "lavfi", "-i", f"aevalsrc=exprs={expr}:s=44100:d=1.2",
            "-af", "afade=t=in:st=0:d=0.008,afade=t=out:st=0.9:d=0.3",
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp),
        ]
    elif name == "riser_tension":
        cmd = [
            "ffmpeg", "-y",
            "-f", "lavfi", "-i", "aevalsrc=exprs=0.55*sin(2*PI*(120*t+260*t*t))*(t/1.6):s=44100:d=1.6",
            "-f", "lavfi", "-i", "anoisesrc=c=pink:r=44100:d=1.6:a=0.35",
            "-filter_complex",
            "[1:a]highpass=f=450,afade=t=in:st=0:d=1.55[nz];[0:a][nz]amix=inputs=2:normalize=0,afade=t=out:st=1.52:d=0.08",
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp),
        ]
    elif name == "bass_drop":
        cmd = [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "aevalsrc=exprs=0.95*sin(2*PI*(130*t-42*t*t))*exp(-2.3*t):s=44100:d=1.1",
            "-af", "afade=t=in:st=0:d=0.01,afade=t=out:st=0.85:d=0.25",
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp),
        ]
    else:
        cmd = [
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "aevalsrc=exprs=0.6*sin(2*PI*440*t)*exp(-7*t):s=44100:d=0.4",
            "-af", "afade=t=out:st=0.25:d=0.15",
            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp),
        ]
    run_cmd(cmd)
    tmp.replace(out_wav)
    LOG.info("Synthesized placeholder SFX: %s", out_wav.name)


def _synth_bgm(track_id: str, out_mp3: Path, dur_sec: int = 45) -> None:
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_mp3.with_suffix(".tmp.mp3")
    key = (track_id + " " + out_mp3.stem).lower()
    if "battle" in key or "synth" in key:
        expr = (
            "0.28*sin(2*PI*110*t)*(0.6+0.4*sin(2*PI*4*t))"
            "+0.18*sin(2*PI*165*t)*exp(-6*(t*4-floor(t*4)))"
            "+0.16*sin(2*PI*220*t)*exp(-8*(t*8-floor(t*8)))"
        )
        af = "lowpass=f=1800,afade=t=in:st=0:d=0.3,afade=t=out:st=44.5:d=0.5"
    elif "eerie" in key or "outro" in key:
        expr = (
            "0.26*sin(2*PI*73.4*t)+0.18*sin(2*PI*77.8*t)"
            "+0.12*sin(2*PI*220*t)*(0.5+0.5*sin(2*PI*0.25*t))"
        )
        af = "lowpass=f=900,aecho=0.8:0.7:250:0.4,afade=t=in:st=0:d=0.6,afade=t=out:st=44.0:d=1.0"
    else:
        expr = (
            "0.25*sin(2*PI*130.8*t)+0.18*sin(2*PI*196*t)"
            "+0.14*sin(2*PI*261.6*t)*(0.5+0.5*sin(2*PI*2*t))"
            "+0.10*sin(2*PI*329.6*t)*(0.5+0.5*sin(2*PI*4*t))"
        )
        af = "lowpass=f=2200,afade=t=in:st=0:d=0.4,afade=t=out:st=44.5:d=0.5"
    cmd = [
        "ffmpeg", "-y", "-f", "lavfi", "-i", f"aevalsrc=exprs={expr}:s=44100:d={dur_sec}",
        "-af", af, "-ar", "44100", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", str(tmp),
    ]
    run_cmd(cmd)
    tmp.replace(out_mp3)
    LOG.info("Synthesized placeholder BGM: %s", out_mp3.relative_to(ROOT_DIR))


def ensure_audio_assets(episode: dict[str, Any]) -> None:
    SFX_DIR.mkdir(parents=True, exist_ok=True)
    BGM_DIR.mkdir(parents=True, exist_ok=True)
    for name in collect_referenced_sfx(episode):
        wav = SFX_DIR / f"{name}.wav"
        if not wav.exists() or wav.stat().st_size < 1000:
            _synth_sfx(name, wav)
    for bgm in episode.get("bgm_tracks", []):
        out_mp3 = ROOT_DIR / bgm["file"]
        if not out_mp3.exists() or out_mp3.stat().st_size < 1000:
            _synth_bgm(bgm.get("id", "default"), out_mp3)


_KOKORO_PIPELINE: Any = None


def _get_wav_duration(wav_path: Path) -> float:
    with wave.open(str(wav_path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def _append_silence(in_wav: Path, pause_ms: int, out_wav: Path) -> None:
    tmp = out_wav.with_suffix(".pad.wav")
    if pause_ms <= 0:
        shutil.copy2(in_wav, tmp)
        tmp.replace(out_wav)
        return
    sec = pause_ms / 1000.0
    run_cmd([
        "ffmpeg", "-y", "-i", str(in_wav),
        "-f", "lavfi", "-i", f"anullsrc=r=44100:cl=mono:d={sec:.3f}",
        "-filter_complex", "[0:a][1:a]concat=n=2:v=0:a=1[out]",
        "-map", "[out]", "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp),
    ])
    tmp.replace(out_wav)


async def _edge_tts_to_mp3(text: str, out_mp3: Path, cfg: dict[str, Any]) -> None:
    import edge_tts

    comm = edge_tts.Communicate(
        text,
        voice=cfg.get("voice", "en-US-JennyNeural"),
        rate=cfg.get("rate", "+8%"),
        pitch=cfg.get("pitch", "+2Hz"),
    )
    await comm.save(str(out_mp3))


def _kokoro_to_wav(text: str, out_wav: Path, speed: float = 1.08) -> None:
    global _KOKORO_PIPELINE
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline

    if _KOKORO_PIPELINE is None:
        LOG.info("Initializing Kokoro fallback pipeline (lang_code='a') ...")
        _KOKORO_PIPELINE = KPipeline(lang_code="a")

    chunks = []
    for _, _, audio in _KOKORO_PIPELINE(text, voice="af_bella", speed=speed):
        if audio is not None and len(audio) > 0:
            chunks.append(np.asarray(audio, dtype=np.float32))
    if not chunks:
        raise RuntimeError("Kokoro TTS produced no audio chunks")
    full_audio = np.concatenate(chunks, axis=0)
    raw_wav = out_wav.with_suffix(".kokoro24k.wav")
    sf.write(str(raw_wav), full_audio, 24000)
    run_cmd([
        "ffmpeg", "-y", "-i", str(raw_wav),
        "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(out_wav),
    ])
    raw_wav.unlink(missing_ok=True)


def synthesize_voiceover(episode: dict[str, Any], ep_build: Path, force: bool = False) -> tuple[Path, list[dict[str, Any]]]:
    vo_dir = ep_build / "vo"
    vo_dir.mkdir(parents=True, exist_ok=True)
    cfg = episode["voiceover_config"]
    timings: list[dict[str, Any]] = []
    scene_wavs: list[Path] = []
    cursor = 0.0

    for scene in episode["scenes"]:
        sid = int(scene["scene_id"])
        text = str(scene["vo_text"]).strip()
        pause_ms = int(scene.get("pause_after_ms", 200))
        final_wav = vo_dir / f"scene_{sid:02d}.wav"

        if force or not final_wav.exists() or final_wav.stat().st_size < 1000:
            raw_wav = vo_dir / f"scene_{sid:02d}.raw.wav"
            tmp_mp3 = vo_dir / f"scene_{sid:02d}.tmp.mp3"
            synthesized = False
            for attempt in range(1, 3):
                try:
                    asyncio.run(_edge_tts_to_mp3(text, tmp_mp3, cfg))
                    if tmp_mp3.exists() and tmp_mp3.stat().st_size > 200:
                        run_cmd([
                            "ffmpeg", "-y", "-i", str(tmp_mp3),
                            "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(raw_wav),
                        ])
                        synthesized = True
                        LOG.info("VO scene %02d synthesized via edge-tts", sid)
                        break
                except Exception as exc:
                    LOG.warning("edge-tts attempt %d failed for scene %02d: %s", attempt, sid, exc)
                    time.sleep(1.5)
                finally:
                    tmp_mp3.unlink(missing_ok=True)

            if not synthesized:
                LOG.warning("Falling back to kokoro-tts for scene %02d ...", sid)
                _kokoro_to_wav(text, raw_wav, speed=1.08)
                LOG.info("VO scene %02d synthesized via kokoro-tts", sid)

            _append_silence(raw_wav, pause_ms, final_wav)
            raw_wav.unlink(missing_ok=True)
        else:
            LOG.info("VO scene %02d cached: %s", sid, final_wav.name)

        dur = _get_wav_duration(final_wav)
        timings.append({
            "scene_id": sid,
            "start_sec": round(cursor, 4),
            "end_sec": round(cursor + dur, 4),
            "duration_sec": round(dur, 4),
            "pause_after_ms": pause_ms,
        })
        cursor += dur
        scene_wavs.append(final_wav)

    concat_list = vo_dir / "vo_concat.txt"
    concat_list.write_text("".join(f"file '{p.name}'\n" for p in scene_wavs), encoding="utf-8")
    master_vo = vo_dir / "master_vo.wav"
    tmp_master = vo_dir / "master_vo.tmp.wav"
    run_cmd([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_list),
        "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", str(tmp_master),
    ], cwd=vo_dir)
    tmp_master.replace(master_vo)

    timings_path = vo_dir / "scene_timings.json"
    timings_path.write_text(json.dumps(timings, indent=2) + "\n", encoding="utf-8")

    LOG.info("=== Scene VO Timing Summary (total=%.2fs) ===", cursor)
    for t in timings:
        LOG.info("  Scene %02d: %6.2fs -> %6.2fs (dur=%5.2fs, pause=%dms)",
                 t["scene_id"], t["start_sec"], t["end_sec"], t["duration_sec"], t["pause_after_ms"])
    return master_vo, timings


def _ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    cs = int(round(sec * 100))
    h, rem = divmod(cs, 360000)
    m, rem = divmod(rem, 6000)
    s, c = divmod(rem, 100)
    return f"{h}:{m:02d}:{s:02d}.{c:02d}"


def _escape_ass(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    return text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")


def generate_subtitles(
    episode: dict[str, Any],
    master_vo: Path,
    font_family: str,
    ep_build: Path,
    total_dur: float,
    force: bool = False,
) -> Path:
    subs_path = ep_build / "vo" / "subs.ass"
    if not force and subs_path.exists() and subs_path.stat().st_size > 200:
        LOG.info("Using cached subtitles: %s", subs_path.name)
        return subs_path

    from faster_whisper import WhisperModel

    LOG.info("Running faster-whisper (base.en) for word-level timestamps ...")
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    initial_prompt = f"Vexa, Bell-Ringer, Charter Isles, Old Man Kael, Warden Seal. {episode.get('title', '')}"
    segments, _ = model.transcribe(
        str(master_vo),
        language="en",
        word_timestamps=True,
        vad_filter=False,
        beam_size=5,
        initial_prompt=initial_prompt,
    )

    events: list[tuple[float, float, str]] = []
    prev_end = 0.0
    for seg in segments:
        if not seg.words:
            continue
        for w in seg.words:
            token = _escape_ass(w.word or "")
            if not token:
                continue
            start = max(prev_end, float(w.start))
            end = max(start + 0.06, float(w.end))
            if total_dur > 0 and start < total_dur:
                end = min(end, max(start + 0.06, total_dur))
            prev_end = end
            events.append((start, end, token))

    width, height = parse_resolution(episode["format"]["resolution"])
    bold_flag = 0 if "bold" in font_family.lower() else -1
    header = "\n".join([
        "[Script Info]",
        f"Title: {episode.get('title', episode['episode_id'])}",
        "ScriptType: v4.00+",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        f"PlayResX: {width}",
        f"PlayResY: {height}",
        "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, "
        "Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        f"Style: Default,{font_family},92,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,"
        f"{bold_flag},0,0,0,100,100,0,0,1,8,3,2,40,40,480,1",
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
        "",
    ])
    pop_tag = r"{\fscx85\fscy85\t(0,50,\fscx108\fscy108)\t(50,80,\fscx100\fscy100)}"
    lines = [
        f"Dialogue: 0,{_ass_time(st)},{_ass_time(en)},Default,,0,0,0,,{pop_tag}{word}"
        for st, en, word in events
    ]
    subs_path.write_text(header + "\n".join(lines) + "\n", encoding="utf-8")
    LOG.info("Exported %d word-level subtitle events to %s", len(events), subs_path.name)
    return subs_path


def _save_normalized_png(raw_bytes: bytes, out_path: Path, width: int, height: int) -> None:
    from PIL import Image, ImageOps

    with Image.open(io.BytesIO(raw_bytes)) as img:
        img.load()
        rgb = img.convert("RGB")
        fitted = ImageOps.fit(rgb, (width, height), method=Image.Resampling.LANCZOS)
        tmp = out_path.with_suffix(".tmp.png")
        fitted.save(tmp, format="PNG")
        tmp.replace(out_path)


def _shorten_prompt(prompt: str, max_len: int = 240) -> str:
    if len(prompt) <= max_len:
        return prompt
    cut = prompt[:max_len]
    return cut.rsplit(" ", 1)[0].rstrip(",;.")


def _try_imagen(api_key: str, prompt: str, out_png: Path, width: int, height: int) -> bool:
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        res = client.models.generate_images(
            model="imagen-3.0-generate-002",
            prompt=prompt,
            config=types.GenerateImagesConfig(number_of_images=1, aspect_ratio="9:16"),
        )
        gen = res.generated_images[0].image
        img_bytes = getattr(gen, "image_bytes", None)
        if img_bytes:
            _save_normalized_png(img_bytes, out_png, width, height)
            return True
        tmp_raw = out_png.with_suffix(".imagen.png")
        gen.save(str(tmp_raw))
        _save_normalized_png(tmp_raw.read_bytes(), out_png, width, height)
        tmp_raw.unlink(missing_ok=True)
        return True
    except Exception as exc:
        LOG.warning("Imagen generation failed, falling back to Pollinations.ai: %s", exc)
        return False


def _download_pollinations(scene_id: int, prompt: str, out_png: Path, width: int, height: int) -> None:
    backoffs = [5, 12, 25]
    for attempt in range(1, 5):
        use_prompt = _shorten_prompt(prompt) if attempt == 4 else prompt
        encoded = urllib.parse.quote(use_prompt, safe="")
        extra = "&model=flux" if attempt >= 3 else ""
        url = (
            f"https://image.pollinations.ai/prompt/{encoded}"
            f"?width={width}&height={height}&nologo=true&seed={scene_id * 42}{extra}"
        )
        try:
            LOG.info("Pollinations.ai scene %02d (attempt %d/4) ...", scene_id, attempt)
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = resp.read()
            if len(data) < 2048:
                raise RuntimeError(f"Response too small ({len(data)} bytes)")
            _save_normalized_png(data, out_png, width, height)
            time.sleep(1.5)
            return
        except Exception as exc:
            LOG.warning("Pollinations.ai attempt %d failed for scene %02d: %s", attempt, scene_id, exc)
            if attempt <= len(backoffs):
                time.sleep(backoffs[attempt - 1])
    raise RuntimeError(f"All Pollinations.ai attempts failed for scene {scene_id:02d}")


def _create_fallback_visual(scene_id: int, out_png: Path, width: int, height: int) -> None:
    """Create a deterministic local fallback when external image providers are unavailable."""
    from PIL import Image, ImageDraw, ImageFilter

    seed = (scene_id * 104729) & 0xFFFFFFFF
    hue = seed % 360

    def hsv_rgb(h: int, s: int, v: int) -> tuple[int, int, int]:
        import colorsys

        r, g, b = colorsys.hsv_to_rgb(h / 360.0, s / 100.0, v / 100.0)
        return int(r * 255), int(g * 255), int(b * 255)

    top = hsv_rgb(hue, 38, 92)
    bottom = hsv_rgb((hue + 42) % 360, 48, 58)
    img = Image.new("RGB", (width, height), bottom)
    pixels = img.load()
    for y in range(height):
        t = y / max(1, height - 1)
        row = tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        for x in range(width):
            pixels[x, y] = row

    glow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    cx = int(width * (0.24 + ((scene_id * 17) % 52) / 100.0))
    cy = int(height * (0.28 + ((scene_id * 11) % 25) / 100.0))
    radius = int(min(width, height) * 0.28)
    glow_draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(255, 220, 140, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(int(min(width, height) * 0.08)))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")

    draw = ImageDraw.Draw(img)
    island_y = int(height * 0.66)
    island_w = int(width * 0.78)
    island_x = (width - island_w) // 2
    island_color = hsv_rgb((hue + 160) % 360, 32, 78)
    draw.ellipse((island_x, island_y, island_x + island_w, island_y + int(height * 0.15)), fill=island_color)

    tower_w = int(width * 0.18)
    tower_h = int(height * 0.34)
    tower_x = int(width * (0.48 + ((scene_id % 3) - 1) * 0.08))
    tower_y = island_y - tower_h
    tower_color = hsv_rgb((hue + 210) % 360, 30, 64)
    draw.rounded_rectangle(
        (tower_x - tower_w // 2, tower_y, tower_x + tower_w // 2, island_y),
        radius=int(tower_w * 0.12),
        fill=tower_color,
        outline=(255, 210, 120, 255),
        width=max(4, width // 270),
    )
    draw.polygon(
        (
            (tower_x - int(tower_w * 0.72), tower_y + int(tower_h * 0.18)),
            (tower_x, tower_y - int(tower_h * 0.18)),
            (tower_x + int(tower_w * 0.72), tower_y + int(tower_h * 0.18)),
        ),
        fill=hsv_rgb((hue + 260) % 360, 42, 70),
    )

    for i in range(18):
        px = int(((i * 83 + seed) % (width + 200)) - 100)
        py = int(height * (0.12 + ((i * 37 + seed) % 68) / 100.0))
        size = int(min(width, height) * (0.008 + (i % 4) * 0.003))
        draw.ellipse((px - size, py - size, px + size, py + size), fill=(255, 245, 210, 170))

    out_png.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_png.with_suffix(".fallback.tmp.png")
    img.save(tmp, format="PNG")
    tmp.replace(out_png)
    LOG.warning("Created local fallback visual for scene %02d: %s", scene_id, out_png.name)


def _try_veo(api_key: str, prompt: str, img_path: Path, out_mp4: Path) -> bool:
    tmp_mp4 = out_mp4.with_suffix(".tmp.mp4")
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        image = types.Image.from_file(location=str(img_path))
        cfg = types.GenerateVideosConfig(aspect_ratio="9:16", number_of_videos=1)
        try:
            source = types.GenerateVideosSource(prompt=prompt, image=image)
            op = client.models.generate_videos(model="veo-2.0-generate-001", source=source, config=cfg)
        except TypeError:
            op = client.models.generate_videos(model="veo-2.0-generate-001", prompt=prompt, image=image, config=cfg)

        deadline = time.time() + 300
        while not op.done:
            if time.time() > deadline:
                raise TimeoutError("Veo polling exceeded 300s")
            time.sleep(10)
            op = client.operations.get(op)

        gen_vid = op.response.generated_videos[0].video
        vid_bytes = getattr(gen_vid, "video_bytes", None)
        if vid_bytes:
            tmp_mp4.write_bytes(vid_bytes)
        else:
            dl = client.files.download(file=gen_vid)
            if isinstance(dl, (bytes, bytearray)):
                tmp_mp4.write_bytes(dl)
            elif hasattr(gen_vid, "save"):
                gen_vid.save(str(tmp_mp4))
            else:
                raise RuntimeError("Could not extract video bytes from Veo response")

        if tmp_mp4.exists() and tmp_mp4.stat().st_size > MIN_ASSET_BYTES and probe_duration(tmp_mp4) > 0.2:
            tmp_mp4.replace(out_mp4)
            LOG.info("Veo video generated: %s", out_mp4.name)
            return True
        raise RuntimeError("Veo output failed ffprobe validation")
    except Exception as exc:
        LOG.warning("Veo video generation skipped/failed for %s (falling back to FFmpeg motion): %s", out_mp4.name, exc)
        tmp_mp4.unlink(missing_ok=True)
        return False


def generate_scene_visual(
    scene: dict[str, Any],
    scenes_dir: Path,
    width: int,
    height: int,
    skip_veo: bool = False,
    force: bool = False,
) -> Path:
    scenes_dir.mkdir(parents=True, exist_ok=True)
    sid = int(scene["scene_id"])
    prompt = scene["expanded_prompt"]
    mode = scene.get("render_mode", "still")
    img_path = scenes_dir / f"scene_{sid:02d}.png"
    vid_path = scenes_dir / f"scene_{sid:02d}.mp4"
    api_key = os.getenv("GEMINI_API_KEY", "").strip()

    if not force and mode == "video" and vid_path.exists() and vid_path.stat().st_size > MIN_ASSET_BYTES:
        LOG.info("Using cached Veo video: %s", vid_path.name)
        return vid_path

    if force or not img_path.exists() or img_path.stat().st_size < MIN_ASSET_BYTES:
        got_img = False
        if api_key:
            LOG.info("Tier 1 Imagen generating scene %02d ...", sid)
            got_img = _try_imagen(api_key, prompt, img_path, width, height)
        if not got_img:
            LOG.info("Tier 2 Pollinations.ai generating scene %02d ...", sid)
            try:
                _download_pollinations(sid, prompt, img_path, width, height)
            except Exception as exc:
                LOG.warning("Tier 3 local fallback enabled for scene %02d: %s", sid, exc)
                _create_fallback_visual(sid, img_path, width, height)
    else:
        LOG.info("Using cached image: %s", img_path.name)

    if mode == "video" and api_key and not skip_veo:
        if force or not vid_path.exists() or vid_path.stat().st_size < MIN_ASSET_BYTES:
            if _try_veo(api_key, prompt, img_path, vid_path):
                return vid_path

    return img_path


def _ensure_vfx_overlay(vfx_name: str, vfx_dir: Path, width: int, height: int) -> tuple[Path, int, bool]:
    """Generate cached RGBA PNG overlay sequences via Pillow.

    Returns (frame_pattern_path, framerate, loop_forever).
    """
    import math
    import random
    from PIL import Image, ImageDraw, ImageFilter

    out_sub = vfx_dir / vfx_name
    out_sub.mkdir(parents=True, exist_ok=True)
    cx, cy = width // 2, int(height * 0.46)

    if vfx_name == "speed_lines":
        frame0 = out_sub / "frame_00.png"
        if not frame0.exists():
            max_r = int(math.hypot(width, height) * 0.68)
            for idx in range(3):
                rng = random.Random(100 + idx)
                img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
                draw = ImageDraw.Draw(img)
                for _ in range(95):
                    ang = rng.uniform(0, 2 * math.pi)
                    inner = rng.uniform(min(width, height) * 0.24, min(width, height) * 0.46)
                    x1 = cx + math.cos(ang) * inner
                    y1 = cy + math.sin(ang) * inner
                    x2 = cx + math.cos(ang) * max_r
                    y2 = cy + math.sin(ang) * max_r
                    lw = rng.randint(2, 9)
                    alpha = rng.randint(120, 235)
                    draw.line((x1, y1, x2, y2), fill=(255, 255, 255, alpha), width=lw)
                img.save(out_sub / f"frame_{idx:02d}.png")
        return out_sub / "frame_%02d.png", 12, True

    if vfx_name == "spark_particles":
        frame0 = out_sub / "frame_00.png"
        if not frame0.exists():
            colors = [(255, 212, 96), (96, 238, 255), (255, 255, 255)]
            for idx in range(3):
                rng = random.Random(200 + idx)
                img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
                draw = ImageDraw.Draw(img)
                for _ in range(48):
                    px = rng.randint(30, width - 30)
                    py = rng.randint(int(height * 0.08), int(height * 0.78))
                    sz = rng.randint(6, 22)
                    col = rng.choice(colors)
                    alpha = rng.randint(150, 245)
                    ang = rng.uniform(0, math.pi)
                    dx = math.cos(ang) * sz
                    dy = math.sin(ang) * sz
                    draw.polygon(
                        [
                            (px + dx, py + dy),
                            (px - dy * 0.35, py + dx * 0.35),
                            (px - dx, py - dy),
                            (px + dy * 0.35, py - dx * 0.35),
                        ],
                        fill=(*col, alpha),
                    )
                img = img.filter(ImageFilter.GaussianBlur(radius=0.6))
                img.save(out_sub / f"frame_{idx:02d}.png")
        return out_sub / "frame_%02d.png", 10, True

    if vfx_name == "shockwave_ring":
        frame0 = out_sub / "frame_00.png"
        if not frame0.exists():
            n_frames = 18
            for idx in range(n_frames):
                p = idx / float(max(1, n_frames - 1))
                img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
                draw = ImageDraw.Draw(img)
                radius = int(60 + (min(width, height) * 0.72) * (p ** 0.72))
                alpha = int(245 * (1.0 - p))
                lw = max(4, int(30 * (1.0 - p * 0.65)))
                bbox = (cx - radius, cy - radius, cx + radius, cy + radius)
                draw.ellipse(bbox, outline=(40, 240, 255, alpha), width=lw)
                inner_r = max(10, radius - lw)
                draw.ellipse(
                    (cx - inner_r, cy - inner_r, cx + inner_r, cy + inner_r),
                    outline=(220, 255, 255, int(alpha * 0.8)),
                    width=max(2, lw // 3),
                )
                img = img.filter(ImageFilter.GaussianBlur(radius=2.0))
                img.save(out_sub / f"frame_{idx:02d}.png")
        return out_sub / "frame_%02d.png", 30, False

    raise ValueError(f"Unsupported overlay VFX: {vfx_name}")


def _even_int(val: float) -> int:
    n = max(2, int(round(val)))
    return n if n % 2 == 0 else n + 1


def render_scene_clip(
    scene: dict[str, Any],
    visual_path: Path,
    timing: dict[str, Any],
    clips_dir: Path,
    vfx_dir: Path,
    width: int,
    height: int,
    fps: int,
    force: bool = False,
) -> Path:
    clips_dir.mkdir(parents=True, exist_ok=True)
    sid = int(scene["scene_id"])
    out_clip = clips_dir / f"scene_{sid:02d}.mp4"
    start_frame = int(round(timing["start_sec"] * fps))
    end_frame = int(round(timing["end_sec"] * fps))
    n_frames = max(1, end_frame - start_frame)
    dur = n_frames / float(fps)

    if not force and out_clip.exists() and out_clip.stat().st_size > MIN_ASSET_BYTES:
        LOG.info("Using cached clip: %s", out_clip.name)
        return out_clip

    is_video = visual_path.suffix.lower() == ".mp4"
    motion = str(scene.get("motion", "zoom_in")).lower()
    vfx_list = [str(v).lower() for v in scene.get("vfx", ["none"]) if str(v).lower() != "none"]
    transition = str(scene.get("transition", "hard_cut")).lower()

    inputs: list[str] = []
    if is_video:
        inputs.extend(["-stream_loop", "-1", "-i", str(visual_path)])
        base_vf = (
            f"fps={fps},scale={width}:{height}:force_original_aspect_ratio=increase,"
            f"crop={width}:{height},trim=end_frame={n_frames},setpts=PTS-STARTPTS"
        )
    else:
        inputs.extend(["-i", str(visual_path)])
        if motion == "zoom_punch":
            ow, oh = _even_int(width * 4 / 3), _even_int(height * 4 / 3)
            base_vf = (
                f"scale={ow}:{oh}:force_original_aspect_ratio=increase,crop={ow}:{oh},"
                f"zoompan=z='1.04+0.11*exp(-on/6)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                f":d={n_frames}:s={width}x{height}:fps={fps},trim=end_frame={n_frames},setpts=PTS-STARTPTS"
            )
        elif motion == "shake":
            ow, oh = _even_int(width * 1140 / 1080), _even_int(height * 2026 / 1920)
            base_vf = (
                f"scale={ow}:{oh}:force_original_aspect_ratio=increase,crop={ow}:{oh},"
                f"loop=loop={max(0, n_frames - 1)}:size=1:start=0,setpts=N/({fps}*TB),"
                f"crop={width}:{height}:'(in_w-out_w)/2+12*sin(n*1.9)*exp(-n/18)'"
                f":'(in_h-out_h)/2+12*cos(n*2.3)*exp(-n/18)',"
                f"trim=end_frame={n_frames},setpts=PTS-STARTPTS"
            )
        elif motion == "pan_left":
            ow, oh = _even_int(width * 1242 / 1080), _even_int(height * 2208 / 1920)
            denom = max(1, n_frames - 1)
            base_vf = (
                f"scale={ow}:{oh}:force_original_aspect_ratio=increase,crop={ow}:{oh},"
                f"loop=loop={max(0, n_frames - 1)}:size=1:start=0,setpts=N/({fps}*TB),"
                f"crop={width}:{height}:'(in_w-out_w)*(1-n/{denom})':'(in_h-out_h)/2',"
                f"trim=end_frame={n_frames},setpts=PTS-STARTPTS"
            )
        else:  # zoom_in default
            ow, oh = _even_int(width * 4 / 3), _even_int(height * 4 / 3)
            base_vf = (
                f"scale={ow}:{oh}:force_original_aspect_ratio=increase,crop={ow}:{oh},"
                f"zoompan=z='1+0.08*on/{n_frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                f":d={n_frames}:s={width}x{height}:fps={fps},trim=end_frame={n_frames},setpts=PTS-STARTPTS"
            )

    inline_vfx: list[str] = []
    overlay_vfx: list[str] = []
    for v in vfx_list:
        if v == "dark_vignette":
            inline_vfx.append("vignette=angle=PI/3.2:eval=init")
        elif v == "impact_flash":
            inline_vfx.append("eq=brightness='0.65*exp(-t*18)':contrast='1+0.35*exp(-t*18)':eval=frame")
        elif v in ("speed_lines", "shockwave_ring", "spark_particles"):
            overlay_vfx.append(v)
        else:
            LOG.warning("Ignoring unknown VFX tag %r on scene %02d", v, sid)

    trans_filters: list[str] = []
    if transition == "whip_pan":
        st = max(0.0, dur - 0.10)
        trans_filters.append(f"avgblur=sizeX=40:sizeY=1:enable='gte(t,{st:.3f})'")
    elif transition == "fade_black":
        fd = min(0.45, max(0.1, dur * 0.3))
        st = max(0.0, dur - fd)
        trans_filters.append(f"fade=t=out:st={st:.3f}:d={fd:.3f}")

    filter_parts: list[str] = []
    chain = ",".join([base_vf] + inline_vfx)
    filter_parts.append(f"[0:v]{chain}[v0]")
    cur_label = "v0"
    input_idx = 1

    for idx, ov_name in enumerate(overlay_vfx):
        pattern, ov_fps, loop_forever = _ensure_vfx_overlay(ov_name, vfx_dir, width, height)
        if loop_forever:
            inputs.extend(["-stream_loop", "-1", "-framerate", str(ov_fps), "-start_number", "0", "-i", str(pattern)])
            ov_label = f"ov_{idx}"
            next_label = f"v{idx + 1}"
            filter_parts.append(f"[{input_idx}:v]format=rgba,fps={fps}[{ov_label}]")
            filter_parts.append(f"[{cur_label}][{ov_label}]overlay=0:0:shortest=1:format=auto[{next_label}]")
        else:
            delay_sec = 0.0
            if ov_name == "shockwave_ring" and scene.get("sfx"):
                cand = float(scene["sfx"][0].get("offset_ms", 0)) / 1000.0
                if 0.0 < cand < max(0.0, dur - 0.3):
                    delay_sec = cand
            inputs.extend(["-framerate", str(ov_fps), "-start_number", "0", "-i", str(pattern)])
            ov_label = f"ov_{idx}"
            next_label = f"v{idx + 1}"
            if delay_sec > 0.0:
                filter_parts.append(f"[{input_idx}:v]format=rgba,setpts=PTS+{delay_sec:.3f}/TB[{ov_label}]")
                filter_parts.append(
                    f"[{cur_label}][{ov_label}]overlay=0:0:eof_action=pass:format=auto:"
                    f"enable='gte(t,{delay_sec:.3f})'[{next_label}]"
                )
            else:
                filter_parts.append(f"[{input_idx}:v]format=rgba[{ov_label}]")
                filter_parts.append(f"[{cur_label}][{ov_label}]overlay=0:0:eof_action=pass:format=auto[{next_label}]")
        cur_label = next_label
        input_idx += 1

    tail_chain = ",".join(trans_filters + ["format=yuv420p"])
    filter_parts.append(f"[{cur_label}]{tail_chain}[vout]")

    tmp_clip = out_clip.with_suffix(".tmp.mp4")
    cmd = [
        "ffmpeg", "-y", *inputs,
        "-filter_complex", ";".join(filter_parts),
        "-map", "[vout]", "-frames:v", str(n_frames), "-r", str(fps),
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p", "-an",
        str(tmp_clip),
    ]
    run_cmd(cmd)
    tmp_clip.replace(out_clip)
    LOG.info("Rendered clip %s (%d frames, %.2fs, mode=%s, motion=%s, vfx=%s)",
             out_clip.name, n_frames, dur, "veo" if is_video else "still", motion, vfx_list or ["none"])
    return out_clip


def mix_master_audio(
    episode: dict[str, Any],
    master_vo: Path,
    timings: list[dict[str, Any]],
    ep_build: Path,
) -> Path:
    total_dur = timings[-1]["end_sec"]
    target_lufs = float(episode["format"].get("target_lufs", -14))
    timing_map = {int(t["scene_id"]): t for t in timings}

    inputs = ["-i", str(master_vo)]
    parts = [f"[0:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=-3dB,asplit=2[vo_main][vo_sc]"]
    next_idx = 1
    mix_labels = ["[vo_main]"]

    bgm_labels: list[str] = []
    for i, bgm in enumerate(episode.get("bgm_tracks", [])):
        bgm_path = ROOT_DIR / bgm["file"]
        if not bgm_path.exists():
            continue
        s_start = int(bgm.get("start_scene", timings[0]["scene_id"]))
        s_end = int(bgm.get("end_scene", timings[-1]["scene_id"]))
        t0 = timing_map.get(s_start, timings[0])["start_sec"]
        t1 = timing_map.get(s_end, timings[-1])["end_sec"]
        track_dur = max(0.25, t1 - t0)
        delay_ms = int(round(t0 * 1000))
        base_db = float(bgm.get("base_db", -18))
        fade_out_st = max(0.0, track_dur - 0.25)

        inputs.extend(["-stream_loop", "-1", "-i", str(bgm_path)])
        lbl = f"[bgm_{i}]"
        parts.append(
            f"[{next_idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,"
            f"atrim=0:{track_dur:.3f},asetpts=PTS-STARTPTS,"
            f"afade=t=in:st=0:d=0.25,afade=t=out:st={fade_out_st:.3f}:d=0.25,"
            f"volume={base_db}dB,adelay={delay_ms}|{delay_ms}{lbl}"
        )
        bgm_labels.append(lbl)
        next_idx += 1

    if bgm_labels:
        if len(bgm_labels) == 1:
            parts.append(f"{bgm_labels[0]}apad=whole_dur={total_dur:.3f}[bgm_bus]")
        else:
            parts.append(
                f"{''.join(bgm_labels)}amix=inputs={len(bgm_labels)}:duration=longest:"
                f"dropout_transition=0:normalize=0,apad=whole_dur={total_dur:.3f}[bgm_bus]"
            )
        parts.append(
            f"[vo_sc]apad=whole_dur={total_dur:.3f}[vo_sc_pad]"
        )
        parts.append(
            "[bgm_bus][vo_sc_pad]sidechaincompress=threshold=0.02:ratio=6:attack=25:release=300:makeup=1[bgm_duck]"
        )
        mix_labels.append("[bgm_duck]")
    else:
        parts.append("[vo_sc]anullsink")

    sfx_labels: list[str] = []
    sfx_counter = 0
    for scene in episode["scenes"]:
        sid = int(scene["scene_id"])
        sc_start = timing_map[sid]["start_sec"]
        for sfx in scene.get("sfx", []):
            name = str(sfx.get("name", "")).strip()
            if not name:
                continue
            wav = SFX_DIR / f"{name}.wav"
            if not wav.exists():
                continue
            offset_ms = float(sfx.get("offset_ms", 0))
            db = float(sfx.get("db", -6))
            delay_ms = max(0, int(round(sc_start * 1000.0 + offset_ms)))
            inputs.extend(["-i", str(wav)])
            lbl = f"[sfx_{sfx_counter}]"
            parts.append(
                f"[{next_idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,"
                f"volume={db}dB,adelay={delay_ms}|{delay_ms}{lbl}"
            )
            sfx_labels.append(lbl)
            sfx_counter += 1
            next_idx += 1

    if sfx_labels:
        if len(sfx_labels) == 1:
            parts.append(f"{sfx_labels[0]}anull[sfx_bus]")
        else:
            parts.append(
                f"{''.join(sfx_labels)}amix=inputs={len(sfx_labels)}:duration=longest:"
                f"dropout_transition=0:normalize=0[sfx_bus]"
            )
        mix_labels.append("[sfx_bus]")

    parts.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:"
        f"dropout_transition=0:normalize=0,apad=whole_dur={total_dur:.3f},"
        f"atrim=0:{total_dur:.3f},asetpts=PTS-STARTPTS,"
        f"loudnorm=I={target_lufs}:TP=-1.5:LRA=11[aout]"
    )

    filter_script = ep_build / "audio_filter.txt"
    filter_script.write_text(";\n".join(parts) + "\n", encoding="utf-8")
    out_wav = ep_build / "master_audio.wav"
    tmp_wav = ep_build / "master_audio.tmp.wav"
    run_cmd([
        "ffmpeg", "-y", *inputs,
        "-filter_complex_script", str(filter_script),
        "-map", "[aout]", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le",
        str(tmp_wav),
    ])
    tmp_wav.replace(out_wav)
    LOG.info("Mixed master audio: %s (%.2fs, target=%s LUFS)", out_wav.name, total_dur, target_lufs)
    return out_wav


def compose_final_video(
    episode: dict[str, Any],
    clip_paths: list[Path],
    master_audio: Path,
    subs_path: Path,
    ep_build: Path,
) -> Path:
    fps = int(episode["format"]["fps"])
    clips_list = ep_build / "clips_list.txt"
    clips_list.write_text(
        "".join(f"file 'clips/{p.name}'\n" for p in clip_paths),
        encoding="utf-8",
    )
    final_mp4 = ep_build / "final.mp4"
    tmp_mp4 = ep_build / "final.tmp.mp4"

    rel_clips_list = clips_list.relative_to(ROOT_DIR).as_posix()
    rel_audio = master_audio.relative_to(ROOT_DIR).as_posix()
    rel_subs = subs_path.relative_to(ROOT_DIR).as_posix()
    rel_fonts = FONTS_DIR.relative_to(ROOT_DIR).as_posix()
    rel_tmp = tmp_mp4.relative_to(ROOT_DIR).as_posix()

    run_cmd([
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0", "-i", rel_clips_list,
        "-i", rel_audio,
        "-vf", f"ass={rel_subs}:fontsdir={rel_fonts}",
        "-map", "0:v:0", "-map", "1:a:0",
        "-r", str(fps),
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "44100",
        "-shortest", "-movflags", "+faststart",
        rel_tmp,
    ], cwd=ROOT_DIR)
    tmp_mp4.replace(final_mp4)

    info = probe_media_info(final_mp4)
    size_mb = final_mp4.stat().st_size / (1024 * 1024)
    dur = float(info.get("format", {}).get("duration", 0.0) or 0.0)
    v_stream = next((s for s in info.get("streams", []) if s.get("codec_type") == "video"), {})
    res_str = f"{v_stream.get('width', '?')}x{v_stream.get('height', '?')}"
    fps_str = v_stream.get("r_frame_rate", "?")
    LOG.info("=== FINAL VIDEO READY ===")
    LOG.info("  Path       : %s", final_mp4)
    LOG.info("  Resolution : %s | FPS: %s", res_str, fps_str)
    LOG.info("  Duration   : %.2fs | Size: %.2f MB", dur, size_mb)
    return final_mp4


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Automated Lore-Short Video Factory renderer")
    parser.add_argument("episode_json", help="Path to episode JSON (e.g. episodes/episode_01.json)")
    parser.add_argument("--dry-run", action="store_true", help="Validate JSON, tokens, and FFmpeg without rendering")
    parser.add_argument("--skip-veo", action="store_true", help="Skip Veo 2 video generation even if GEMINI_API_KEY is set")
    parser.add_argument("--force", action="store_true", help="Regenerate cached VO, subtitles, visuals, and clips")
    parser.add_argument("--verbose", action="store_true", help="Enable verbose debug logging")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    setup_logging(verbose=args.verbose)

    ep_path = Path(args.episode_json)
    if not ep_path.is_absolute():
        cand = (Path.cwd() / ep_path).resolve()
        ep_path = cand if cand.exists() else (ROOT_DIR / ep_path).resolve()

    episode = load_and_validate_episode(ep_path)

    if args.dry_run:
        return print_dry_run_report(episode, ep_path)

    ffmpeg_bin, ffprobe_bin, _ = check_ffmpeg_tools()
    if not ffmpeg_bin or not ffprobe_bin:
        LOG.error("ffmpeg and ffprobe are required on PATH.")
        return 1

    width, height = parse_resolution(episode["format"]["resolution"])
    fps = int(episode["format"]["fps"])
    ep_build = BUILD_DIR / episode["episode_id"]
    ep_build.mkdir(parents=True, exist_ok=True)

    _, font_family = ensure_font()
    ensure_audio_assets(episode)

    master_vo, timings = synthesize_voiceover(episode, ep_build, force=args.force)
    total_dur = timings[-1]["end_sec"]
    subs_path = generate_subtitles(episode, master_vo, font_family, ep_build, total_dur, force=args.force)

    scenes_dir = ep_build / "scenes"
    clips_dir = ep_build / "clips"
    vfx_dir = ep_build / "vfx"
    timing_map = {int(t["scene_id"]): t for t in timings}

    clip_paths: list[Path] = []
    for scene in episode["scenes"]:
        sid = int(scene["scene_id"])
        visual = generate_scene_visual(
            scene, scenes_dir, width, height, skip_veo=args.skip_veo, force=args.force
        )
        clip = render_scene_clip(
            scene, visual, timing_map[sid], clips_dir, vfx_dir, width, height, fps, force=args.force
        )
        clip_paths.append(clip)

    master_audio = mix_master_audio(episode, master_vo, timings, ep_build)
    compose_final_video(episode, clip_paths, master_audio, subs_path, ep_build)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
