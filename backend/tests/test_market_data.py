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


def test_yahoo_retries_a_longer_period_when_the_short_window_is_empty():
    fetcher = MarketDataFetcher(history_ttl_s=0.01)
    idx = pd.to_datetime(['2026-12-30', '2026-12-31'])
    filled = pd.DataFrame({
        'Open': [80.0, 80.5],
        'High': [81.0, 81.2],
        'Low': [79.5, 80.1],
        'Close': [80.2, 80.87],
        'Volume': [1000, 1100],
    }, index=idx)

    def fake_download(ticker, period='1y', interval='1d', **kwargs):
        if period == '5d':
            return pd.DataFrame()
        return filled

    with patch('data.market_data.yf.download', side_effect=fake_download):
        frame = fetcher.fetch_historical_data('CL=F', period='5d')
    assert frame is not None
    assert float(frame['Close'].iloc[-1]) == 80.87


def test_select_yahoo_frame_keeps_the_requested_ticker():
    from data.market_data import select_yahoo_frame

    columns = pd.MultiIndex.from_tuples([
        ('SPY', 'Close'),
        ('IWM', 'Close'),
        ('SPY', 'Open'),
        ('IWM', 'Open'),
    ])
    frame = pd.DataFrame([[723.41, 259.94, 722.0, 258.0]], columns=columns)
    spy = select_yahoo_frame(frame, 'SPY')
    assert float(spy['Close'].iloc[-1]) == 723.41
    iwm = select_yahoo_frame(frame, 'IWM')
    assert float(iwm['Close'].iloc[-1]) == 259.94


def test_resolve_symbols():
    f = MarketDataFetcher()
    assert f.resolve_binance_symbol('BTCUSD') == 'BTCUSDT'
    assert f.resolve_binance_symbol('PEPEUSD') == 'PEPEUSDT'
    assert f.resolve_binance_symbol('SHIBUSD') == 'SHIBUSDT'
    assert f.resolve_binance_symbol('XAUUSD') == 'PAXGUSDT'
    assert f.resolve_binance_symbol('SPY') is None
    assert f.resolve_yahoo_ticker('USD/OIL') == 'CL=F'


def test_yahoo_chart_candles_stay_delayed_and_empty_without_bars():
    from data.market_data import frame_to_candles, yahoo_chart_request

    assert yahoo_chart_request('1m') == ('1m', '1m', '7d')
    assert yahoo_chart_request('4h')[0] == '4h'
    assert frame_to_candles(pd.DataFrame()) == []

    idx = pd.to_datetime(['2026-12-31 15:00:00', '2026-12-31 16:00:00'])
    frame = pd.DataFrame({
        'Open': [720.0, 722.0],
        'High': [723.0, 724.0],
        'Low': [719.0, 721.0],
        'Close': [722.5, 723.41],
        'Volume': [1000, 1100],
    }, index=idx)
    candles = frame_to_candles(frame, limit=10)
    assert len(candles) == 2
    assert candles[-1]['y'][3] == 723.41
    assert candles[-1]['x'] > candles[0]['x']

    fetcher = MarketDataFetcher()
    with patch.object(fetcher, 'fetch_historical_data', return_value=frame):
        payload = fetcher.fetch_chart_candles('SPY', interval='1h', limit=10)
    assert payload['feed'] == 'DELAYED'
    assert payload['source'] == 'yahoo'
    assert payload['data_source'] == 'delayed'
    assert payload['candles'][-1]['y'][3] == 723.41

    with patch.object(fetcher, 'fetch_historical_data', return_value=None):
        empty = fetcher.fetch_chart_candles('SPY', interval='1d', limit=10)
    assert empty['candles'] == []
    assert empty['data_source'] == 'empty'
    assert empty['feed'] == 'DELAYED'

    idx = pd.to_datetime(['2026-12-31 15:00:00', '2026-12-31 16:00:00'])
    pepe = pd.DataFrame({
        'Open': [0.00000350, 0.00000354],
        'High': [0.00000360, 0.00000358],
        'Low': [0.00000340, 0.00000350],
        'Close': [0.00000354, 0.00000355],
        'Volume': [1000, 1100],
    }, index=idx)
    with patch.object(fetcher, 'fetch_binance_klines', return_value=pepe) as bn:
        live = fetcher.fetch_chart_candles('PEPEUSD', interval='1m', limit=10)
    bn.assert_called()
    assert live['feed'] == 'LIVE'
    assert live['source'] == 'binance'
    assert live['data_source'] == 'live'
    assert live['candles'][-1]['y'][3] == 0.00000355
