"""Download public Przepisnik JSON backups exclusively from GitHub."""

import asyncio
import re
from urllib.parse import quote, unquote, urlsplit

from .const import GITHUB_DOWNLOAD_TIMEOUT, MAX_UPLOAD_BYTES, VERSION

_REPO_PART = re.compile(r"[A-Za-z0-9_.-]+")
_RAW_HOST = "raw.githubusercontent.com"


def normalize_github_url(value: str) -> str:
    """Convert an HTTPS GitHub file link into a safe, public RAW URL."""
    value = value.strip()
    if not value or len(value) > 2048 or any(ord(c) < 32 or ord(c) == 127 for c in value):
        raise ValueError("Podaj poprawny adres pliku JSON z GitHuba.")
    try:
        url = urlsplit(value)
        path = unquote(url.path, errors="strict")
    except (ValueError, UnicodeError):
        raise ValueError("Nieprawidłowy adres GitHuba.") from None
    host = url.netloc.lower()
    if url.scheme.lower() != "https" or host not in ("github.com", _RAW_HOST):
        raise ValueError("Dozwolone są wyłącznie adresy HTTPS github.com i raw.githubusercontent.com.")
    if not path.startswith("/") or "\\" in path or any(ord(c) < 32 or ord(c) == 127 for c in path):
        raise ValueError("Nieprawidłowa ścieżka pliku.")
    parts = path[1:].split("/")
    if any(part in ("", ".", "..") for part in parts):
        raise ValueError("Nieprawidłowa ścieżka pliku.")
    if host == "github.com":
        if len(parts) < 5 or parts[2] not in ("blob", "raw"):
            raise ValueError("Otwórz konkretny plik JSON w repozytorium i skopiuj jego adres lub adres Raw.")
        parts.pop(2)
    if (
        len(parts) < 4
        or not all(_REPO_PART.fullmatch(part) for part in parts[:2])
        or not parts[-1].lower().endswith(".json")
    ):
        raise ValueError("Adres musi wskazywać plik z rozszerzeniem .json w repozytorium GitHub.")
    # Never forward query parameters (which could contain credentials) or fragments.
    return f"https://{_RAW_HOST}/" + "/".join(quote(part, safe="") for part in parts)


async def download_github_backup(session, url: str) -> str:
    """Read a bounded UTF-8 response. Redirects are deliberately forbidden."""
    url = normalize_github_url(url)
    async with asyncio.timeout(GITHUB_DOWNLOAD_TIMEOUT):
        async with session.get(
            url,
            allow_redirects=False,
            headers={
                "Accept": "application/json, text/plain;q=0.9, */*;q=0.1",
                "User-Agent": f"Przepisnik-HA/{VERSION}",
            },
        ) as response:
            if response.status == 404:
                raise ValueError("Nie znaleziono pliku. Sprawdź adres, gałąź i publiczną dostępność repozytorium.")
            if response.status != 200:
                raise ValueError(f"GitHub nie udostępnił pliku (HTTP {response.status}).")
            if response.content_length is not None and response.content_length > MAX_UPLOAD_BYTES:
                raise ValueError("Plik przekracza limit 40 MB.")
            content = bytearray()
            async for chunk in response.content.iter_chunked(64 * 1024):
                if len(content) + len(chunk) > MAX_UPLOAD_BYTES:
                    raise ValueError("Plik przekracza limit 40 MB.")
                content.extend(chunk)
    try:
        return content.decode("utf-8-sig")
    except UnicodeError:
        raise ValueError("Plik JSON musi mieć kodowanie UTF-8.") from None
