#!/usr/bin/env python3
"""Generate V4.1 episode audio with a provider chain and explicit local fallbacks."""

import argparse
import base64
import difflib
import hashlib
import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from dataclasses import dataclass
from urllib.error import HTTPError
from urllib.parse import quote
import wave
from pathlib import Path
from typing import Callable

SAMPLE_RATE = 24000
CHANNELS = 1
SAMPLE_WIDTH = 2
ROOT = Path(__file__).resolve().parent.parent
EPISODE_PATH = ROOT / "episodes" / "ep001.json"
ASSET_DIR = ROOT / "assets" / "audio"
OUT_DIR = ROOT / "out"
AUDIO_PATH = Path("out/ep001_audio.wav")
TTS_CACHE_DIR = ROOT / ".cache" / "tts"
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
DEFAULT_TTS_PROVIDERS = "gemini,fish,elevenlabs"
GEMINI_STYLE = (
    "Narrate like an expressive, fast-paced lore Shorts/Reels storyteller: tense, "
    "dynamic, vivid, and emotionally engaged; never documentary or audiobook-like."
)
PROVIDER_NAMES = {"gemini", "fish", "elevenlabs"}
MAX_PROVIDER_RESPONSE_BYTES = 80 * 1024 * 1024


@dataclass(frozen=True)
class ProviderConfig:
    name: str
    api_key: str
    model: str
    voice: str
    style: str


@dataclass(frozen=True)
class ProviderAudio:
    provider: str
    model: str
    voice: str
    audio: bytes
    cached: bool


@dataclass(frozen=True)
class ShotAudioSegment:
    source_start: float
    source_end: float
    output_start: float
    output_duration: float
    tempo: float


class ProviderFailure(Exception):
    def __init__(self, reason: str, *, status_code: int | None = None):
        super().__init__(reason)
        self.reason = reason
        self.status_code = status_code


def parse_provider_list(value: str | None) -> list[str]:
    providers = [item.strip().lower() for item in (value or DEFAULT_TTS_PROVIDERS).split(",") if item.strip()]
    if not providers:
        raise ValueError("At least one provider must be selected")
    invalid = [provider for provider in providers if provider not in PROVIDER_NAMES]
    if invalid:
        raise ValueError(f"Unknown TTS provider(s): {', '.join(invalid)}")
    return list(dict.fromkeys(providers))


def normalized_script(episode: dict) -> str:
    return re.sub(r"\s+", " ", " ".join(shot["vo"].strip() for shot in episode["shots"])).strip()


def provider_config(provider: str, env: dict[str, str]) -> tuple[ProviderConfig | None, str | None]:
    if provider == "gemini":
        api_key = env.get("GEMINI_API_KEY", "").strip()
        model = (env.get("GEMINI_TTS_MODEL") or "gemini-3.8-flash-tts").strip()
        voice = (env.get("GEMINI_TTS_VOICE") or "Kore").strip()
        key_name = "GEMINI_API_KEY"
    elif provider == "fish":
        api_key = env.get("FISH_AUDIO_API_KEY", "").strip()
        model = (env.get("FISH_AUDIO_MODEL") or "s3-pro").strip()
        voice = env.get("FISH_AUDIO_VOICE_ID", "").strip()
        key_name = "FISH_AUDIO_API_KEY"
        if not voice:
            return None, "missing FISH_AUDIO_VOICE_ID"
    else:
        api_key = env.get("ELEVENLABS_API_KEY", "").strip()
        model = (env.get("ELEVENLABS_MODEL_ID") or "eleven_multilingual_v2").strip()
        voice = env.get("ELEVENLABS_VOICE_ID", "").strip()
        key_name = "ELEVENLABS_API_KEY"
        if not voice:
            return None, "missing ELEVENLABS_VOICE_ID"
    if not api_key:
        return None, f"missing {key_name}"
    if not model or not voice:
        return None, "missing model or voice configuration"
    if provider == "fish" and model not in {
        "s1", "s2-pro", "s2.1-pro", "s2.1-pro-free", "drama-3", "s3-pro", "s3-pro-free",
    }:
        return None, "unsupported Fish Audio model"
    return ProviderConfig(provider, api_key, model, voice, GEMINI_STYLE if provider == "gemini" else ""), None


def cache_key(config: ProviderConfig, script: str) -> str:
    payload = json.dumps(
        [config.name, config.model, config.voice, config.style, re.sub(r"\s+", " ", script).strip()],
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def is_wave_audio(audio: bytes) -> bool:
    return len(audio) >= 12 and audio[:4] == b"RIFF" and audio[8:12] == b"WAVE"


def pcm_levels(data: bytes, sample_width: int) -> tuple[float, float]:
    if sample_width not in {1, 2, 3, 4} or not data:
        return 0.0, 0.0
    sample_count = len(data) // sample_width
    if not sample_count:
        return 0.0, 0.0
    peak = 0
    sum_squares = 0
    scale = 1 << (sample_width * 8 - 1)
    for offset in range(0, sample_count * sample_width, sample_width):
        sample = int.from_bytes(data[offset:offset + sample_width], "little", signed=sample_width != 1)
        if sample_width == 1:
            sample -= 128
        magnitude = abs(sample)
        peak = max(peak, magnitude)
        sum_squares += sample * sample
    peak_level = peak / scale
    rms_level = math.sqrt(sum_squares / sample_count) / scale
    return peak_level, rms_level


def provider_audio_is_usable(audio: bytes) -> bool:
    if not is_wave_audio(audio):
        return False
    try:
        with wave.open(io.BytesIO(audio), "rb") as stream:
            frames = stream.readframes(stream.getnframes())
            peak, rms = pcm_levels(frames, stream.getsampwidth())
            return stream.getnframes() > 0 and peak > 0 and rms > 0.000316
    except (EOFError, ValueError, wave.Error):
        return False


def _request_details(config: ProviderConfig, script: str) -> tuple[str, dict[str, str], bytes, str]:
    if config.name == "gemini":
        body = {
            "model": config.model,
            "input": [{
                "type": "user_input",
                "content": [{
                    "type": "text",
                    "text": script,
                    "annotations": [{
                        "type": "speech_metadata",
                        "style": config.style,
                    }],
                }],
            }],
            "response_format": {"type": "audio"},
            "generation_config": {"speech_config": [{"voice": config.voice}]},
        }
        url = "https://generativelanguage.googleapis.com/v1beta/interactions"
        headers = {"x-goog-api-key": config.api_key, "Content-Type": "application/json"}
        expected = "application/json"
    elif config.name == "fish":
        body = {
            "text": script,
            "reference_id": config.voice,
            "temperature": 0.8,
            "top_p": 0.8,
            "prosody": {"speed": 1.0, "volume": 0, "normalize_loudness": True},
            "normalize": True,
            "format": "wav",
            "sample_rate": SAMPLE_RATE,
        }
        url = "https://api.fish.audio/v1/tts"
        headers = {
            "Authorization": f"Bearer {config.api_key}",
            "Content-Type": "application/json",
            "model": config.model,
        }
        expected = "audio/"
    else:
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{quote(config.voice, safe='')}?output_format=wav_24000"
        body = {
            "text": script,
            "model_id": config.model,
            "voice_settings": {
                "stability": 0.38,
                "similarity_boost": 0.78,
                "style": 0.65,
                "speed": 1.04,
            },
        }
        headers = {"xi-api-key": config.api_key, "Content-Type": "application/json"}
        expected = "audio/"
    return url, headers, json.dumps(body).encode("utf-8"), expected


def provider_request(config: ProviderConfig, script: str, max_attempts: int = 2) -> bytes:
    url, headers, data, expected_content_type = _request_details(config, script)
    for attempt in range(max_attempts):
        request = urllib.request.Request(url, data=data, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                content_type = response.headers.get("Content-Type", "").lower()
                response_data = response.read(MAX_PROVIDER_RESPONSE_BYTES + 1)
                if len(response_data) > MAX_PROVIDER_RESPONSE_BYTES:
                    raise ProviderFailure("response too large")
                if config.name == "gemini":
                    try:
                        payload = json.loads(response_data)
                        output_audio = payload.get("output_audio") if isinstance(payload, dict) else None
                        audio_data = output_audio.get("data") if isinstance(output_audio, dict) else None
                        if not audio_data and isinstance(payload, dict):
                            steps = payload.get("steps", [])
                            audio_data = next(
                                (
                                    item.get("data")
                                    for step in reversed(steps)
                                    if isinstance(step, dict)
                                    for item in reversed(step.get("content", []))
                                    if isinstance(item, dict) and item.get("type") == "audio" and item.get("data")
                                ),
                                None,
                            )
                        if not audio_data:
                            raise ProviderFailure("missing audio in response")
                        decoded = base64.b64decode(audio_data, validate=True)
                    except (AttributeError, ValueError, TypeError):
                        raise ProviderFailure("invalid audio response") from None
                    if not is_wave_audio(decoded):
                        raise ProviderFailure("invalid WAV audio response")
                    return decoded
                if not content_type.startswith(expected_content_type) or not is_wave_audio(response_data):
                    raise ProviderFailure("unexpected or empty audio response")
                return response_data
        except HTTPError as error:
            status = error.code
            key_name = {
                "gemini": "GEMINI_API_KEY",
                "fish": "FISH_AUDIO_API_KEY",
                "elevenlabs": "ELEVENLABS_API_KEY",
            }[config.name]
            try:
                summary = http_error_summary(error, {key_name: config.api_key})
            finally:
                error.close()
            if status == 429:
                reason = "rate limited or quota unavailable"
                if summary:
                    reason += f": {summary}"
                raise ProviderFailure(reason, status_code=status) from None
            if status in {401, 402, 403}:
                reason = {
                    401: "authentication denied",
                    402: "payment required or quota unavailable",
                    403: "permission denied",
                }[status]
                if summary:
                    reason += f": {summary}"
                raise ProviderFailure(reason, status_code=status) from None
            if status >= 500 and attempt + 1 < max_attempts:
                time.sleep(0.5)
                continue
            reason = f"HTTP {status}"
            if summary:
                reason += f": {summary}"
            raise ProviderFailure(reason, status_code=status) from None
        except OSError:
            if attempt + 1 < max_attempts:
                time.sleep(0.5)
                continue
            raise ProviderFailure("network timeout or connection failure") from None
    raise ProviderFailure("temporary provider failure")


def http_error_summary(error: HTTPError, env: dict[str, str] | None = None) -> str:
    try:
        body = error.read(16 * 1024)
    except OSError:
        return ""
    if not body:
        return ""
    try:
        payload = json.loads(body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return ""

    details: list[str] = []
    if isinstance(payload, dict):
        for key in ("status", "code"):
            value = payload.get(key)
            if isinstance(value, (str, int)) and str(value).strip():
                details.append(str(value).strip())
        for key in ("message", "reason"):
            value = payload.get(key)
            if isinstance(value, str) and value.strip():
                details.append(value.strip())
        error_value = payload.get("error")
        if isinstance(error_value, dict):
            for key in ("code", "status", "message"):
                value = error_value.get(key)
                if isinstance(value, (str, int)) and str(value).strip():
                    details.append(str(value).strip())
        elif isinstance(error_value, str) and error_value.strip():
            details.append(error_value.strip())
        detail = payload.get("detail")
        if isinstance(detail, str) and detail.strip():
            details.append(detail.strip())
        elif isinstance(detail, (dict, list)):
            details.append(json.dumps(detail, ensure_ascii=True, separators=(",", ":")))
    if not details:
        return ""
    safe = redact_secrets(" | ".join(details), env)
    safe = re.sub(r"[\x00-\x1f\x7f]+", " ", safe)
    return re.sub(r"\s+", " ", safe).strip()[:250]


def select_provider_audio(
    providers: list[str],
    script: str,
    env: dict[str, str] | None = None,
    cache_dir: Path = TTS_CACHE_DIR,
    request_audio=provider_request,
    audio_validator: Callable[[bytes], bool] | None = None,
) -> tuple[ProviderAudio | None, list[tuple[str, str]]]:
    environment = os.environ if env is None else env
    validator = audio_validator or is_wave_audio
    statuses: list[tuple[str, str]] = []
    cache_dir.mkdir(parents=True, exist_ok=True)
    for provider in providers:
        config, skipped = provider_config(provider, environment)
        if config is None:
            statuses.append((provider, f"skip: {skipped}"))
            continue
        digest = cache_key(config, script)
        cached_file = cache_dir / f"{digest}.bin"
        if cached_file.is_file() and cached_file.stat().st_size:
            audio = cached_file.read_bytes()
            if validator(audio):
                statuses.append((provider, "cached"))
                return ProviderAudio(provider, config.model, config.voice, audio, True), statuses
            cached_file.unlink()
        try:
            audio = request_audio(config, script)
            if not validator(audio):
                raise ProviderFailure("invalid, empty, or silent WAV audio response")
            temporary = cached_file.with_suffix(".part")
            temporary.write_bytes(audio)
            temporary.replace(cached_file)
            statuses.append((provider, "success"))
            return ProviderAudio(provider, config.model, config.voice, audio, False), statuses
        except ProviderFailure as error:
            statuses.append((provider, f"failed: {error.reason}"))
    return None, statuses


def redact_secrets(text: str, env: dict[str, str] | None = None) -> str:
    result = str(text)
    environment = os.environ if env is None else env
    for name, value in environment.items():
        if value and ("KEY" in name or "TOKEN" in name or "SECRET" in name):
            result = result.replace(value, "[REDACTED]")
    result = re.sub(r"(?i)(bearer\s+)[^\s,;]+", r"\1[REDACTED]", result)
    result = re.sub(
        r"(?i)((?:x-goog-api-key|xi-api-key|api[_-]?key|authorization)\s*[:=]\s*)[^\s,;]+",
        r"\1[REDACTED]",
        result,
    )
    return result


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
    system_binary = shutil.which("ffmpeg")
    if system_binary:
        return system_binary
    try:
        bundled = subprocess.run(
            ["node", "--input-type=module", "-e", "import ffmpeg from 'ffmpeg-static'; console.log(ffmpeg ?? '')"],
            cwd=ROOT,
            text=True,
            check=False,
            capture_output=True,
        ).stdout.strip()
        if bundled:
            return bundled
    except OSError:
        pass
    return "ffmpeg"


def ffprobe() -> str:
    configured = os.environ.get("FFPROBE_PATH")
    if configured:
        return configured
    return shutil.which("ffprobe") or "ffprobe"


def audio_duration(source: Path) -> float:
    result = subprocess.run(
        [
            ffprobe(), "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(source),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    try:
        duration = float(result.stdout.strip())
    except ValueError as error:
        raise RuntimeError(f"FFprobe returned an invalid duration for {source}") from error
    if not math.isfinite(duration) or duration <= 0:
        raise RuntimeError(f"FFprobe returned an invalid duration for {source}")
    return duration


def convert_to_wav(source: Path, target: Path, duration: float | None = None) -> None:
    filters = []
    if duration is not None:
        source_duration = audio_duration(source)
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


def build_local_voiceover(episode: dict, temporary: Path, voice_name: str, allow_edge_fallback: bool) -> Path:
    master = OUT_DIR / "ep001_vo.wav"
    try:
        kokoro = load_kokoro()
        voice = voice_for(kokoro, voice_name)
        print(f"Using Kokoro v1.0 INT8 CPU voiceover: {voice_name}")
    except Exception as error:
        if not allow_edge_fallback:
            raise
        print(f"Kokoro unavailable ({redact_secrets(error)}); explicit Edge fallback enabled.", file=sys.stderr)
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
                except Exception as error:
                    if not allow_edge_fallback:
                        raise
                    print(
                        f"Kokoro failed for shot {shot['id']} ({redact_secrets(error)}); "
                        "explicit Edge fallback enabled.",
                        file=sys.stderr,
                    )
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


def build_provider_voiceover(
    audio: bytes,
    temporary: Path,
    duration: float | None = None,
    output_path: Path | None = None,
) -> Path:
    if not is_wave_audio(audio):
        raise RuntimeError("Provider output must be a RIFF/WAVE file; refusing to wrap non-WAV audio")
    source = temporary / "provider-source.wav"
    normalized = temporary / "provider-normalized.wav"
    master = output_path or OUT_DIR / "ep001_vo.wav"
    source.write_bytes(audio)
    convert_to_wav(source, normalized, duration)
    run(
        [
            ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-i", str(normalized),
            "-af",
            "highpass=f=80,equalizer=f=3000:t=q:w=1:g=2.5,"
            "acompressor=threshold=-18dB:ratio=2.5:attack=10:release=120,"
            "loudnorm=I=-16:TP=-1.5:LRA=7",
            "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-c:a", "pcm_s16le", str(master),
        ]
    )
    return master


def measure_audio(path: Path) -> tuple[float, float]:
    duration = audio_duration(path)
    loudness_probe = subprocess.run(
        [
            ffmpeg(), "-hide_banner", "-nostats", "-i", str(path),
            "-af", "ebur128=framelog=verbose", "-f", "null", "-",
        ],
        check=False,
        capture_output=True,
        text=True,
    )
    loudness = re.findall(r"Integrated loudness:\s+I:\s*(-?\d+(?:\.\d+)?) LUFS", loudness_probe.stderr)
    if loudness_probe.returncode or not loudness:
        raise RuntimeError("Unable to measure mastered audio loudness")
    return duration, float(loudness[-1])


def audition_providers(providers: list[str], env: dict[str, str] | None = None) -> None:
    destination = OUT_DIR / "vo_audition_api"
    destination.mkdir(parents=True, exist_ok=True)
    statuses: list[tuple[str, str, str, str]] = []
    with tempfile.TemporaryDirectory(prefix="vo-audition-", dir=OUT_DIR) as temporary_dir:
        temporary = Path(temporary_dir)
        for provider in providers:
            result, attempts = select_provider_audio(
                [provider],
                AUDITION_TEXT,
                env=env,
                request_audio=lambda config, script: provider_request(config, script, max_attempts=1),
            )
            if result is None:
                reason = attempts[-1][1] if attempts else "failed: no result"
                statuses.append((provider, reason, "-", "-"))
                continue
            target = destination / f"{provider}.wav"
            build_provider_voiceover(result.audio, temporary, duration=10.0)
            produced = OUT_DIR / "ep001_vo.wav"
            shutil.copyfile(produced, target)
            duration, lufs = measure_audio(target)
            status = "cached" if result.cached else "success"
            statuses.append((provider, status, target.relative_to(ROOT).as_posix(), f"{duration:.2f}s / {lufs:.1f} LUFS"))
    print("Provider | Status | File | Duration / loudness")
    for provider, status, filename, metrics in statuses:
        print(f"{provider} | {status} | {filename} | {metrics}")
    if not any(status in {"success", "cached"} for _, status, _, _ in statuses):
        raise RuntimeError("No provider produced an audition clip")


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


def audio_diagnostics(master: Path) -> tuple[float, int]:
    try:
        with wave.open(str(master), "rb") as stream:
            sample_rate = stream.getframerate()
            channels = stream.getnchannels()
            sample_width = stream.getsampwidth()
            frame_count = stream.getnframes()
            duration = frame_count / sample_rate if sample_rate else 0.0
            frames = stream.readframes(frame_count)
    except (EOFError, OSError, wave.Error) as error:
        raise RuntimeError(f"Master VO is not a readable WAV file: {error}") from error
    peak, rms = pcm_levels(frames, sample_width)
    peak_dbfs = 20 * math.log10(peak) if peak > 0 else float("-inf")
    rms_dbfs = 20 * math.log10(rms) if rms > 0 else float("-inf")
    size = master.stat().st_size
    print(
        "Whisper input: "
        f"size_bytes={size} duration_s={duration:.3f} sample_rate={sample_rate} "
        f"channels={channels} peak_dbfs={peak_dbfs:.1f} rms_dbfs={rms_dbfs:.1f}"
    )
    if frame_count == 0 or duration <= 0 or peak_dbfs <= -70 or rms_dbfs <= -70:
        raise RuntimeError("Master VO is silent or near-silent; refusing to transcribe")
    return duration, sample_rate


def transcribe_words(master: Path):
    try:
        from faster_whisper import WhisperModel
        import numpy as np
    except ImportError as error:
        raise RuntimeError("Install scripts/requirements.txt to transcribe word timestamps locally") from error
    duration, _ = audio_diagnostics(master)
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

    def run_transcription(vad_filter: bool):
        segments, info = model.transcribe(
            np.asarray(audio),
            word_timestamps=True,
            vad_filter=vad_filter,
            condition_on_previous_text=False,
            beam_size=5,
            language="en",
        )
        collected = list(segments)
        words = [
            (item.start, item.end, item.word.strip())
            for segment in collected
            for item in (segment.words or [])
            if item.word and item.word.strip()
        ]
        return collected, info, words

    collected, info, recognized = run_transcription(vad_filter=True)
    print(
        f"Whisper transcription: vad_filter=True segments={len(collected)} "
        f"words={len(recognized)} duration_s={duration:.3f} "
        f"language={getattr(info, 'language', 'unknown')}"
    )
    if not recognized:
        print("Whisper returned no words with VAD; retrying once with vad_filter=False")
        collected, info, recognized = run_transcription(vad_filter=False)
        print(
            f"Whisper transcription: vad_filter=False segments={len(collected)} "
            f"words={len(recognized)} duration_s={duration:.3f} "
            f"language={getattr(info, 'language', 'unknown')}"
        )
    if not recognized:
        raw_text = " ".join(str(getattr(segment, "text", "")).strip() for segment in collected).strip()
        no_speech = [
            getattr(segment, "no_speech_prob", None)
            for segment in collected
            if getattr(segment, "no_speech_prob", None) is not None
        ]
        details = {
            "segments": len(collected),
            "duration_s": round(duration, 3),
            "language": getattr(info, "language", "unknown"),
            "no_speech_prob": no_speech[:8],
            "text": redact_secrets(raw_text)[:250],
        }
        print("Whisper empty-word diagnostics: " + json.dumps(details, ensure_ascii=True))
        raise RuntimeError("Whisper returned no usable word timestamps after VAD and non-VAD transcription")
    return recognized


def word_events(
    master: Path,
    fps: int,
    shots: list[dict],
    *,
    voice_already_timed: bool = False,
) -> tuple[list[dict], list[ShotAudioSegment]]:
    recognized = transcribe_words(master)
    expected = [
        (shot, match.group())
        for shot in shots
        for match in re.finditer(r"[A-Za-z0-9]+(?:[’'-][A-Za-z0-9]+)*", shot["vo"])
    ]
    if not expected:
        raise RuntimeError("Episode contains no words to align")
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
    audio_segments = []
    cursor = 0
    for shot in shots:
        shot_expected = []
        while cursor < len(expected) and expected[cursor][0] is shot:
            shot_expected.append((cursor, expected[cursor][1]))
            cursor += 1
        shot_start, shot_end = shot["from"], shot["to"]
        shot_frame_count = shot_end - shot_start
        shot_duration = shot_frame_count / fps
        shot_timings = []
        for index, _ in shot_expected:
            timing = aligned[index]
            if timing is None:
                shot_timings.append((max(0.0, centers[index] - 0.07), centers[index] + 0.07))
            else:
                shot_timings.append(timing)
        source_start = min(start for start, _ in shot_timings)
        source_end = max(end for _, end in shot_timings)
        if source_end <= source_start:
            raise RuntimeError(f"Whisper produced invalid audio alignment for shot {shot['id']}")
        tempo = 1.0
        if not voice_already_timed:
            tempo = max(1.0, (source_end - source_start) / shot_duration)
            audio_segments.append(
                ShotAudioSegment(
                    source_start,
                    source_end,
                    shot_start / fps,
                    shot_duration,
                    tempo,
                )
            )
        previous_end = shot_start if voice_already_timed else 0
        for word_index, (index, text) in enumerate(shot_expected):
            remaining = len(shot_expected) - word_index - 1
            start_seconds, end_seconds = shot_timings[word_index]
            if voice_already_timed:
                candidate_start = round(max(0.0, start_seconds) * fps)
                candidate_end = math.ceil(max(start_seconds, end_seconds) * fps)
                start = max(
                    previous_end,
                    min(candidate_start, shot_end - (remaining + 1) * 5),
                )
                end = max(start + 5, min(candidate_end, shot_end - remaining * 5))
                end = min(end, shot_end)
            else:
                candidate_start = round(max(0.0, start_seconds - source_start) / tempo * fps)
                candidate_end = math.ceil(
                    max(0.0, end_seconds - source_start) / tempo * fps
                )
                local_start = max(
                    previous_end,
                    min(candidate_start, shot_frame_count - (remaining + 1) * 5),
                )
                local_end = max(
                    local_start + 5,
                    min(candidate_end, shot_frame_count - remaining * 5),
                )
                start = shot_start + local_start
                end = shot_start + min(local_end, shot_frame_count)
            word = text.upper()
            output.append(
                {
                    "start": start,
                    "end": end,
                    "text": word,
                    "accent": word.strip(".,!?;:'\"") in {"BELL", "WARDEN", "SEAL", "SILENCE", "STRIKE"},
                }
            )
            previous_end = end if voice_already_timed else local_end
    return output, audio_segments


def _atempo_filters(tempo: float) -> list[str]:
    filters = []
    while tempo > 2:
        filters.append("atempo=2")
        tempo /= 2
    if tempo > 1.000001:
        filters.append(f"atempo={tempo:.8f}")
    return filters


def build_timed_voiceover(source: Path, segments: list[ShotAudioSegment]) -> Path:
    if not segments:
        raise RuntimeError("Whisper produced no shot-level audio segments")
    total_duration = segments[-1].output_start + segments[-1].output_duration
    filters = [f"[0:a]asplit={len(segments)}" + "".join(f"[part{index}]" for index in range(len(segments)))]
    labels = []
    for index, segment in enumerate(segments):
        filters_for_segment = [
            f"atrim=start={segment.source_start:.6f}:end={segment.source_end:.6f}",
            "asetpts=PTS-STARTPTS",
            *_atempo_filters(segment.tempo),
            f"adelay={round(segment.output_start * 1000)}:all=1",
        ]
        label = f"voice{index}"
        filters.append(f"[part{index}]{','.join(filters_for_segment)}[{label}]")
        labels.append(f"[{label}]")
    filters.append(
        f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=longest,"
        f"apad,atrim=duration={total_duration:.6f}[voice]"
    )
    output = OUT_DIR / "ep001_vo.wav"
    output.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            ffmpeg(), "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
            "-filter_complex", ";".join(filters), "-map", "[voice]",
            "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-c:a", "pcm_s16le", str(output),
        ]
    )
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
        "[0:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
        f"apad,atrim=duration={duration:.6f},asetpts=PTS-STARTPTS[vo]",
        "[vo]asplit=2[vo_main][vo_side]",
        "[1:a]aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
        "volume=0.35[bgm0]",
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
            f"[{input_index}:a]aresample=48000,"
            "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
            f"volume={10 ** (gain_db / 20):.8f},adelay={delay_ms}:all=1,"
            f"apad,atrim=duration={duration:.6f}[{label}]"
        )
        labels.append(f"[{label}]")
    filters.append(
        f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=longest,"
        "alimiter=limit=0.96[mix]"
    )
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    output = OUT_DIR / "ep001_audio.wav"
    with tempfile.TemporaryDirectory(prefix="ep001-master-", dir=OUT_DIR) as temporary_dir:
        mixed_audio = Path(temporary_dir) / "mixed-audio.wav"
        run(
            [
                ffmpeg(), "-hide_banner", "-loglevel", "error", "-y",
                *inputs, "-filter_complex", ";".join(filters),
                "-map", "[mix]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le",
                str(mixed_audio),
            ]
        )
        analysis = subprocess.run(
            [
                ffmpeg(), "-hide_banner", "-i", str(mixed_audio),
                "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
                "-f", "null", "-",
            ],
            check=False,
            capture_output=True,
            text=True,
        )
        if analysis.returncode:
            raise RuntimeError(f"FFmpeg loudnorm analysis failed with exit code {analysis.returncode}")
        measurements = parse_loudnorm_measurements(analysis.stderr)
        loudnorm = (
            "loudnorm=I=-14:TP=-1.5:LRA=11:"
            f"measured_I={measurements['input_i']}:measured_TP={measurements['input_tp']}:"
            f"measured_LRA={measurements['input_lra']}:measured_thresh={measurements['input_thresh']}:"
            f"offset={measurements['target_offset']}:linear=true:print_format=summary"
        )
        run(
            [
                ffmpeg(), "-hide_banner", "-loglevel", "error", "-y",
                "-i", str(mixed_audio), "-af", loudnorm,
                "-ar", "48000", "-ac", "2", "-c:a", "pcm_s24le", str(output),
            ]
        )


def parse_loudnorm_measurements(log: str) -> dict[str, str]:
    matches = re.findall(r"\{\s*\"input_i\".*?\}", log, re.DOTALL)
    if not matches:
        raise RuntimeError("FFmpeg loudnorm analysis did not return measurement data")
    values = json.loads(matches[-1])
    required = ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")
    if any(values.get(key) in (None, "inf", "-inf", "nan") for key in required):
        raise RuntimeError(f"FFmpeg returned invalid loudness measurements: {values}")
    return values


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate EP001 VO with a fail-loud multi-provider TTS chain.")
    parser.add_argument("--voice", default="am_michael", help="Kokoro v1.0 voice id or blend_michael_onyx")
    parser.add_argument(
        "--audition",
        action="store_true",
        help="Generate short Kokoro clips (requires --allow-local-fallback)",
    )
    parser.add_argument("--allow-edge-fallback", action="store_true", help="Explicitly allow edge-tts if Kokoro fails")
    parser.add_argument(
        "--allow-local-fallback",
        action="store_true",
        help="Explicitly allow Kokoro ONNX if all configured cloud TTS providers fail",
    )
    parser.add_argument(
        "--tts-providers",
        help="Comma-separated provider order (default: TTS_PROVIDERS or gemini,fish,elevenlabs)",
    )
    parser.add_argument(
        "--audition-providers",
        action="store_true",
        help="Generate one short mastered Hook audition per selected API provider",
    )
    parser.add_argument("--download-model-only", action="store_true", help="Download and validate the model and v1.0 voices")
    parser.add_argument(
        "--episode-output",
        type=Path,
        help="Write the timestamped episode JSON here instead of modifying episodes/ep001.json",
    )
    args = parser.parse_args()
    if sum((args.audition, args.audition_providers, args.download_model_only)) > 1:
        parser.error("--audition, --audition-providers, and --download-model-only are mutually exclusive")

    if args.audition:
        if not args.allow_local_fallback:
            parser.error("--audition requires --allow-local-fallback")
        audition()
        return
    if args.download_model_only:
        load_kokoro()
        return
    try:
        providers = parse_provider_list(args.tts_providers or os.environ.get("TTS_PROVIDERS"))
    except ValueError as error:
        parser.error(str(error))
    if args.audition_providers:
        audition_providers(providers)
        return

    episode = json.loads(EPISODE_PATH.read_text(encoding="utf-8"))
    if episode.get("fps") != 30 or not episode.get("shots"):
        raise RuntimeError("Expected a V4 episode with 30 fps and a non-empty shot list")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    temporary = OUT_DIR / "ep001-audio-tmp"
    temporary.mkdir(exist_ok=True)
    try:
        script = normalized_script(episode)
        provider_audio, provider_statuses = select_provider_audio(
            providers,
            script,
            audio_validator=provider_audio_is_usable,
        )
        if provider_audio is None:
            print("TTS provider results: " + "; ".join(
                f"{name}={redact_secrets(status)}" for name, status in provider_statuses
            ), file=sys.stderr)
            if not args.allow_local_fallback:
                raise RuntimeError("All configured TTS providers failed; use --allow-local-fallback to permit Kokoro")
            voice = build_local_voiceover(episode, temporary, args.voice, args.allow_edge_fallback)
            episode["words"], _ = word_events(
                voice,
                episode["fps"],
                episode["shots"],
                voice_already_timed=True,
            )
            metadata = {
                "vo_provider": "kokoro-onnx",
                "vo_model": "kokoro-v1.0.int8",
                "vo_voice": args.voice,
                "vo_cached": False,
            }
        else:
            failed_attempts = [
                (name, status)
                for name, status in provider_statuses
                if name != provider_audio.provider and not status.startswith(("success", "cached"))
            ]
            if failed_attempts:
                print(
                    "TTS provider fallback: "
                    + "; ".join(f"{name}={redact_secrets(status)}" for name, status in failed_attempts),
                    file=sys.stderr,
                )
            source_voice = build_provider_voiceover(
                provider_audio.audio,
                temporary,
                output_path=temporary / "provider-full-script.wav",
            )
            episode["words"], segments = word_events(
                source_voice,
                episode["fps"],
                episode["shots"],
            )
            voice = build_timed_voiceover(source_voice, segments)
            metadata = {
                "vo_provider": provider_audio.provider,
                "vo_model": provider_audio.model,
                "vo_voice": provider_audio.voice,
                "vo_cached": provider_audio.cached,
            }
        print(
            "VO selection: "
            f"provider={metadata['vo_provider']} model={metadata['vo_model']} "
            f"voice={metadata['vo_voice']} cached={metadata['vo_cached']}"
        )
        mix_audio(episode, voice)
        episode["audio"] = AUDIO_PATH.as_posix()
        episode.update(metadata)
        episode_output = args.episode_output or EPISODE_PATH
        if not episode_output.is_absolute():
            episode_output = ROOT / episode_output
        episode_output.parent.mkdir(parents=True, exist_ok=True)
        episode_output.write_text(json.dumps(episode, indent=2) + "\n", encoding="utf-8")
    finally:
        for child in temporary.iterdir():
            child.unlink()
        temporary.rmdir()
    print(f"Saved {AUDIO_PATH}, {len(episode['words'])} word events, and the episode audio link")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"V4.1 audio generation failed: {redact_secrets(error)}", file=sys.stderr)
        sys.exit(1)
