"""Regression tests for the API hardening after the OpenBB merge."""
import threading
import time
from unittest.mock import Mock

import pandas as pd
import pytest
import requests

import app as backend_app
from data import panel_guard
from data.market_data import MARKET_CACHE_MAX_ENTRIES, MarketDataFetcher
from data.panel_guard import InvalidPanelInput, RefreshLimiter, UpstreamBusy
from fear import security as fear_security

PANELS = [
    "/api/macro/panel", "/api/derivatives/panel", "/api/equities/panel",
    "/api/cot/panel", "/api/quant/context", "/api/news/openbb",
    "/api/equity-options/panel",
]
BUILDERS = {
    "/api/macro/panel": "build_macro_panel",
    "/api/derivatives/panel": "build_derivatives_panel",
    "/api/equities/panel": "build_equities_panel",
    "/api/cot/panel": "build_cot_panel",
    "/api/quant/context": "build_quant_panel",
    "/api/news/openbb": "build_news_panel",
    "/api/equity-options/panel": "build_equity_options_panel",
}


@pytest.fixture(autouse=True)
def clean_state(monkeypatch):
    def reset():
        panel_guard.reset_panel_guards()
        backend_app.refresh_limiter.clear()
        backend_app.assistant_limiter.clear()
        backend_app.api_limiter.clear()
        fear_security.LIMITER._hits.clear()

    reset()

    def offline(*args, **kwargs):
        raise requests.ConnectionError("offline")

    monkeypatch.setattr(requests, "get", offline)
    yield
    reset()


@pytest.fixture
def client():
    return backend_app.app.test_client()


# --- 1. HEAD must go through the same guards as GET -------------------------

@pytest.mark.parametrize("path", PANELS)
def test_head_refresh_is_rate_limited_like_get(client, monkeypatch, path):
    mock = Mock(return_value={"status": "ok"})
    monkeypatch.setattr(backend_app, BUILDERS[path], mock)
    limit = backend_app.refresh_limiter.limit
    for _ in range(limit):
        assert client.get(path + "?refresh=1").status_code == 200
    calls = mock.call_count
    assert client.get(path + "?refresh=1").status_code == 429
    blocked = client.head(path + "?refresh=1")
    assert blocked.status_code == 429
    assert mock.call_count == calls


def test_head_assistant_is_rate_limited(client, monkeypatch):
    mock = Mock(return_value={"ok": True, "text": "ok"})
    monkeypatch.setattr(backend_app, "answer_command", mock)
    limit = backend_app.assistant_limiter.limit
    for _ in range(limit):
        assert client.get("/api/assistant/command?q=HELP").status_code == 200
    calls = mock.call_count
    assert client.head("/api/assistant/command?q=HELP").status_code == 429
    assert mock.call_count == calls


@pytest.mark.parametrize("method", ["get", "head"])
def test_head_validates_symbols_like_get(client, method):
    response = getattr(client, method)("/api/equities/panel?symbol=" + "A" * 16)
    assert response.status_code == 400


# --- 2. last_errors bounded on failures + negative cache --------------------

def _failing_binance(monkeypatch, fetcher):
    calls = []

    def boom(*args, **kwargs):
        calls.append(1)
        raise RuntimeError("Binance unreachable at /secret/path")

    monkeypatch.setattr(fetcher, "_binance_get", boom)
    return calls


def test_last_errors_stays_bounded_when_every_lookup_fails(monkeypatch):
    fetcher = MarketDataFetcher()
    _failing_binance(monkeypatch, fetcher)
    for i in range(MARKET_CACHE_MAX_ENTRIES + 40):
        fetcher.fetch_binance_klines(f"ZZ{i}USDT", interval="1h", limit=5)
        fetcher.fetch_binance_ticker(f"YY{i}USDT")
    assert len(fetcher.last_errors) <= MARKET_CACHE_MAX_ENTRIES


def test_yahoo_failures_keep_last_errors_bounded(monkeypatch):
    fetcher = MarketDataFetcher()
    monkeypatch.setattr(
        "data.market_data.yahoo_download",
        Mock(side_effect=RuntimeError("yahoo down")),
    )
    for i in range(MARKET_CACHE_MAX_ENTRIES + 20):
        fetcher.fetch_historical_data(f"NODATA{i}", period="1y")
    assert len(fetcher.last_errors) <= MARKET_CACHE_MAX_ENTRIES


def test_repeated_no_data_symbol_does_not_refetch_within_ttl(monkeypatch):
    fetcher = MarketDataFetcher()
    calls = _failing_binance(monkeypatch, fetcher)
    for _ in range(5):
        fetcher.fetch_chart_candles("BTC", interval="1d", limit=10)
    assert len(calls) == 1


def test_negative_cache_expires(monkeypatch):
    fetcher = MarketDataFetcher()
    calls = _failing_binance(monkeypatch, fetcher)
    fetcher.fetch_binance_klines("ZZZQQQ", interval="1h", limit=5)
    fetcher.fetch_binance_klines("ZZZQQQ", interval="1h", limit=5)
    assert len(calls) == 1
    real = time.time
    monkeypatch.setattr("data.market_data.time.time", lambda: real() + 120)
    fetcher.fetch_binance_klines("ZZZQQQ", interval="1h", limit=5)
    assert len(calls) == 2


def test_negative_cache_is_bounded(monkeypatch):
    fetcher = MarketDataFetcher()
    _failing_binance(monkeypatch, fetcher)
    for i in range(MARKET_CACHE_MAX_ENTRIES + 50):
        fetcher.fetch_binance_klines(f"ZZ{i}USDT", interval="1h", limit=5)
    assert len(fetcher._negative) <= MARKET_CACHE_MAX_ENTRIES


def test_yahoo_short_window_fallback_still_works(monkeypatch):
    fetcher = MarketDataFetcher()
    idx = pd.to_datetime(["2026-12-30", "2026-12-31"])
    filled = pd.DataFrame({
        "Open": [80.0, 80.5], "High": [81.0, 81.2], "Low": [79.5, 80.1],
        "Close": [80.2, 80.87], "Volume": [1000, 1100],
    }, index=idx)

    def fake_download(ticker, period="1y", interval="1d", **kwargs):
        return pd.DataFrame() if period == "5d" else filled

    monkeypatch.setattr("data.market_data.yf.download", fake_download)
    assert fetcher.fetch_historical_data("CL=F", period="5d") is not None
    # The fallback succeeded, so the original key must not be negatively cached.
    assert fetcher.fetch_historical_data("CL=F", period="5d") is not None


# --- 3. General per-IP limit and upstream concurrency cap -------------------

def test_general_api_rate_limit_per_ip(client, monkeypatch):
    monkeypatch.setattr(backend_app, "api_limiter", RefreshLimiter(limit=5, window=60))
    codes = [
        client.get("/api/performance/summary", environ_overrides={"REMOTE_ADDR": "192.0.2.10"}).status_code
        for _ in range(6)
    ]
    assert codes[:5] == [200] * 5
    assert codes[5] == 429
    head = client.head("/api/performance/summary", environ_overrides={"REMOTE_ADDR": "192.0.2.10"})
    assert head.status_code == 429
    other = client.get("/api/performance/summary", environ_overrides={"REMOTE_ADDR": "192.0.2.11"})
    assert other.status_code == 200


def test_general_limit_ignores_spoofed_forwarded_for(client, monkeypatch):
    monkeypatch.setattr(backend_app, "api_limiter", RefreshLimiter(limit=2, window=60))
    env = {"REMOTE_ADDR": "192.0.2.20"}
    client.get("/api/performance/summary", environ_overrides=env)
    client.get("/api/performance/summary", environ_overrides=env)
    spoof = client.get(
        "/api/performance/summary", environ_overrides=env,
        headers={"X-Forwarded-For": "198.51.100.7"},
    )
    assert spoof.status_code == 429


def test_upstream_slot_caps_concurrency(monkeypatch):
    monkeypatch.setattr(panel_guard, "UPSTREAM_WAIT_SECONDS", 0.05)
    release = threading.Event()
    inside = threading.Semaphore(0)

    def hold():
        with panel_guard.upstream_slot():
            inside.release()
            release.wait(5)

    threads = [threading.Thread(target=hold) for _ in range(panel_guard.UPSTREAM_MAX_CONCURRENCY)]
    for t in threads:
        t.start()
    try:
        for _ in threads:
            assert inside.acquire(timeout=5)
        with pytest.raises(UpstreamBusy):
            with panel_guard.upstream_slot(timeout=0.05):
                pass
    finally:
        release.set()
        for t in threads:
            t.join(5)
    with panel_guard.upstream_slot(timeout=1):
        pass


def test_upstream_busy_returns_503(client, monkeypatch):
    def busy(*args, **kwargs):
        raise UpstreamBusy("busy")

    monkeypatch.setattr(backend_app.market_fetcher, "fetch_yahoo_quotes_batch", busy)
    response = client.get("/api/market/quotes?symbols=SPY")
    assert response.status_code == 503
    assert response.headers["Retry-After"]


# --- 4. Allowlists on legacy endpoints --------------------------------------

@pytest.mark.parametrize("query", ["period=../../etc", "period=99y", "period=1y%3Bdrop"])
@pytest.mark.parametrize("path", ["/api/market/usd-oil", "/api/market/usd-index"])
def test_period_allowlist(client, monkeypatch, path, query):
    mock = Mock(return_value=None)
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_historical_data", mock)
    assert client.get(f"{path}?{query}").status_code == 400
    assert mock.call_count == 0


@pytest.mark.parametrize("period", ["1d", "5d", "1mo", "6mo", "1y", "5y", "max", "ytd"])
def test_period_allowlist_accepts_yahoo_periods(client, monkeypatch, period):
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_historical_data", Mock(return_value=None))
    assert client.get(f"/api/market/usd-oil?period={period}").status_code == 200


@pytest.mark.parametrize("path", [
    "/api/market/crypto/BTC$USD",
    "/api/market/crypto/BTCUSDT?interval=1h;x",
    "/api/market/crypto/BTCUSDT?interval=7m",
    "/api/market/crypto/BTCUSDT?limit=abc",
    "/api/market/crypto/BTCUSDT?limit=0",
    "/api/market/crypto/BTCUSDT?limit=5000",
    "/api/market/crypto/BTCUSDT?limit=-3",
    "/api/market/crypto/" + "A" * 16,
])
def test_crypto_endpoint_rejects_bad_input(client, monkeypatch, path):
    klines = Mock(return_value=None)
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_binance_klines", klines)
    assert client.get(path).status_code == 400
    assert klines.call_count == 0


def test_crypto_endpoint_accepts_valid_input(client, monkeypatch):
    klines = Mock(return_value=None)
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_binance_klines", klines)
    response = client.get("/api/market/crypto/btcusdt?interval=4h&limit=200")
    assert response.status_code == 503  # no data from the mocked fetcher, but input accepted
    klines.assert_called_once_with("BTCUSDT", interval="4h", limit=200)


@pytest.mark.parametrize("query", [
    "symbols=SPY,<script>",
    "symbols=SPY," + "A" * 16,
    "symbols=" + ",".join(f"S{i}" for i in range(81)),
    "symbols=SPY&limit=abc",
    "symbols=SPY&limit=500",
    "symbols=SPY&limit=0",
])
def test_quotes_rejects_bad_input(client, monkeypatch, query):
    batch = Mock(return_value={"quotes": {}, "count": 0})
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_yahoo_quotes_batch", batch)
    assert client.get(f"/api/market/quotes?{query}").status_code == 400
    assert batch.call_count == 0


def test_quotes_accepts_universe_symbols(client, monkeypatch):
    batch = Mock(return_value={"quotes": {}, "count": 0})
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_yahoo_quotes_batch", batch)
    response = client.get("/api/market/quotes?symbols=spy,qqq,dx-y.nyb,brk-b,^vix&limit=5")
    assert response.status_code == 200
    batch.assert_called_once_with(["SPY", "QQQ", "DX-Y.NYB", "BRK-B", "^VIX"], limit=5)
    assert client.get("/api/market/quotes").status_code == 200


@pytest.mark.parametrize("query", [
    "symbol=" + "A" * 16,
    "symbol=BTC/USD",
    "symbol=BTC&horizon=abc",
    "symbol=BTC&horizon=0",
    "symbol=BTC&horizon=99",
])
def test_backtest_rejects_bad_input(client, monkeypatch, query):
    bundle = Mock(return_value={"assets": {}})
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_live_bundle", bundle)
    assert client.get(f"/api/analysis/backtest?{query}").status_code == 400


def test_backtest_accepts_default_ui_query(client):
    response = client.get(
        "/api/analysis/backtest?symbol=BTC&horizon=1&cost_bps=10&slippage_bps=5"
        "&risk_free_rate=0.04&periods_per_year=8760"
    )
    assert response.status_code == 200


# --- 5. No raw exception text in client responses ---------------------------

SECRET = "internal detail /home/user/app.py line 12"


def _boom(*args, **kwargs):
    raise RuntimeError(SECRET)


@pytest.mark.parametrize("path,target", [
    ("/api/market/usd-oil", "fetch_historical_data"),
    ("/api/market/usd-index", "fetch_historical_data"),
    ("/api/market/crypto/BTCUSDT", "fetch_binance_klines"),
    ("/api/market/quotes?symbols=SPY", "fetch_yahoo_quotes_batch"),
    ("/api/market/live", "fetch_live_bundle"),
    ("/api/analysis/signals", "fetch_live_bundle"),
    ("/api/analysis/correlation", "fetch_live_bundle"),
    ("/api/analysis/backtest?symbol=BTC", "fetch_live_bundle"),
])
def test_internal_errors_are_not_returned(client, monkeypatch, path, target):
    monkeypatch.setattr(backend_app.market_fetcher, target, _boom)
    response = client.get(path)
    assert response.status_code == 500
    assert SECRET not in response.get_data(as_text=True)
    assert "internal detail" not in response.get_data(as_text=True)


def test_live_bundle_errors_are_generic(monkeypatch):
    fetcher = MarketDataFetcher()
    monkeypatch.setattr(fetcher, "fetch_yahoo_quote", _boom)
    monkeypatch.setattr(fetcher, "fetch_binance_ticker", _boom)
    bundle = fetcher.fetch_live_bundle()
    assert bundle["errors"]
    assert all(value == "unavailable" for value in bundle["errors"].values())
    assert SECRET not in str(bundle)


def test_batch_quotes_error_is_generic(monkeypatch):
    fetcher = MarketDataFetcher()
    monkeypatch.setattr("data.market_data.yahoo_download", _boom)
    payload = fetcher.fetch_yahoo_quotes_batch(["SPY", "QQQ"])
    assert SECRET not in str(payload)


def test_server_py_does_not_echo_exception_text():
    from pathlib import Path

    source = (Path(__file__).resolve().parents[2] / "server.py").read_text()
    assert "Backend connection failed: {str(e)}" not in source
    assert "Error serving file: {str(e)}" not in source


# --- 6. Fear limiter: socket IP and bounded table ---------------------------

def test_fear_client_key_ignores_forwarded_for_by_default(monkeypatch):
    monkeypatch.delenv("FEAR_TRUSTED_PROXIES", raising=False)
    with backend_app.app.test_request_context(
        "/api/fear/world", headers={"X-Forwarded-For": "198.51.100.9"},
        environ_overrides={"REMOTE_ADDR": "192.0.2.30"},
    ):
        from flask import request
        assert fear_security.client_key(request) == "192.0.2.30"


def test_fear_client_key_honors_forwarded_for_only_from_trusted_proxy(monkeypatch):
    monkeypatch.setenv("FEAR_TRUSTED_PROXIES", "127.0.0.1")
    with backend_app.app.test_request_context(
        "/api/fear/world", headers={"X-Forwarded-For": "198.51.100.9, 203.0.113.5"},
        environ_overrides={"REMOTE_ADDR": "127.0.0.1"},
    ):
        from flask import request
        assert fear_security.client_key(request) == "203.0.113.5"
    with backend_app.app.test_request_context(
        "/api/fear/world", headers={"X-Forwarded-For": "198.51.100.9"},
        environ_overrides={"REMOTE_ADDR": "192.0.2.31"},
    ):
        from flask import request
        assert fear_security.client_key(request) == "192.0.2.31"


def test_fear_spoofed_forwarded_for_cannot_bypass_limit(client, monkeypatch):
    monkeypatch.delenv("FEAR_TRUSTED_PROXIES", raising=False)
    monkeypatch.setattr(fear_security.LIMITER, "max_calls", 3)
    codes = []
    for i in range(5):
        codes.append(client.get(
            "/api/fear/topics?iso=US&date=2026-12-31",
            headers={"X-Forwarded-For": f"198.51.100.{i}"},
            environ_overrides={"REMOTE_ADDR": "192.0.2.40"},
        ).status_code)
    monkeypatch.setattr(fear_security.LIMITER, "max_calls", 60)
    assert codes[-1] == 429


def test_fear_limiter_table_is_bounded():
    limiter = fear_security.SimpleLimiter(max_calls=5, window_s=60, max_clients=3)
    assert limiter.allow("a", now=100.0)
    assert limiter.allow("b", now=100.0)
    assert limiter.allow("c", now=100.0)
    assert not limiter.allow("d", now=100.0)
    assert len(limiter._hits) == 3
    # Once old clients expire, new ones are admitted again.
    assert limiter.allow("d", now=200.0)
    assert len(limiter._hits) <= 3
