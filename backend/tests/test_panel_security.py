import logging
import sys
from pathlib import Path
from unittest.mock import MagicMock, Mock

import pytest
import requests

import app as backend_app
from data import (
    desk_assistant, openbb_cot, openbb_derivatives, openbb_equities,
    openbb_equity_options, openbb_macro, openbb_news, panel_guard, quant_context,
)
from data.market_data import MARKET_CACHE_MAX_ENTRIES, MarketDataFetcher

PANELS = [
    ("/api/macro/panel", "build_macro_panel", openbb_macro),
    ("/api/derivatives/panel", "build_derivatives_panel", openbb_derivatives),
    ("/api/equities/panel", "build_equities_panel", openbb_equities),
    ("/api/cot/panel", "build_cot_panel", openbb_cot),
    ("/api/quant/context", "build_quant_panel", quant_context),
    ("/api/news/openbb", "build_news_panel", openbb_news),
    ("/api/equity-options/panel", "build_equity_options_panel", openbb_equity_options),
]
SYMBOL_PANELS = [
    ("/api/equities/panel", "build_equities_panel"),
    ("/api/quant/context", "build_quant_panel"),
    ("/api/equity-options/panel", "build_equity_options_panel"),
]
BAD_SYMBOLS = [
    "A" * 16, "../etc", "SPY,QQQ", "BTC/USD", "<script>", "SPY QQQ",
    "SPY\nQQQ", "ß", "http://example.test",
]


@pytest.fixture(autouse=True)
def clean_state(monkeypatch):
    def reset():
        panel_guard.reset_panel_guards()
        backend_app.refresh_limiter.clear()
        backend_app.assistant_limiter.clear()
        for _, _, module in PANELS:
            if isinstance(module._cache, panel_guard.PanelCache):
                module._cache.clear()
            else:
                module._cache.update({"ts": 0.0, "payload": None})
    reset()

    def offline(*args, **kwargs):
        raise requests.ConnectionError("offline")

    monkeypatch.setattr(requests, "get", offline)
    yield
    reset()


@pytest.fixture
def client():
    return backend_app.app.test_client()


@pytest.mark.parametrize("path,builder", SYMBOL_PANELS)
@pytest.mark.parametrize("bad", BAD_SYMBOLS)
def test_invalid_symbols_return_400_without_upstream(client, monkeypatch, path, builder, bad):
    mock = Mock(return_value={})
    monkeypatch.setattr(backend_app, builder, mock)
    response = client.get(path, query_string={"symbol": bad})
    assert response.status_code == 400
    mock.assert_not_called()


@pytest.mark.parametrize("symbol,expected", [
    ("spy", "SPY"), ("BRK.B", "BRK.B"), ("^GSPC", "^GSPC"),
    ("CL=F", "CL=F"), ("BTC-USD", "BTC-USD"), ("7203.T", "7203.T"),
    ("A" * 15, "A" * 15), ("", "SPY"),
])
def test_valid_symbols_are_normalized(client, monkeypatch, symbol, expected):
    for path, builder in SYMBOL_PANELS:
        mock = Mock(return_value={"ok": True})
        monkeypatch.setattr(backend_app, builder, mock)
        assert client.get(path, query_string={"symbol": symbol}).status_code == 200
        assert mock.call_args.kwargs["symbol"] == expected


@pytest.mark.parametrize("path,builder,module", PANELS)
def test_every_panel_validates_supplied_symbol_and_refresh(client, monkeypatch, path, builder, module):
    mock = Mock(return_value={})
    monkeypatch.setattr(backend_app, builder, mock)
    assert client.get(path, query_string={"symbol": "BAD/SYM"}).status_code == 400
    assert client.get(path + "?symbol=SPY&symbol=QQQ").status_code == 400
    assert client.get(path, query_string={"refresh": "always"}).status_code == 400
    mock.assert_not_called()


@pytest.mark.parametrize("module,builder", [
    (openbb_equities, "build_equities_panel"),
    (openbb_equity_options, "build_equity_options_panel"),
    (quant_context, "build_quant_panel"),
])
def test_symbol_caches_are_bounded_lru_with_ttl(monkeypatch, module, builder):
    clock = [1000.0]
    monkeypatch.setattr(panel_guard.time, "time", lambda: clock[0])
    build = getattr(module, builder)

    with pytest.raises(panel_guard.InvalidPanelInput):
        build("BAD/SYMBOL")

    for i in range(64):
        build(f"SYM{i}")
    assert len(module._cache) == 64
    assert module._cache.max_entries == 64

    module._cache.get("SYM0")  # SYM0 becomes most recently used
    build("NEW")
    assert len(module._cache) == 64
    assert "SYM0" in module._cache
    assert "SYM1" not in module._cache
    assert "NEW" in module._cache

    clock[0] += module.CACHE_TTL_SECONDS + 1
    assert module._cache.get("NEW") is None
    assert len(module._cache) == 0


@pytest.mark.parametrize("path,builder,module", PANELS)
def test_repeated_refresh_is_suppressed_per_panel(client, monkeypatch, path, builder, module):
    clock = [1000.0]
    monkeypatch.setattr(panel_guard.time, "monotonic", lambda: clock[0])
    calls = []

    def probe(*args, **kwargs):
        calls.append(1)
        raise requests.ConnectionError("offline")

    monkeypatch.setattr(requests, "get", probe)
    first = client.get(path)
    assert first.status_code == 200
    initial = len(calls)
    assert initial > 0

    second = client.get(path + "?refresh=1")
    assert second.status_code == 200
    assert len(calls) == initial
    assert second.get_json() == first.get_json()

    clock[0] += panel_guard.MIN_REFRESH_SECONDS + 1
    assert client.get(path + "?refresh=1").status_code == 200
    assert len(calls) > initial


@pytest.mark.parametrize("path,builder,module", PANELS)
def test_refresh_rate_limit_per_ip(client, monkeypatch, path, builder, module):
    mock = Mock(return_value={"status": "ok"})
    monkeypatch.setattr(backend_app, builder, mock)
    limit = backend_app.refresh_limiter.limit
    for _ in range(limit):
        assert client.get(path + "?refresh=1", environ_overrides={"REMOTE_ADDR": "192.0.2.1"}).status_code == 200

    blocked = client.get(
        path + "?refresh=true",
        environ_overrides={"REMOTE_ADDR": "192.0.2.1"},
        headers={"X-Forwarded-For": "192.0.2.99"},
    )
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) >= 1
    assert mock.call_count == limit

    assert client.get(path, environ_overrides={"REMOTE_ADDR": "192.0.2.1"}).status_code == 200
    assert client.get(path + "?refresh=1", environ_overrides={"REMOTE_ADDR": "192.0.2.2"}).status_code == 200


def test_refresh_limiter_expires_and_bounds_clients():
    clock = [0.0]
    limiter = panel_guard.RefreshLimiter(limit=1, window=60, max_clients=2, clock=lambda: clock[0])
    limiter.check("a")
    limiter.check("b")
    with pytest.raises(panel_guard.RefreshThrottled):
        limiter.check("a")
    with pytest.raises(panel_guard.RefreshThrottled):
        limiter.check("c")
    clock[0] = 61
    limiter.check("c")
    limiter.check("a")


@pytest.mark.parametrize("command", [
    "QUOTE " + "A" * 16,
    "MACRO " + " " * 70,
    "QUOTE <script>",
    "QUOTE SPY\nMACRO",
    "QUOTE SPY EXTRA",
    "NEWS\x00",
    "MACRO;NEWS",
])
def test_invalid_assistant_commands_return_400(client, monkeypatch, command):
    mock = Mock()
    for name in ("build_equities_panel", "build_macro_panel", "build_news_panel", "mcp_status"):
        monkeypatch.setattr(desk_assistant, name, mock)
    response = client.get("/api/assistant/command", query_string={"q": command})
    assert response.status_code == 400
    mock.assert_not_called()
    with pytest.raises(panel_guard.InvalidPanelInput):
        desk_assistant.answer_command(command)


def test_assistant_normalizes_commands_and_limits_requests(client, monkeypatch):
    mock = Mock(return_value={"symbol": "AAPL", "quotes": []})
    monkeypatch.setattr(desk_assistant, "build_equities_panel", mock)
    monkeypatch.setattr(desk_assistant, "mcp_status", lambda: {"up": False})
    response = client.get("/api/assistant/command", query_string={"q": "  quote    aapl  "})
    assert response.status_code == 200
    assert response.get_json()["command"] == "QUOTE AAPL"
    mock.assert_called_once_with("AAPL")
    assert client.get("/api/assistant/command", query_string={"q": "?"}).status_code == 200
    assert desk_assistant.answer_command("BUY SPY NOW")["orders"] is False
    assert desk_assistant.answer_command("BUY SPY NOW")["ok"] is False

    for _ in range(backend_app.assistant_limiter.limit - 2):
        assert client.get("/api/assistant/command").status_code == 200
    assert client.get("/api/assistant/command").status_code == 429


def test_new_candles_endpoint_validates_symbol_and_hides_errors(client, monkeypatch):
    mock = Mock(side_effect=RuntimeError("private-internal-detail"))
    monkeypatch.setattr(backend_app.market_fetcher, "fetch_chart_candles", mock)
    assert client.get("/api/market/candles", query_string={"symbol": "../x"}).status_code == 400
    assert client.get("/api/market/candles").status_code == 400
    mock.assert_not_called()
    response = client.get("/api/market/candles?symbol=SPY")
    assert response.status_code == 500
    assert "private-internal-detail" not in response.get_data(as_text=True)


def test_market_data_cache_is_bounded():
    fetcher = MarketDataFetcher()
    for i in range(MARKET_CACHE_MAX_ENTRIES):
        fetcher._cache_set(str(i), i + 1)
    assert fetcher._cache_get("0", 100) == 1
    fetcher._cache_set("new", 1)
    assert len(fetcher.cache) == MARKET_CACHE_MAX_ENTRIES
    assert "0" in fetcher.cache
    assert "1" not in fetcher.cache


ERROR_ROUTES = [(p, b) for p, b, _ in PANELS] + [("/api/assistant/command", "answer_command")]


@pytest.mark.parametrize("path,builder", ERROR_ROUTES)
def test_panel_errors_are_logged_and_not_exposed(client, monkeypatch, caplog, path, builder):
    secret = "private-internal-detail api_key=not-a-real-key"
    monkeypatch.setattr(backend_app, builder, Mock(side_effect=RuntimeError(secret)))
    with caplog.at_level(logging.ERROR):
        response = client.get(path)
    assert response.status_code == 200
    assert secret not in response.get_data(as_text=True)
    assert response.get_json()["detail"] == "No se pudo leer esta serie."
    assert secret in caplog.text


def test_quant_metric_errors_are_sanitized(caplog):
    fetcher = Mock()
    fetcher.resolve_binance_symbol.return_value = False
    fetcher.fetch_historical_data.side_effect = RuntimeError("private-internal-detail")
    with caplog.at_level(logging.ERROR):
        payload = quant_context.build_quant_panel("SPY", fetcher=fetcher)
    assert payload["errors"]["metrics"] == "No se pudo leer esta serie."
    assert "private-internal-detail" in caplog.text


@pytest.mark.parametrize("url,expected", [
    ("https://example.test/news", "https://example.test/news"),
    ("http://example.test/news", "http://example.test/news"),
    ("javascript:alert(1)", None),
    ("JaVaScRiPt:alert(1)", None),
    ("data:text/html,hello", None),
    ("file:///tmp/news", None),
    ("//example.test/news", None),
    ("/relative", None),
    ("https://[invalid", None),
    ("https://example.test/\nnews", None),
    ({"url": "https://example.test"}, None),
    (None, None),
])
def test_news_only_keeps_http_urls(url, expected):
    if isinstance(url, str):
        url = url.replace("\\n", "\n")
    headline = openbb_news.normalize_headline({"title": "Headline", "url": url}, "bbc")
    assert headline["url"] == expected


@pytest.mark.parametrize("env,expected", [
    (None, "127.0.0.1"),
    ("", "127.0.0.1"),
    ("127.0.0.1", "127.0.0.1"),
    ("localhost", "127.0.0.1"),
    ("0.0.0.0", "0.0.0.0"),
])
def test_flask_server_binding(monkeypatch, env, expected):
    if env is None:
        monkeypatch.delenv("FLASK_HOST", raising=False)
    else:
        monkeypatch.setenv("FLASK_HOST", env)
    monkeypatch.delenv("PORT", raising=False)
    run = Mock()
    monkeypatch.setattr(backend_app.socketio, "run", run)
    monkeypatch.setattr(backend_app, "start_market_updates", Mock())
    backend_app.run_dev_server()
    assert run.call_args.kwargs["host"] == expected
    assert run.call_args.kwargs["port"] == 5001
    assert run.call_args.kwargs["debug"] is False


def test_flask_server_rejects_unknown_host(monkeypatch):
    monkeypatch.setenv("FLASK_HOST", "::")
    run = Mock()
    start = Mock()
    monkeypatch.setattr(backend_app.socketio, "run", run)
    monkeypatch.setattr(backend_app, "start_market_updates", start)
    with pytest.raises(ValueError):
        backend_app.run_dev_server()
    run.assert_not_called()
    start.assert_not_called()


@pytest.mark.parametrize("env,expected", [(None, "127.0.0.1"), ("0.0.0.0", "0.0.0.0")])
def test_static_server_binding(monkeypatch, env, expected):
    root = str(Path(__file__).resolve().parents[2])
    monkeypatch.syspath_prepend(root)
    sys.modules.pop("server", None)
    import server

    monkeypatch.delenv("HOST", raising=False)
    if env is None:
        monkeypatch.delenv("FLASK_HOST", raising=False)
    else:
        monkeypatch.setenv("FLASK_HOST", env)
    tcp = MagicMock()
    monkeypatch.setattr(server.socketserver, "TCPServer", tcp)
    monkeypatch.setattr(server.os, "chdir", lambda path: None)
    server.run_server()
    assert tcp.call_args.args[0] == (expected, 3000)
