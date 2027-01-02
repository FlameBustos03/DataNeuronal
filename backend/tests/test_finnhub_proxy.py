import json
from pathlib import Path
from unittest.mock import MagicMock

import pytest
import requests

import finnhub_proxy

KEY = "synthetic-finnhub-key-for-tests"


@pytest.fixture
def client(monkeypatch):
    import app as backend_app

    monkeypatch.setenv("FINNHUB_API_KEY", KEY)
    finnhub_proxy._cache.clear()
    finnhub_proxy._calls.clear()
    yield backend_app.app.test_client()
    finnhub_proxy._cache.clear()
    finnhub_proxy._calls.clear()


@pytest.fixture
def upstream(monkeypatch):
    response = MagicMock()
    response.__enter__.return_value = response
    response.status_code = 200
    response.iter_content.side_effect = lambda **kw: iter([b'{"c": 123.4}'])
    mock = MagicMock(return_value=response)
    monkeypatch.setattr(finnhub_proxy.requests, "get", mock)
    return mock


@pytest.mark.parametrize("endpoint,params", [
    ("quote", {"symbol": "SPY"}),
    ("quote", {"symbol": "BRK.B"}),
    ("calendar/economic", {"from": "2027-01-01", "to": "2027-01-08"}),
    ("calendar/earnings", {"from": "2027-01-01", "to": "2027-01-08"}),
])
def test_allowed_requests_use_server_key(client, upstream, endpoint, params):
    resp = client.get("/api/finnhub/" + endpoint, query_string=params)
    assert resp.status_code == 200
    assert resp.get_json() == {"c": 123.4}
    assert KEY not in resp.get_data(as_text=True)
    args, kwargs = upstream.call_args
    assert args == ("https://finnhub.io/api/v1/" + endpoint,)
    assert kwargs["params"] == params
    assert kwargs["headers"]["X-Finnhub-Token"] == KEY
    assert kwargs["allow_redirects"] is False
    assert kwargs["timeout"]
    assert resp.headers["Cache-Control"] == "no-store"


def test_status_exposes_only_boolean(client, upstream, monkeypatch):
    resp = client.get("/api/finnhub/status")
    assert resp.get_json() == {"enabled": True}
    monkeypatch.delenv("FINNHUB_API_KEY")
    monkeypatch.setenv("REACT_APP_FINNHUB_KEY", "legacy-client-key")
    assert client.get("/api/finnhub/status").get_json() == {"enabled": False}
    assert client.get("/api/finnhub/quote?symbol=SPY").status_code == 503
    upstream.assert_not_called()


@pytest.mark.parametrize("endpoint", [
    "stock/profile2",
    "https://example.com",
    "http://169.254.169.254/latest/meta-data",
    "../quote",
    "quote/extra",
    "calendar",
])
def test_other_paths_are_rejected(client, upstream, endpoint):
    resp = client.get("/api/finnhub/" + endpoint)
    assert resp.status_code in (400, 404)
    upstream.assert_not_called()


@pytest.mark.parametrize("path", [
    "/api/finnhub/quote",
    "/api/finnhub/quote?symbol=",
    "/api/finnhub/quote?symbol=http://127.0.0.1",
    "/api/finnhub/quote?symbol=..",
    "/api/finnhub/quote?symbol=SPY%0A",
    "/api/finnhub/quote?symbol=SPY&symbol=QQQ",
    "/api/finnhub/quote?symbol=" + "A" * 100,
    "/api/finnhub/quote?symbol=SPY&url=http://127.0.0.1",
    "/api/finnhub/quote?symbol=SPY&token=client-token",
    "/api/finnhub/calendar/economic?from=2027-01-01",
    "/api/finnhub/calendar/economic?from=2027-02-30&to=2027-03-01",
    "/api/finnhub/calendar/economic?from=2027-01-08&to=2027-01-01",
    "/api/finnhub/calendar/earnings?from=2027-01-01&to=2027-03-01",
    "/api/finnhub/calendar/earnings?from=20270101&to=20270102",
    "/api/finnhub/status?url=http://127.0.0.1",
])
def test_invalid_parameters_are_rejected(client, upstream, path):
    assert client.get(path).status_code == 400
    upstream.assert_not_called()


@pytest.mark.parametrize("method", ["post", "put", "delete"])
def test_write_methods_are_rejected(client, upstream, method):
    assert getattr(client, method)("/api/finnhub/quote?symbol=SPY").status_code == 405
    upstream.assert_not_called()


@pytest.mark.parametrize("status", [301, 302, 401, 403, 500])
def test_upstream_errors_and_redirects_are_not_forwarded(client, upstream, status):
    upstream.return_value.status_code = status
    resp = client.get("/api/finnhub/quote?symbol=SPY")
    assert resp.status_code == 502
    assert resp.get_json() == {"error": "Finnhub request failed"}
    assert "Location" not in resp.headers


def test_upstream_exception_is_generic(client, upstream):
    upstream.side_effect = requests.ConnectionError("failure " + KEY)
    resp = client.get("/api/finnhub/quote?symbol=SPY")
    assert resp.status_code == 502
    assert KEY not in resp.get_data(as_text=True)


@pytest.mark.parametrize("body", [
    json.dumps({"echo": KEY}).encode(),
    b"not json",
    b"[]",
])
def test_unsafe_or_invalid_upstream_body_is_rejected(client, upstream, body):
    upstream.return_value.iter_content.side_effect = lambda **kw: iter([body])
    resp = client.get("/api/finnhub/quote?symbol=SPY")
    assert resp.status_code == 502
    assert KEY not in resp.get_data(as_text=True)


def test_oversized_response_is_rejected(client, upstream, monkeypatch):
    monkeypatch.setattr(finnhub_proxy, "MAX_RESPONSE_BYTES", 4)
    assert client.get("/api/finnhub/quote?symbol=SPY").status_code == 502


def test_cache_and_rate_limit(client, upstream, monkeypatch):
    monkeypatch.setattr(finnhub_proxy, "UPSTREAM_LIMIT", 1)
    assert client.get("/api/finnhub/quote?symbol=SPY").status_code == 200
    assert client.get("/api/finnhub/quote?symbol=SPY").status_code == 200
    assert upstream.call_count == 1
    assert client.get("/api/finnhub/quote?symbol=QQQ").status_code == 429
    assert upstream.call_count == 1


def test_frontend_does_not_read_finnhub_key():
    frontend = Path(__file__).resolve().parents[2] / "frontend"
    paths = [frontend / "vite.config.js"]
    paths += [
        p for p in (frontend / "src").rglob("*")
        if p.suffix in (".js", ".jsx", ".ts", ".tsx") and ".test." not in p.name
    ]
    for path in paths:
        text = path.read_text(encoding="utf-8")
        for forbidden in ("REACT_APP_FINNHUB_KEY", "VITE_FINNHUB_KEY", "https://finnhub.io"):
            assert forbidden not in text, str(path)
