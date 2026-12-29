"""Tests for safe GitHub links and bounded streaming downloads."""

import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1] / "custom_components" / "przepisnik"
package = types.ModuleType("przepisnik_github_test")
package.__path__ = [str(ROOT)]
sys.modules[package.__name__] = package
spec = importlib.util.spec_from_file_location("przepisnik_github_test.github_import", ROOT / "github_import.py")
module = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = module
spec.loader.exec_module(module)
normalize = module.normalize_github_url
download = module.download_github_backup
RAW = "https://raw.githubusercontent.com/esem22/przepisy/main/przepisy.json"


class TestGithubURL(unittest.TestCase):
    def test_links(self):
        for value in [
            RAW,
            "https://github.com/esem22/przepisy/blob/main/przepisy.json",
            "https://github.com/esem22/przepisy/raw/main/przepisy.json",
            "https://github.com/esem22/przepisy/blob/main/przepisy.json?raw=true#L1",
        ]:
            with self.subTest(value=value):
                self.assertEqual(normalize(value), RAW)

    def test_encoded_path(self):
        result = normalize("https://github.com/esem22/przepisy/blob/main/kopie/Bo%C5%BCe%20Narodzenie.json")
        self.assertEqual(result, "https://raw.githubusercontent.com/esem22/przepisy/main/kopie/Bo%C5%BCe%20Narodzenie.json")
        self.assertEqual(normalize(result), result)

    def test_blocked_links(self):
        values = [
            "http://github.com/a/b/blob/main/file.json",
            "https://github.com.evil.example/a/b/blob/main/file.json",
            "https://github.com@127.0.0.1/a/b/blob/main/file.json",
            "https://raw.githubusercontent.com:443/a/b/main/file.json",
            "https://raw.githubusercontent.com/a/b/main/%2e%2e/file.json",
            "https://raw.githubusercontent.com/a/b/main/%5cfile.json",
            "https://github.com/a/b",
            "https://github.com/a/b/blob/main/file.zip",
            "https://github.com/a/b/blob/main/fi\nle.json",
        ]
        for value in values:
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize(value)

    def test_query_not_forwarded(self):
        self.assertEqual(normalize(RAW + "?secret=not-forwarded"), RAW)


class MockContent:
    def __init__(self, chunks):
        self.chunks = chunks

    async def iter_chunked(self, size):
        for chunk in self.chunks:
            yield chunk


class MockResponse:
    def __init__(self, chunks, status=200, content_length=None):
        self.status = status
        self.content_length = content_length
        self.content = MockContent(chunks)

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return None


class MockSession:
    def __init__(self, response):
        self.response = response
        self.calls = []

    def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        return self.response


class TestDownload(unittest.IsolatedAsyncioTestCase):
    async def test_success_and_redirect_disabled(self):
        backup = '{"version":1,"recipes":[]}'
        session = MockSession(MockResponse([backup[:12].encode(), backup[12:].encode()]))
        value = await download(session, "https://github.com/esem22/przepisy/blob/main/przepisy.json")
        self.assertEqual(value, backup)
        self.assertEqual(session.calls[0][0], RAW)
        self.assertFalse(session.calls[0][1]["allow_redirects"])

    async def test_bom(self):
        session = MockSession(MockResponse([b"\xef\xbb\xbf{}"]))
        self.assertEqual(await download(session, RAW), "{}")

    async def test_status_errors(self):
        for status in (301, 302, 403, 404, 500):
            with self.subTest(status=status), self.assertRaises(ValueError):
                await download(MockSession(MockResponse([], status=status)), RAW)

    async def test_limit_with_header_and_without(self):
        with patch.object(module, "MAX_UPLOAD_BYTES", 4):
            for response in (
                MockResponse([b"12345"], content_length=5),
                MockResponse([b"12", b"345"]),
            ):
                with self.assertRaises(ValueError):
                    await download(MockSession(response), RAW)

    async def test_utf8_error(self):
        with self.assertRaises(ValueError):
            await download(MockSession(MockResponse([b"\xff"])), RAW)


if __name__ == "__main__":
    unittest.main()
