from data.market_data import MarketDataFetcher


def test_batch_quotes_returns_spy_shape(monkeypatch):
    fetcher = MarketDataFetcher(yahoo_ttl_s=120)

    # Use real network once — free Yahoo. Skip soft if offline.
    payload = fetcher.fetch_yahoo_quotes_batch(["SPY", "QQQ"], limit=4)
    if payload.get("count", 0) == 0:
        # environment offline — still assert shape
        assert "quotes" in payload
        return
    assert payload["data_source"] == "delayed"
    assert "SPY" in payload["quotes"]
    q = payload["quotes"]["SPY"]
    assert q["price"] > 0
    assert q["source"] == "yahoo"
    assert "changePct" in q


def test_batch_empty_symbols():
    fetcher = MarketDataFetcher()
    payload = fetcher.fetch_yahoo_quotes_batch([])
    assert payload["count"] == 0
    assert payload["quotes"] == {}


def test_batch_refills_a_ticker_dropped_by_the_download(monkeypatch):
    import pandas as pd

    fetcher = MarketDataFetcher(yahoo_ttl_s=120)
    index = pd.to_datetime(["2026-12-30", "2026-12-31"])
    spy = pd.DataFrame(
        {
            "Open": [100.0, 101.0],
            "High": [100.0, 101.0],
            "Low": [100.0, 101.0],
            "Close": [100.0, 101.0],
            "Volume": [10.0, 11.0],
        },
        index=index,
    )
    frame = pd.concat({"SPY": spy}, axis=1)

    monkeypatch.setattr("data.market_data.yf.download", lambda *args, **kwargs: frame)
    monkeypatch.setattr(
        fetcher,
        "fetch_yahoo_quote",
        lambda symbol: {
            "symbol": symbol,
            "price": 43.7,
            "prev_close": 44.29,
            "open": 44.09,
            "high": 44.16,
            "low": 43.61,
            "volume": 10,
            "timestamp": "2026-12-31T00:00:00",
        },
    )

    payload = fetcher.fetch_yahoo_quotes_batch(["SPY", "XLRE"], limit=4)
    assert payload["quotes"]["SPY"]["price"] == 101.0
    assert payload["quotes"]["XLRE"]["price"] == 43.7
    assert payload["quotes"]["XLRE"]["changePct"] == round((43.7 - 44.29) / 44.29 * 100.0, 4)
