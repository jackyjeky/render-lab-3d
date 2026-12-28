import base64
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from io import StringIO
from pathlib import Path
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
