import base64
import io
import json
import shutil
import struct
import sys
import tempfile
import unittest
import wave
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import generate_audio_v4 as audio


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


def pcm_wav(sample: int, frames: int = 24000, sample_rate: int = 24000, channels: int = 1) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as stream:
        stream.setnchannels(channels)
        stream.setsampwidth(2)
        stream.setframerate(sample_rate)
        stream.writeframes(struct.pack("<h", sample) * frames * channels)
    return buffer.getvalue()


class TTSFallbackTests(unittest.TestCase):
    def test_existing_workflow_modes_remain_available(self):
        with patch("sys.argv", ["generate_audio_v4.py", "--download-model-only"]), patch.object(
            audio, "load_kokoro"
        ) as load_model:
            audio.main()
        load_model.assert_called_once_with()

        with patch.dict("os.environ", {"TTS_PROVIDERS": "gemini,fish,elevenlabs"}, clear=True), patch(
            "sys.argv", ["generate_audio_v4.py", "--audition-providers"]
        ), patch.object(audio, "audition_providers") as audition:
            audio.main()
        audition.assert_called_once_with(["gemini", "fish", "elevenlabs"])

    def test_provider_chain_falls_through_rate_limit_and_missing_fish_key(self):
        secret = "test-gemini-secret"
        environment = {
            "GEMINI_API_KEY": secret,
            "FISH_AUDIO_VOICE_ID": "fish-voice",
            "ELEVENLABS_API_KEY": "test-eleven-secret",
            "ELEVENLABS_VOICE_ID": "eleven-voice",
        }
        successful_audio = b"RIFF\x04\x00\x00\x00WAVEtest"
        opener = patch(
            "scripts.generate_audio_v4.urllib.request.urlopen",
            side_effect=[
                HTTPError("https://generativelanguage.googleapis.com/v1beta/interactions", 429, "limited", {}, io.BytesIO()),
                MockResponse(successful_audio, "audio/wav"),
            ],
        )
        with tempfile.TemporaryDirectory() as cache_dir, opener as mocked_open, patch(
            "scripts.generate_audio_v4.time.sleep"
        ):
            result, statuses = audio.select_provider_audio(
                ["gemini", "fish", "elevenlabs"],
                "A normalized episode script.",
                env=environment,
                cache_dir=Path(cache_dir),
            )

        self.assertIsNotNone(result)
        self.assertEqual((result.provider, result.audio, result.cached), ("elevenlabs", successful_audio, False))
        self.assertEqual(
            statuses,
            [
                ("gemini", "failed: rate limited or quota unavailable"),
                ("fish", "skip: missing FISH_AUDIO_API_KEY"),
                ("elevenlabs", "success"),
            ],
        )
        self.assertEqual(mocked_open.call_count, 2)
        request = mocked_open.call_args_list[-1].args[0]
        self.assertNotIn("test-eleven-secret", request.full_url)
        self.assertNotIn(secret, request.full_url)

    def test_http_402_falls_through_without_retry_and_redacts_body(self):
        eleven_key = "eleven-secret-from-error"
        environment = {
            "GEMINI_API_KEY": "gemini-test-key",
            "ELEVENLABS_API_KEY": eleven_key,
            "ELEVENLABS_VOICE_ID": "eleven-voice",
        }
        error_body = json.dumps({
            "error": {
                "code": 402,
                "message": f"Payment required for account {eleven_key}",
                "status": "PAYMENT_REQUIRED",
            },
        }).encode("utf-8")
        http_error = HTTPError(
            "https://api.elevenlabs.io/v1/text-to-speech/eleven-voice",
            402,
            "Payment Required",
            {},
            io.BytesIO(error_body),
        )
        successful_audio = b"RIFF\x04\x00\x00\x00WAVEtest"
        gemini_response = MockResponse(
            json.dumps({
                "output_audio": {"data": base64.b64encode(successful_audio).decode("ascii")},
            }).encode(),
            "application/json",
        )
        with tempfile.TemporaryDirectory() as cache_dir, patch(
            "scripts.generate_audio_v4.urllib.request.urlopen",
            side_effect=[http_error, gemini_response],
        ) as mocked_open, patch("scripts.generate_audio_v4.time.sleep") as mocked_sleep:
            result, statuses = audio.select_provider_audio(
                ["elevenlabs", "gemini"],
                "A complete script.",
                env=environment,
                cache_dir=Path(cache_dir),
            )

        self.assertIsNotNone(result)
        self.assertEqual(result.provider, "gemini")
        self.assertEqual(mocked_open.call_count, 2)
        mocked_sleep.assert_not_called()
        self.assertIn("402", statuses[0][1])
        self.assertIn("PAYMENT_REQUIRED", statuses[0][1])
        self.assertIn("[REDACTED]", statuses[0][1])
        self.assertNotIn(eleven_key, statuses[0][1])
        self.assertLessEqual(len(statuses[0][1]), 300)

    def test_http_error_bodies_are_reported_safely_for_each_provider(self):
        test_cases = (
            ("gemini", 400, {"GEMINI_API_KEY": "gemini-private"}, "INVALID_ARGUMENT"),
            (
                "fish",
                400,
                {"FISH_AUDIO_API_KEY": "fish-private", "FISH_AUDIO_VOICE_ID": "fish-voice"},
                "invalid reference",
            ),
            (
                "elevenlabs",
                402,
                {"ELEVENLABS_API_KEY": "eleven-private", "ELEVENLABS_VOICE_ID": "eleven-voice"},
                "payment required",
            ),
        )
        for provider, status, environment, message in test_cases:
            with self.subTest(provider=provider):
                key = next(value for name, value in environment.items() if name.endswith("_API_KEY"))
                body = json.dumps({"error": {"code": status, "message": f"{message}: {key}"}}).encode()
                error = HTTPError("https://provider.invalid/tts", status, "error", {}, io.BytesIO(body))
                config, config_error = audio.provider_config(provider, environment)
                self.assertIsNone(config_error)
                with patch("scripts.generate_audio_v4.urllib.request.urlopen", side_effect=error):
                    with self.assertRaises(audio.ProviderFailure) as raised:
                        audio.provider_request(config, "Test script.")
                self.assertIn(str(status), raised.exception.reason)
                self.assertIn(message, raised.exception.reason)
                self.assertIn("[REDACTED]", raised.exception.reason)
                self.assertNotIn(key, raised.exception.reason)

    def test_gemini_request_matches_current_single_speaker_tts_api(self):
        config, error = audio.provider_config("gemini", {"GEMINI_API_KEY": "gemini-test-key"})
        self.assertIsNone(error)
        self.assertEqual(config.model, "gemini-3.8-flash-tts")
        url, headers, body, _ = audio._request_details(config, "The island is silent.")
        payload = json.loads(body)
        self.assertEqual(url, "https://generativelanguage.googleapis.com/v1beta/interactions")
        self.assertEqual(headers["x-goog-api-key"], "gemini-test-key")
        self.assertNotIn("gemini-test-key", url)
        self.assertEqual(payload["generation_config"]["speech_config"], [{"voice": "Kore"}])
        annotation = payload["input"][0]["content"][0]["annotations"][0]
        self.assertEqual(annotation["type"], "speech_metadata")
        self.assertEqual(annotation["style"], config.style)
        self.assertNotIn("speaker", annotation)

        wave_bytes = b"RIFF\x04\x00\x00\x00WAVEtest"
        response = MockResponse(
            json.dumps({"output_audio": {"data": base64.b64encode(wave_bytes).decode("ascii")}}).encode(),
            "application/json",
        )
        with patch("scripts.generate_audio_v4.urllib.request.urlopen", return_value=response):
            output = audio.provider_request(config, "The island is silent.")
        self.assertEqual(output, wave_bytes)
        self.assertTrue(audio.is_wave_audio(output))
        self.assertFalse(audio.is_wave_audio(b"RIFF\x04\x00\x00\x00RIFFWAVE"))

    def test_sha256_cache_hit_does_not_make_http_request(self):
        script = "Cache me with normalized whitespace."
        config, error = audio.provider_config(
            "gemini",
            {"GEMINI_API_KEY": "cache-test-key"},
        )
        self.assertIsNone(error)
        self.assertIsNotNone(config)
        with tempfile.TemporaryDirectory() as cache_dir:
            cache_path = Path(cache_dir) / f"{audio.cache_key(config, script)}.bin"
            cache_path.write_bytes(b"RIFF\x04\x00\x00\x00WAVEcached")
            with patch("scripts.generate_audio_v4.urllib.request.urlopen") as mocked_open:
                result, statuses = audio.select_provider_audio(
                    ["gemini"],
                    script,
                    env={"GEMINI_API_KEY": "cache-test-key"},
                    cache_dir=Path(cache_dir),
                )

        self.assertEqual(result.audio, b"RIFF\x04\x00\x00\x00WAVEcached")
        self.assertTrue(result.cached)
        self.assertEqual(statuses, [("gemini", "cached")])
        mocked_open.assert_not_called()

    def test_whisper_alignment_uses_episode_spelling_and_shot_timestamps(self):
        with tempfile.TemporaryDirectory() as temporary:
            master = Path(temporary) / "provider.wav"
            master.write_bytes(pcm_wav(1000))
            words = [
                SimpleNamespace(word=" the", start=0.1, end=0.2),
                SimpleNamespace(word=" baker", start=0.25, end=0.4),
                SimpleNamespace(word=" needs", start=0.45, end=0.6),
                SimpleNamespace(word=" dough", start=0.65, end=0.85),
            ]
            segment = SimpleNamespace(words=words, text=" the baker needs dough", no_speech_prob=0.01)
            info = SimpleNamespace(language="en")
            model = SimpleNamespace(
                transcribe=lambda _audio, **kwargs: (iter([segment]), info)
            )
            whisper = ModuleType("faster_whisper")
            whisper.WhisperModel = lambda *_args, **_kwargs: model
            numpy = ModuleType("numpy")
            numpy.frombuffer = lambda *_args, **_kwargs: SimpleNamespace(size=16000)
            numpy.asarray = lambda samples: samples
            shot = {"id": "s01", "from": 300, "to": 360, "vo": "The baker kneads dough."}
            with patch.dict(sys.modules, {"faster_whisper": whisper, "numpy": numpy}), patch(
                "scripts.generate_audio_v4.subprocess.check_output", return_value=b"\0\0\0\0"
            ), patch("scripts.generate_audio_v4.ffmpeg", return_value="ffmpeg"):
                events, audio_segments = audio.word_events(master, 30, [shot])

        self.assertEqual([event["text"] for event in events], ["THE", "BAKER", "KNEADS", "DOUGH"])
        self.assertTrue(all(300 <= event["start"] < event["end"] <= 360 for event in events))
        self.assertEqual(len(audio_segments), 1)
        self.assertEqual(audio_segments[0].output_start, 10.0)
        self.assertAlmostEqual(audio_segments[0].source_start, 0.1)
        self.assertAlmostEqual(audio_segments[0].source_end, 0.85)

    def test_whisper_retries_without_vad_and_reports_empty_audio_diagnostics(self):
        with tempfile.TemporaryDirectory() as temporary:
            master = Path(temporary) / "provider.wav"
            master.write_bytes(pcm_wav(1000))
            word = SimpleNamespace(word=" hello", start=0.1, end=0.3)
            segment = SimpleNamespace(words=[word], text=" hello", no_speech_prob=0.02)
            info = SimpleNamespace(language="en")

            class Model:
                def __init__(self):
                    self.vad_settings = []

                def transcribe(self, _audio, **kwargs):
                    self.vad_settings.append(kwargs["vad_filter"])
                    return (iter([]) if kwargs["vad_filter"] else iter([segment])), info

            model = Model()
            whisper = ModuleType("faster_whisper")
            whisper.WhisperModel = lambda *_args, **_kwargs: model
            numpy = ModuleType("numpy")
            numpy.frombuffer = lambda *_args, **_kwargs: SimpleNamespace(size=16000)
            numpy.asarray = lambda samples: samples
            with patch.dict(sys.modules, {"faster_whisper": whisper, "numpy": numpy}), patch(
                "scripts.generate_audio_v4.subprocess.check_output", return_value=b"\0\0\0\0"
            ), patch("scripts.generate_audio_v4.ffmpeg", return_value="ffmpeg"):
                recognized = audio.transcribe_words(master)
            self.assertEqual(model.vad_settings, [True, False])
            self.assertEqual(recognized, [(0.1, 0.3, "hello")])

            silent = Path(temporary) / "silent.wav"
            silent.write_bytes(pcm_wav(0))
            output = StringIO()
            with patch.dict(sys.modules, {"faster_whisper": whisper, "numpy": numpy}), redirect_stdout(output):
                with self.assertRaisesRegex(RuntimeError, "silent or near-silent"):
                    audio.audio_diagnostics(silent)
            self.assertIn("sample_rate=24000", output.getvalue())
            self.assertIn("rms_dbfs=-inf", output.getvalue())

    def test_full_episode_writes_timestamped_copy_instead_of_modifying_source(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = audio.ROOT / "episodes" / "ep001.json"
            original_bytes = source.read_bytes()
            output = root / "out" / "ep001_episode.json"
            selected = audio.ProviderAudio("gemini", "model", "voice", pcm_wav(1000), True)
            with patch.object(audio, "EPISODE_PATH", source), patch.object(
                audio, "OUT_DIR", root / "out"
            ), patch.object(
                audio, "select_provider_audio", return_value=(selected, [("gemini", "cached")])
            ), patch.object(
                audio, "build_provider_voiceover", return_value=root / "provider-full.wav"
            ), patch.object(
                audio, "word_events", return_value=([{
                    "start": 0, "end": 5, "text": "THE", "accent": False,
                }], [audio.ShotAudioSegment(0.1, 0.8, 0, 2, 1)])
            ), patch.object(
                audio, "build_timed_voiceover", return_value=root / "out" / "ep001_vo.wav"
            ), patch.object(audio, "mix_audio"), patch.object(
                sys,
                "argv",
                ["generate_audio_v4.py", "--episode-output", str(output)],
            ):
                audio.main()

            generated = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(source.read_bytes(), original_bytes)
            self.assertEqual(generated["id"], "ep001")
            self.assertEqual(generated["shots"][-1]["to"], 3000)
            self.assertEqual(generated["words"][0]["text"], "THE")
            self.assertEqual(generated["audio"], audio.AUDIO_PATH.as_posix())
            self.assertEqual(generated["vo_provider"], "gemini")

    @unittest.skipUnless(shutil.which("ffmpeg"), "FFmpeg is required for shot-aligned VO test")
    def test_provider_voiceover_is_repositioned_to_whisper_shot_times(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "full-script.wav"
            source.write_bytes(pcm_wav(1200, frames=48000))
            with patch.object(audio, "OUT_DIR", root / "out"):
                output = audio.build_timed_voiceover(
                    source,
                    [
                        audio.ShotAudioSegment(0.1, 0.4, 0.0, 1.0, 1.0),
                        audio.ShotAudioSegment(1.1, 1.4, 1.0, 1.0, 1.0),
                    ],
                )
            with wave.open(str(output), "rb") as stream:
                self.assertEqual(
                    (stream.getframerate(), stream.getnchannels(), stream.getsampwidth()),
                    (24000, 1, 2),
                )
                values = struct.unpack("<" + "h" * stream.getnframes(), stream.readframes(stream.getnframes()))
            self.assertEqual(len(values), 48000)
            self.assertGreater(max(map(abs, values[:6000])), 0)
            self.assertEqual(max(map(abs, values[12000:21600])), 0)
            self.assertGreater(max(map(abs, values[24000:31200])), 0)
            self.assertEqual(max(map(abs, values[38400:])), 0)

    @unittest.skipUnless(shutil.which("ffmpeg"), "FFmpeg is required for the V4 mixer test")
    def test_mixer_uses_dark_ambient_and_writes_stereo_48khz_two_pass_master(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            assets = root / "assets"
            output = root / "out"
            assets.mkdir()
            voice = root / "voice.wav"
            tone = pcm_wav(1200)
            voice.write_bytes(tone)
            for name in ("dark_ambient.wav", "whoosh.wav", "bronze_bell.wav"):
                (assets / name).write_bytes(tone)
            episode = {
                "fps": 30,
                "shots": [{
                    "from": 0,
                    "to": 30,
                    "action": "bell",
                    "actors": [{"action": "strike"}],
                }],
            }
            with patch.object(audio, "ASSET_DIR", assets), patch.object(audio, "OUT_DIR", output):
                audio.mix_audio(episode, voice)

            mastered = output / "ep001_audio.wav"
            with wave.open(str(mastered), "rb") as stream:
                self.assertEqual(
                    (stream.getframerate(), stream.getnchannels(), stream.getsampwidth()),
                    (48000, 2, 3),
                )
                self.assertAlmostEqual(stream.getnframes() / stream.getframerate(), 1.0, places=2)
                samples = stream.readframes(stream.getnframes())
            peak, rms = audio.pcm_levels(samples, 3)
            self.assertGreater(peak, 0)
            self.assertGreater(rms, 0)

    def test_redaction_removes_key_from_error_text(self):
        api_key = "private-test-api-key-123"
        error_log = StringIO()
        with redirect_stderr(error_log):
            print(
                audio.redact_secrets(
                    f"provider failed with {api_key} and Authorization: Bearer another-token",
                    {"GEMINI_API_KEY": api_key},
                ),
                file=sys.stderr,
            )
        redacted = error_log.getvalue()
        self.assertNotIn(api_key, redacted)
        self.assertNotIn("another-token", redacted)
        self.assertIn("[REDACTED]", redacted)

    def test_system_ffmpeg_and_ffprobe_are_selected_before_node(self):
        with patch.dict("os.environ", {}, clear=True), patch(
            "scripts.generate_audio_v4.shutil.which",
            side_effect=lambda name: f"/usr/bin/{name}",
        ), patch("scripts.generate_audio_v4.subprocess.run") as node_run:
            self.assertEqual(audio.ffmpeg(), "/usr/bin/ffmpeg")
            self.assertEqual(audio.ffprobe(), "/usr/bin/ffprobe")
        node_run.assert_not_called()

    def test_explicit_ffmpeg_and_ffprobe_paths_take_precedence(self):
        configured = {
            "FFMPEG_PATH": "/opt/tools/ffmpeg",
            "FFPROBE_PATH": "/opt/tools/ffprobe",
        }
        with patch.dict("os.environ", configured, clear=True), patch(
            "scripts.generate_audio_v4.shutil.which",
            side_effect=AssertionError("PATH lookup should not precede configured binaries"),
        ), patch("scripts.generate_audio_v4.subprocess.run") as node_run:
            self.assertEqual(audio.ffmpeg(), configured["FFMPEG_PATH"])
            self.assertEqual(audio.ffprobe(), configured["FFPROBE_PATH"])
        node_run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
