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
