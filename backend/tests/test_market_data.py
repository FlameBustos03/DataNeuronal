from unittest.mock import patch, MagicMock
import pandas as pd
from data.market_data import MarketDataFetcher


def test_binance_ticker_uses_cache_and_hosts():
    fetcher = MarketDataFetcher(binance_ttl_s=60)
    fake = {
        'lastPrice': '100.5',
        'openPrice': '99',
        'highPrice': '101',
        'lowPrice': '98',
        'volume': '12.3',
        'quoteVolume': '1000',
        'priceChangePercent': '1.5',
    }
    with patch.object(fetcher, '_binance_get', return_value=fake) as m:
        q1 = fetcher.fetch_binance_ticker('BTC')
        q2 = fetcher.fetch_binance_ticker('BTC')
        assert q1['price'] == 100.5
        assert q2['price'] == 100.5
        assert m.call_count == 1  # cached


def test_yahoo_flatten_and_empty(monkeypatch):
    fetcher = MarketDataFetcher(history_ttl_s=0.01)
    empty = pd.DataFrame()
    with patch('data.market_data.yf.download', return_value=empty):
        assert fetcher.fetch_historical_data('CL=F', period='5d') is None


def test_resolve_symbols():
    f = MarketDataFetcher()
    assert f.resolve_binance_symbol('BTCUSD') == 'BTCUSDT'
    assert f.resolve_yahoo_ticker('USD/OIL') == 'CL=F'
