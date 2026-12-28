import io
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


if __name__ == "__main__":
    unittest.main()
