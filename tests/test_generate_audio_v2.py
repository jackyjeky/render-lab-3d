import base64
import io
import json
import struct
import sys
import tempfile
import unittest
import wave
from contextlib import redirect_stdout
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import generate_audio_v4 as tts_engine

SCRIPT_PATH = Path(__file__).resolve().parents[1] / "scripts" / "generate-audio.py"
SPEC = spec_from_file_location("scripts.generate_audio_v2", SCRIPT_PATH)
audio_v2 = module_from_spec(SPEC)
sys.modules[SPEC.name] = audio_v2
SPEC.loader.exec_module(audio_v2)


class MockResponse:
    def __init__(self, data: bytes, content_type: str):
        self.data = data
        self.headers = {"Content-Type": content_type}

    def read(self, size: int = -1) -> bytes:
        return self.data[:size]

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return False


def pcm_wav(sample: int, frames: int = 2400, sample_rate: int = 24000, channels: int = 1) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as stream:
        stream.setnchannels(channels)
        stream.setsampwidth(2)
        stream.setframerate(sample_rate)
        stream.writeframes(struct.pack("<h", sample) * frames * channels)
    return buffer.getvalue()


def write_episode(path: Path, shot_texts: list[str]) -> None:
    path.write_text(
        json.dumps(
            {
                "episode_version": 2,
                "episode_id": "test_episode",
                "format": {"fps": 30},
                "shots": [
                    {
                        "id": index,
                        "duration_frames": 30,
                        "vo": text,
                        "pause_after_ms": 120,
                    }
                    for index, text in enumerate(shot_texts, start=1)
                ],
            }
        ),
        encoding="utf-8",
    )


class GenerateAudioV2Tests(unittest.TestCase):
    def test_silent_provider_audio_is_not_written_to_tts_cache(self):
        config, error = tts_engine.provider_config("gemini", {"GEMINI_API_KEY": "test-key"})
        self.assertIsNone(error)
        with tempfile.TemporaryDirectory() as temporary:
            cache_dir = Path(temporary)
            silent_audio = pcm_wav(0)
            result, statuses = tts_engine.select_provider_audio(
                ["gemini"],
                "silent output",
                env={"GEMINI_API_KEY": "test-key"},
                cache_dir=cache_dir,
                request_audio=lambda _config, _script: silent_audio,
                audio_validator=audio_v2.valid_provider_audio,
            )
            self.assertIsNone(result)
            self.assertIn("silent", statuses[0][1])
            self.assertEqual(list(cache_dir.iterdir()), [])
            self.assertFalse((cache_dir / f"{tts_engine.cache_key(config, 'silent output')}.bin").exists())

    def test_fish_audio_is_converted_to_pcm_24khz_mono(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "fish-stereo-44100.wav"
            target = root / "fish-normalized.wav"
            audio_v2.normalize_wav(pcm_wav(1000, frames=4410, sample_rate=44100, channels=2), source, target)
            with wave.open(str(target), "rb") as stream:
                self.assertEqual(
                    (stream.getframerate(), stream.getnchannels(), stream.getsampwidth(), stream.getcomptype()),
                    (24000, 1, 2, "NONE"),
                )
                self.assertAlmostEqual(stream.getnframes() / stream.getframerate(), 0.1, places=2)

    def test_silent_master_fails_loudly_before_whisper(self):
        with tempfile.TemporaryDirectory() as temporary:
            master = Path(temporary) / "master_vo.wav"
            master.write_bytes(pcm_wav(0, frames=24000))
            log = io.StringIO()
            fake_whisper = ModuleType("faster_whisper")
            fake_whisper.WhisperModel = lambda *_args, **_kwargs: self.fail("Whisper should not run on silence")
            with patch.dict(sys.modules, {"faster_whisper": fake_whisper}), redirect_stdout(log):
                with self.assertRaisesRegex(RuntimeError, "silent or near-silent"):
                    audio_v2.transcribe_words(master)
            diagnostics = log.getvalue()
            self.assertIn("size_bytes=", diagnostics)
            self.assertIn("duration_s=1.000", diagnostics)
            self.assertIn("sample_rate=24000", diagnostics)
            self.assertIn("channels=1", diagnostics)
            self.assertIn("rms_dbfs=-inf", diagnostics)

    def test_whisper_retries_without_vad_when_vad_returns_no_words(self):
        with tempfile.TemporaryDirectory() as temporary:
            master = Path(temporary) / "master_vo.wav"
            master.write_bytes(pcm_wav(1000, frames=24000))
            word = SimpleNamespace(word=" hello", start=0.1, end=0.3)
            segment = SimpleNamespace(words=[word], no_speech_prob=0.01, text=" hello")
            info = SimpleNamespace(language="en")

            class Model:
                def __init__(self):
                    self.calls = []

                def transcribe(self, path, **kwargs):
                    self.calls.append((path, kwargs))
                    return (iter([]) if kwargs["vad_filter"] else iter([segment])), info

            model = Model()
            fake_whisper = ModuleType("faster_whisper")
            fake_whisper.WhisperModel = lambda *_args, **_kwargs: model
            log = io.StringIO()
            with patch.dict(sys.modules, {"faster_whisper": fake_whisper}), redirect_stdout(log):
                words = audio_v2.transcribe_words(master)

            self.assertEqual(words, [{"word": "hello", "start": 0.1, "end": 0.3}])
            self.assertEqual([call[1]["vad_filter"] for call in model.calls], [True, False])
            self.assertTrue(all(call[1]["word_timestamps"] for call in model.calls))
            self.assertTrue(all(call[1]["language"] == "en" for call in model.calls))
            self.assertIn("retrying once with vad_filter=False", log.getvalue())

    def test_no_words_after_retry_prints_safe_whisper_details(self):
        with tempfile.TemporaryDirectory() as temporary:
            master = Path(temporary) / "master_vo.wav"
            master.write_bytes(pcm_wav(1000, frames=24000))
            segment = SimpleNamespace(words=None, no_speech_prob=0.37, text="raw recognized text")
            info = SimpleNamespace(language="en")

            class Model:
                def transcribe(self, _path, **_kwargs):
                    return iter([segment]), info

            fake_whisper = ModuleType("faster_whisper")
            fake_whisper.WhisperModel = lambda *_args, **_kwargs: Model()
            log = io.StringIO()
            with patch.dict(sys.modules, {"faster_whisper": fake_whisper}), redirect_stdout(log):
                with self.assertRaisesRegex(RuntimeError, "after VAD and non-VAD"):
                    audio_v2.transcribe_words(master)
            diagnostics = log.getvalue()
            self.assertIn("segments=1", diagnostics)
            self.assertIn("language=en", diagnostics)
            self.assertIn('"no_speech_prob": 0.37', diagnostics)
            self.assertIn("raw recognized text", diagnostics)

    def test_episode_falls_back_atomically_on_429_and_402(self):
        for status_code in (429, 402):
            with self.subTest(status_code=status_code), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                episode_file = root / "episode.json"
                output_dir = root / "build"
                cache_dir = root / "cache"
                write_episode(episode_file, ["first shot", "second shot"])
                request_providers = []
                gemini_audio = pcm_wav(1111)
                fish_audio = pcm_wav(-2222)
                environment = {
                    "GEMINI_API_KEY": "gemini-test-secret",
                    "FISH_AUDIO_API_KEY": "fish-test-secret",
                    "FISH_AUDIO_VOICE_ID": "fish-test-voice",
                }

                def open_request(request, timeout):
                    if "generativelanguage.googleapis.com" in request.full_url:
                        request_providers.append("gemini")
                        payload = json.loads(request.data)
                        text = payload["input"][0]["content"][0]["text"]
                        if text == "second shot":
                            raise HTTPError(
                                request.full_url,
                                status_code,
                                "provider quota failure",
                                {},
                                io.BytesIO(b""),
                            )
                        response_audio = base64.b64encode(gemini_audio).decode("ascii")
                        return MockResponse(
                            json.dumps({"output_audio": {"data": response_audio}}).encode(),
                            "application/json",
                        )
                    request_providers.append("fish")
                    return MockResponse(fish_audio, "audio/wav")

                fallback_log = io.StringIO()
                with patch.dict("os.environ", environment, clear=True), patch.object(
                    tts_engine, "TTS_CACHE_DIR", cache_dir
                ), patch("scripts.generate_audio_v4.urllib.request.urlopen", side_effect=open_request) as opener, patch(
                    "scripts.generate_audio_v4.time.sleep"
                ) as mocked_sleep, patch.object(
                    audio_v2, "transcribe_words", return_value=[
                        {"word": "first", "start": 0.0, "end": 0.2},
                        {"word": "second", "start": 1.0, "end": 1.2},
                    ]
                ), patch("sys.stderr", fallback_log):
                    metadata = audio_v2.generate_audio(
                        episode_file,
                        output_dir,
                        providers=["gemini", "fish"],
                    )

                self.assertEqual(metadata["vo_provider"], "fish")
                self.assertIn("TTS provider fallback: gemini=shot 2:", fallback_log.getvalue())
                self.assertEqual(request_providers, ["gemini", "gemini", "fish", "fish"])
                self.assertEqual(opener.call_count, 4)
                mocked_sleep.assert_not_called()
                master = output_dir / "master_vo.wav"
                self.assertTrue(master.is_file())
                with wave.open(str(master), "rb") as stream:
                    self.assertEqual(
                        (stream.getframerate(), stream.getnchannels(), stream.getsampwidth()),
                        (24000, 1, 2),
                    )
                    self.assertEqual(stream.getnframes(), 48000)
                    values = struct.unpack("<" + "h" * stream.getnframes(), stream.readframes(stream.getnframes()))
                self.assertEqual(values[:2400], (-2222,) * 2400)
                self.assertEqual(values[24000:26400], (-2222,) * 2400)
                self.assertNotIn(1111, values)
                words = json.loads((output_dir / "words.json").read_text(encoding="utf-8"))
                self.assertEqual(
                    words,
                    [
                        {"word": "first", "start": 0.0, "end": 0.2},
                        {"word": "second", "start": 1.0, "end": 1.2},
                    ],
                )

    def test_sha256_cache_hit_generates_v2_outputs_without_http(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            episode_file = root / "episode.json"
            output_dir = root / "build"
            cache_dir = root / "cache"
            text = "cached narration"
            write_episode(episode_file, [text])
            environment = {"GEMINI_API_KEY": "gemini-cache-test"}
            config, error = tts_engine.provider_config("gemini", environment)
            self.assertIsNone(error)
            cached_audio = pcm_wav(1234)
            cache_dir.mkdir()
            (cache_dir / f"{tts_engine.cache_key(config, text)}.bin").write_bytes(cached_audio)

            with patch.dict("os.environ", environment, clear=True), patch.object(
                tts_engine, "TTS_CACHE_DIR", cache_dir
            ), patch("scripts.generate_audio_v4.urllib.request.urlopen") as opener, patch.object(
                audio_v2, "transcribe_words", return_value=[{"word": "cached", "start": 0.0, "end": 0.2}]
            ):
                metadata = audio_v2.generate_audio(episode_file, output_dir, providers=["gemini"])

            opener.assert_not_called()
            self.assertTrue(metadata["vo_cached"])
            with wave.open(str(output_dir / "master_vo.wav"), "rb") as stream:
                self.assertEqual(stream.getframerate(), 24000)
                self.assertEqual(stream.getnchannels(), 1)
                self.assertEqual(stream.getsampwidth(), 2)
                self.assertEqual(stream.getnframes(), 24000)
            words = json.loads((output_dir / "words.json").read_text(encoding="utf-8"))
            self.assertEqual(set(words[0]), {"word", "start", "end"})

    def test_kokoro_requires_and_uses_explicit_local_fallback(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            episode_file = root / "episode.json"
            output_dir = root / "build"
            write_episode(episode_file, ["local narration"])
            with patch.dict("os.environ", {}, clear=True), patch.object(
                tts_engine, "load_kokoro", return_value=object()
            ) as load_kokoro, patch.object(
                tts_engine, "voice_for", return_value="am_michael"
            ), patch.object(
                tts_engine,
                "kokoro_clip",
                side_effect=lambda text, target, kokoro, voice, speed: target.write_bytes(pcm_wav(777)),
            ), patch.object(
                audio_v2, "transcribe_words", return_value=[{"word": "local", "start": 0.0, "end": 0.2}]
            ):
                metadata = audio_v2.generate_audio(
                    episode_file,
                    output_dir,
                    providers=["gemini"],
                    allow_local_fallback=True,
                )

            load_kokoro.assert_called_once_with()
            self.assertEqual(metadata["vo_provider"], "kokoro-onnx")
            self.assertTrue((output_dir / "master_vo.wav").is_file())
            self.assertTrue((output_dir / "words.json").is_file())

    def test_all_api_failures_exit_one_without_leaking_keys_or_using_kokoro(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            episode_file = root / "episode.json"
            output_dir = root / "build"
            write_episode(episode_file, ["failure case"])
            secret = "gemini-private-test-key"
            environment = {"GEMINI_API_KEY": secret}
            response_body = json.dumps(
                {"error": {"code": 402, "message": f"quota failed for {secret}"}}
            ).encode()

            def open_request(request, timeout):
                raise HTTPError(request.full_url, 402, "Payment Required", {}, io.BytesIO(response_body))

            stderr = io.StringIO()
            with patch.dict("os.environ", environment, clear=True), patch.object(
                tts_engine, "TTS_CACHE_DIR", root / "cache"
            ), patch("scripts.generate_audio_v4.urllib.request.urlopen", side_effect=open_request), patch.object(
                tts_engine, "load_kokoro"
            ) as load_kokoro, patch.object(
                sys, "argv", ["generate-audio.py", str(episode_file), "--output-dir", str(output_dir)]
            ), patch("sys.stderr", stderr):
                with self.assertRaises(SystemExit) as raised:
                    audio_v2.run_cli()

            self.assertEqual(raised.exception.code, 1)
            self.assertNotIn(secret, stderr.getvalue())
            self.assertIn("[REDACTED]", stderr.getvalue())
            self.assertIn("402", stderr.getvalue())
            load_kokoro.assert_not_called()


if __name__ == "__main__":
    unittest.main()
