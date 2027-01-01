import socket

import pytest

from fear.ingest.http_safe import FetchError, SafeFetcher, assert_public_https_url


class DummyResponse:
    def __init__(self, status=200, body=b"ok", headers=None, url="https://data.gdeltproject.org/x"):
        self.status_code = status
        self._body = body
        self.headers = headers or {"Content-Type": "text/plain"}
        self.url = url

    def iter_content(self, chunk_size=65536):
        yield self._body

    def close(self):
        return None


class DummySession:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        return self.responses.pop(0)


def test_rejects_http_and_unknown_hosts():
    with pytest.raises(FetchError):
        assert_public_https_url("http://data.gdeltproject.org/gdeltv2/lastupdate.txt")
    with pytest.raises(FetchError):
        assert_public_https_url("https://evil.example/secret")
    with pytest.raises(FetchError):
        assert_public_https_url("https://127.0.0.1/latest")


def test_blocks_metadata_and_loopback_literals():
    from fear.ingest.http_safe import _is_blocked_ip

    assert _is_blocked_ip("127.0.0.1")
    assert _is_blocked_ip("10.1.2.3")
    assert _is_blocked_ip("192.168.0.9")
    assert _is_blocked_ip("169.254.169.254")
    assert _is_blocked_ip("::1")
    assert not _is_blocked_ip("8.8.8.8")


def test_blocks_private_resolved_ips(monkeypatch):
    def fake_getaddrinfo(host, port, *args, **kwargs):
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.8", port))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)
    with pytest.raises(FetchError):
        assert_public_https_url("https://data.gdeltproject.org/gdeltv2/lastupdate.txt")


def test_no_cross_host_redirect(monkeypatch):
    monkeypatch.setattr(
        "fear.ingest.http_safe._resolve_public",
        lambda host: ["8.8.8.8"],
    )
    session = DummySession(
        [
            DummyResponse(
                status=302,
                headers={"Location": "https://evil.example/steal"},
            )
        ]
    )
    fetcher = SafeFetcher(session=session, sleeper=lambda _s: None)
    with pytest.raises(FetchError):
        fetcher.get("https://data.gdeltproject.org/gdeltv2/lastupdate.txt")


def test_enforces_max_response_size(monkeypatch):
    monkeypatch.setattr(
        "fear.ingest.http_safe._resolve_public",
        lambda host: ["8.8.8.8"],
    )
    session = DummySession([DummyResponse(body=b"x" * 50)])
    fetcher = SafeFetcher(session=session, max_bytes=16, sleeper=lambda _s: None)
    with pytest.raises(FetchError):
        fetcher.get("https://data.gdeltproject.org/file")


def test_retries_with_backoff_then_succeeds(monkeypatch):
    monkeypatch.setattr(
        "fear.ingest.http_safe._resolve_public",
        lambda host: ["8.8.8.8"],
    )
    sleeps = []
    session = DummySession(
        [
            DummyResponse(status=503, body=b"no"),
            DummyResponse(status=200, body=b"ok"),
        ]
    )
    fetcher = SafeFetcher(session=session, sleeper=sleeps.append, retries=3)
    body = fetcher.get("https://data.gdeltproject.org/gdeltv2/lastupdate.txt")
    assert body == b"ok"
    assert sleeps
    assert session.calls[0][1]["timeout"]
    assert "DataNeuronal-FearIndex" in session.calls[0][1]["headers"]["User-Agent"]
    assert session.calls[0][1]["allow_redirects"] is False
