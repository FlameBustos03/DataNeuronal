"""Validation and correctness tests for the VectorBT backtest endpoint."""

import math

import numpy as np
import pandas as pd
import pytest

import app as backend_app
from analysis import vbt_backtest as vb
from data.panel_guard import InvalidPanelInput


def parse(query: str):
    from urllib.parse import parse_qs
    raw = {k: v[0] for k, v in parse_qs(query, keep_blank_values=True).items()}
    for k, v in parse_qs(query, keep_blank_values=True).items():
        if len(v) > 1:
            raise InvalidPanelInput(f'Parámetro repetido: {k}.')
    return vb.parse_params(raw)


# --- defaults and valid input ------------------------------------------------

def test_defaults():
    p = parse('')
    assert p['symbol'] == 'BTC'
    assert p['strategy'] == 'sma_cross'
    assert p['combos'] == [{'fast': 10, 'slow': 30}]
    assert p['fees'] == 0.1
    assert p['train_pct'] == 0.7
    assert p['period'] == '2y' and p['interval'] == '1d'


def test_symbol_normalized():
    assert parse('symbol=spy')['symbol'] == 'SPY'
    assert parse('symbol=btc-usd')['symbol'] == 'BTC-USD'


@pytest.mark.parametrize('query', [
    'strategy=sma_cross&fast=2&slow=3',
    'strategy=sma_cross&fast=249&slow=250',
    'strategy=sma_cross&fast=2&slow=250',
    'fees=0',
    'fees=1',
    'fees=0.05',
    'train_pct=0.5',
    'train_pct=0.9',
    'period=6mo', 'period=1y', 'period=2y', 'period=5y',
    'interval=1h&period=2y',
    'strategy=rsi_reversion&rsi_window=2&rsi_lower=1&rsi_upper=99',
    'strategy=rsi_reversion&rsi_lower=98.5&rsi_upper=99',
    'strategy=buy_hold',
    'strategy=SMA_CROSS',
    'fast_grid=5,10,20&slow_grid=30,50',
    'strategy=rsi_reversion&rsi_window_grid=7,14&rsi_lower_grid=20,30&rsi_upper_grid=70,80',
])
def test_valid_boundaries_accepted(query):
    parse(query)


# --- invalid input -----------------------------------------------------------

@pytest.mark.parametrize('query,fragment', [
    ('symbol=BTC/USD', 'Símbolo'),
    ('symbol=' + 'A' * 16, 'Símbolo'),
    ('symbol=<script>', 'Símbolo'),
    ('strategy=macd', 'strategy'),
    ('strategy=', None),  # empty means default
    ('period=1d', 'period'),
    ('period=max', 'period'),
    ('period=3y', 'period'),
    ('interval=5m', 'interval'),
    ('interval=1w', 'interval'),
    ('interval=1h&period=5y', '1h'),
    ('fees=-0.1', 'fees'),
    ('fees=1.01', 'fees'),
    ('fees=abc', 'fees'),
    ('fees=nan', 'fees'),
    ('fees=inf', 'fees'),
    ('fees=1e-1', 'fees'),
    ('fees=0.1234567', 'fees'),
    ('train_pct=0.49', 'train_pct'),
    ('train_pct=0.91', 'train_pct'),
    ('train_pct=70', 'train_pct'),
    ('fast=1', 'fast'),
    ('fast=251', 'fast'),
    ('slow=251', 'slow'),
    ('fast=0', 'fast'),
    ('fast=-5', 'fast'),
    ('fast=10.5', 'entero'),
    ('fast=abc', 'fast'),
    ('fast=1e2', 'fast'),
    ('fast=٣٠', 'fast'),
    ('fast=40&slow=20', 'menor'),
    ('fast=30&slow=30', 'menor'),
    ('strategy=rsi_reversion&rsi_window=1', 'rsi_window'),
    ('strategy=rsi_reversion&rsi_window=251', 'rsi_window'),
    ('strategy=rsi_reversion&rsi_lower=0', 'rsi_lower'),
    ('strategy=rsi_reversion&rsi_upper=100', 'rsi_upper'),
    ('strategy=rsi_reversion&rsi_lower=70&rsi_upper=30', 'rsi_lower'),
    ('strategy=rsi_reversion&rsi_lower=50&rsi_upper=50', 'rsi_lower'),
    ('strategy=rsi_reversion&fast=5', 'no aplica'),
    ('strategy=sma_cross&rsi_lower=20', 'no aplica'),
    ('strategy=buy_hold&fast=5', 'no aplica'),
    ('strategy=buy_hold&slow_grid=5,10', 'no aplica'),
    ('fast=5&fast_grid=5,10', 'no ambos'),
    ('fast_grid=', None),
    ('fast_grid=5,,10', 'fast_grid'),
    ('fast_grid=5,5', 'repetido'),
    ('fast_grid=5,abc', 'fast_grid'),
    ('fast_grid=1,5', 'fast_grid'),
    ('fast_grid=5,300', 'fast_grid'),
    ('fast_grid=100,200&slow_grid=10,20', 'fast < slow'),
    ('strategy=rsi_reversion&rsi_lower_grid=80,90&rsi_upper_grid=10,20', 'rsi_lower < rsi_upper'),
    ('strategy=rsi_reversion&rsi_lower_grid=20,abc', 'rsi_lower_grid'),
    ('bogus=1', 'desconocido'),
    ('fast=' + '9' * 7, 'fast'),
])
def test_invalid_params_rejected(query, fragment):
    if fragment is None and query.endswith('='):
        parse(query)
        return
    with pytest.raises(InvalidPanelInput) as exc:
        parse(query)
    assert fragment in str(exc.value)


def test_repeated_parameter_rejected():
    with pytest.raises(InvalidPanelInput):
        parse('fast=5&fast=6')


def test_unknown_parameter_from_multidict():
    from werkzeug.datastructures import MultiDict
    with pytest.raises(InvalidPanelInput):
        vb.collect_query(MultiDict([('callback', 'x')]))
    with pytest.raises(InvalidPanelInput):
        vb.collect_query(MultiDict([('fast', '5'), ('fast', '6')]))


# --- grid size cap -----------------------------------------------------------

def test_grid_cap_exact_limit_allowed():
    fast = ','.join(str(i) for i in range(2, 22))  # 20 values
    slow = ','.join(str(i) for i in range(30, 40))  # 10 values
    p = parse(f'fast_grid={fast}&slow_grid={slow}')
    assert len(p['combos']) == 200


def test_grid_cap_exceeded_rejected():
    fast = ','.join(str(i) for i in range(2, 22))
    slow = ','.join(str(i) for i in range(30, 41))  # 11 values -> 220
    with pytest.raises(InvalidPanelInput) as exc:
        parse(f'fast_grid={fast}&slow_grid={slow}')
    assert 'máximo 200' in str(exc.value)


def test_grid_too_many_values_rejected():
    fast = ','.join(str(i) for i in range(2, 44))  # 42 values
    with pytest.raises(InvalidPanelInput):
        parse(f'fast_grid={fast}&slow_grid=100')


def test_grid_skips_invalid_pairs_and_counts_them():
    p = parse('fast_grid=10,40&slow_grid=20,50')
    assert p['combos'] == [{'fast': 10, 'slow': 20}, {'fast': 10, 'slow': 50}, {'fast': 40, 'slow': 50}]
    assert p['skipped_combos'] == 1


def test_rsi_grid_cap():
    windows = ','.join(str(i) for i in range(2, 12))
    lowers = ','.join(str(i) for i in range(10, 16))
    uppers = ','.join(str(i) for i in range(70, 74))
    with pytest.raises(InvalidPanelInput):
        parse(f'strategy=rsi_reversion&rsi_window_grid={windows}&rsi_lower_grid={lowers}&rsi_upper_grid={uppers}')


# --- closed bars -------------------------------------------------------------

def test_closed_bars_drops_last_and_invalid():
    idx = pd.date_range('2024-01-01', periods=6)
    frame = pd.DataFrame({'Close': [100, np.nan, -1, 103, 104, 105]}, index=idx)
    out = vb.closed_bars(frame)
    assert list(out.values) == [100, 103, 104]  # last bar dropped, NaN and negative removed
    assert vb.closed_bars(None).empty
    assert vb.closed_bars(pd.DataFrame()).empty


def test_split_index():
    assert vb.split_index(100, 0.7) == 70
    assert vb.split_index(731, 0.7) == 511


# --- hand-computed metrics ---------------------------------------------------

def _series(values):
    return pd.Series([float(v) for v in values], index=pd.date_range('2024-01-01', periods=len(values), freq='D'))


def test_buy_hold_matches_hand_computation():
    # 100 bars so both segments have >= 20 bars. Price path designed by hand.
    prices = [100.0]
    for i in range(99):
        prices.append(prices[-1] * (1.01 if i % 3 != 2 else 0.97))
    close = _series(prices)
    fee = 0.01  # 1%
    p = parse('strategy=buy_hold&fees=1&train_pct=0.7')
    out = vb.run_vbt_backtest(close, p, crypto=True)

    shares = 1.0 / (prices[0] * (1 + fee))
    equity = np.array([shares * x for x in prices])
    split = 70

    def dd(path):
        peak = np.maximum.accumulate(path)
        return float(np.min(path / peak - 1))

    def sharpe(path, ppy=365.0):
        r = path[1:] / path[:-1] - 1
        return float(np.mean(r) / np.std(r, ddof=1) * math.sqrt(ppy))

    full = out['selected']
    assert full['params'] == {}
    # Full-period curve is rebased to initial cash = 1.
    assert out['equity_curve'][-1]['equity'] == pytest.approx(equity[-1], abs=1e-6)

    train_path = np.concatenate([[1.0], equity[:split]])
    assert full['train']['total_return'] == pytest.approx(equity[split - 1] - 1, abs=1e-6)
    assert full['train']['max_drawdown'] == pytest.approx(dd(train_path), abs=1e-6)
    assert full['train']['sharpe'] == pytest.approx(sharpe(train_path), abs=1e-3)
    assert full['train']['fees_paid'] == pytest.approx(fee / (1 + fee), abs=1e-6)

    test_path = np.concatenate([[1.0], equity[split:] / equity[split - 1]])
    assert full['test']['total_return'] == pytest.approx(equity[-1] / equity[split - 1] - 1, abs=1e-6)
    assert full['test']['max_drawdown'] == pytest.approx(dd(test_path), abs=1e-6)
    assert full['test']['sharpe'] == pytest.approx(sharpe(test_path), abs=1e-3)
    assert full['test']['trades'] == 1 and full['test']['open_trades'] == 1

    # buy_hold strategy equals the baseline exactly
    assert out['buy_hold']['test']['total_return'] == full['test']['total_return']
    assert out['buy_hold']['full']['max_drawdown'] == pytest.approx(dd(np.concatenate([[1.0], equity])), abs=1e-6)


def test_known_drawdown_small_series():
    equity = np.array([1.0, 1.2, 0.9, 1.0])
    assert vb.max_drawdown(equity) == pytest.approx(-0.25)
    assert vb.max_drawdown(np.array([1.0, 1.1, 1.2])) == 0.0


def test_sharpe_zero_volatility_is_none():
    assert vb.sharpe_ratio(np.array([1.0, 1.0, 1.0, 1.0]), 365) is None


def test_fees_reduce_returns():
    rng = np.random.default_rng(3)
    close = _series(100 + np.cumsum(rng.normal(0.05, 1.0, 400)))
    free = vb.run_vbt_backtest(close, parse('fees=0&fast=5&slow=20'), crypto=True)
    costly = vb.run_vbt_backtest(close, parse('fees=1&fast=5&slow=20'), crypto=True)
    assert costly['selected']['train']['total_return'] <= free['selected']['train']['total_return']
    assert costly['buy_hold']['full']['total_return'] < free['buy_hold']['full']['total_return']
    assert costly['selected']['train']['fees_paid'] >= 0


# --- no lookahead ------------------------------------------------------------

def _signals(close, combos, kind='sma'):
    import vectorbt as vbt
    if kind == 'sma':
        return vb.sma_signals(vbt, close, combos)
    return vb.rsi_signals(vbt, close, combos)


@pytest.mark.parametrize('kind,combos', [
    ('sma', [{'fast': 5, 'slow': 20}, {'fast': 10, 'slow': 30}]),
    ('rsi', [{'rsi_window': 7, 'rsi_lower': 35, 'rsi_upper': 65}]),
])
def test_positions_do_not_use_future_bars(kind, combos):
    rng = np.random.default_rng(11)
    base = 100 + np.cumsum(rng.normal(0, 1.5, 300))
    close = _series(base)
    entries, exits = _signals(close, combos, kind)
    cut = 200
    changed = base.copy()
    changed[cut:] = changed[cut:] * rng.uniform(0.5, 1.5, size=len(changed) - cut)
    entries2, exits2 = _signals(_series(changed), combos, kind)
    # Orders placed on bars <= cut can only depend on closes up to cut-1.
    pd.testing.assert_frame_equal(entries.iloc[:cut + 1], entries2.iloc[:cut + 1])
    pd.testing.assert_frame_equal(exits.iloc[:cut + 1], exits2.iloc[:cut + 1])


def test_signal_executes_on_next_bar():
    import vectorbt as vbt
    # Up-trend then down-trend produces a cross; the order must be one bar later.
    prices = list(np.linspace(100, 80, 40)) + list(np.linspace(81, 140, 60)) + list(np.linspace(139, 70, 60))
    close = _series(prices)
    fast = close.rolling(5).mean()
    slow = close.rolling(20).mean()
    raw_entry = (fast > slow) & (fast.shift(1) <= slow.shift(1)) & slow.shift(1).notna()
    entries, _ = vb.sma_signals(vbt, close, [{'fast': 5, 'slow': 20}])
    raw_idx = list(np.flatnonzero(raw_entry.to_numpy()))
    got_idx = list(np.flatnonzero(entries.iloc[:, 0].to_numpy()))
    assert raw_idx, 'fixture should produce at least one cross'
    assert got_idx == [i + 1 for i in raw_idx]


def test_equity_before_cut_unchanged_when_future_changes():
    rng = np.random.default_rng(5)
    base = 100 + np.cumsum(rng.normal(0, 1.2, 300))
    changed = base.copy()
    changed[250:] *= 1.4
    a = vb.run_vbt_backtest(_series(base), parse('fast=5&slow=20&train_pct=0.7'), crypto=True)
    b = vb.run_vbt_backtest(_series(changed), parse('fast=5&slow=20&train_pct=0.7'), crypto=True)
    ea = [p['equity'] for p in a['equity_curve'] if p['i'] < 250]
    eb = [p['equity'] for p in b['equity_curve'] if p['i'] < 250]
    assert ea == eb
    assert a['selected']['train'] == b['selected']['train']


def test_grid_selection_uses_training_sharpe_only():
    rng = np.random.default_rng(9)
    close = _series(100 + np.cumsum(rng.normal(0.02, 1.0, 500)))
    out = vb.run_vbt_backtest(close, parse('fast_grid=5,10,20,40&slow_grid=30,60,120'), crypto=True)
    trains = [r['train']['sharpe'] for r in out['grid']['results'] if r['train']['sharpe'] is not None]
    assert out['selected']['train']['sharpe'] == max(trains)
    assert out['grid']['combos'] == len(out['grid']['results'])


def test_insufficient_history_returns_unavailable():
    out = vb.run_vbt_backtest(_series(np.linspace(100, 110, 30)), parse(''), crypto=True)
    assert out['available'] is False


# --- endpoint contract -------------------------------------------------------

@pytest.fixture
def client():
    backend_app.app.config['TESTING'] = True
    return backend_app.app.test_client()


def _frame(n=400, seed=1):
    rng = np.random.default_rng(seed)
    close = 100 + np.cumsum(rng.normal(0.05, 1.0, n))
    idx = pd.date_range('2024-01-01', periods=n, freq='D', tz='UTC')
    return pd.DataFrame({'Open': close, 'High': close, 'Low': close, 'Close': close, 'Volume': 1.0}, index=idx)


@pytest.fixture
def mocked(monkeypatch):
    monkeypatch.setattr(backend_app.market_fetcher, 'fetch_binance_klines', lambda *a, **k: _frame())
    monkeypatch.setattr(backend_app.market_fetcher, 'fetch_historical_data', lambda *a, **k: _frame(seed=2))


def test_endpoint_contract_crypto(client, mocked):
    r = client.get('/api/analysis/vbt-backtest?symbol=BTC&fast_grid=5,10,20&slow_grid=30,50')
    assert r.status_code == 200
    d = r.get_json()
    for key in ('ok', 'available', 'engine', 'symbol', 'strategy', 'feed', 'selected', 'buy_hold', 'grid', 'equity_curve', 'split'):
        assert key in d, key
    assert d['engine'] == 'vectorbt'
    assert d['feed'] == 'LIVE'
    assert d['bars_closed'] == 399  # last (possibly open) bar dropped
    assert d['grid']['combos'] == 6
    assert set(d['selected']) == {'params', 'train', 'test'}
    for seg in ('train', 'test'):
        for metric in ('total_return', 'max_drawdown', 'sharpe', 'trades', 'win_rate', 'fees_paid'):
            assert metric in d['selected'][seg]
        assert d['selected'][seg]['max_drawdown'] <= 0
    assert 'test' in d['buy_hold']
    point = d['equity_curve'][0]
    assert {'i', 't', 'equity', 'buy_hold', 'drawdown', 'segment'} <= set(point)
    assert 'NaN' not in r.get_data(as_text=True)


def test_endpoint_contract_equity_is_delayed(client, mocked):
    d = client.get('/api/analysis/vbt-backtest?symbol=SPY&strategy=rsi_reversion').get_json()
    assert d['feed'] == 'DELAYED'
    assert d['data_source'] == 'yahoo'


def test_endpoint_buy_hold_baseline_always_present(client, mocked):
    for strategy in ('sma_cross', 'rsi_reversion', 'buy_hold'):
        d = client.get(f'/api/analysis/vbt-backtest?symbol=ETH&strategy={strategy}').get_json()
        assert d['buy_hold']['test']['bars'] > 0


@pytest.mark.parametrize('query', [
    'symbol=BTC/USD', 'strategy=foo', 'fast=40&slow=20', 'fast=1', 'fees=1.5', 'fees=-1',
    'period=max', 'interval=2h', 'train_pct=0.2', 'fast_grid=5,10&fast=5', 'unknown=1',
    'strategy=rsi_reversion&rsi_lower=80&rsi_upper=20', 'strategy=buy_hold&fast=3',
    'fast=5&fast=7',
    'fast_grid=' + ','.join(str(i) for i in range(2, 22)) + '&slow_grid=' + ','.join(str(i) for i in range(30, 41)),
])
def test_endpoint_rejects_bad_input_before_fetching(client, monkeypatch, query):
    calls = []
    monkeypatch.setattr(backend_app.market_fetcher, 'fetch_binance_klines', lambda *a, **k: calls.append(1))
    monkeypatch.setattr(backend_app.market_fetcher, 'fetch_historical_data', lambda *a, **k: calls.append(1))
    r = client.get(f'/api/analysis/vbt-backtest?{query}')
    assert r.status_code == 400
    assert r.get_json()['error']
    assert calls == []


def test_endpoint_no_data_is_unavailable_not_error(client, monkeypatch):
    monkeypatch.setattr(backend_app.market_fetcher, 'fetch_binance_klines', lambda *a, **k: None)
    r = client.get('/api/analysis/vbt-backtest?symbol=BTC')
    assert r.status_code == 200
    d = r.get_json()
    assert d['available'] is False and d['data_source'] == 'empty'


def test_endpoint_internal_error_is_generic(client, monkeypatch):
    secret = 'internal detail /home/user/app.py line 12'

    def boom(*a, **k):
        raise RuntimeError(secret)

    monkeypatch.setattr(backend_app.market_fetcher, 'fetch_binance_klines', boom)
    r = client.get('/api/analysis/vbt-backtest?symbol=BTC')
    assert r.status_code == 500
    assert secret not in r.get_data(as_text=True)


def test_endpoint_rate_limited(client, mocked, monkeypatch):
    from data.panel_guard import RefreshLimiter
    monkeypatch.setattr(backend_app, 'vbt_limiter', RefreshLimiter(limit=2, window=60))
    codes = [client.get('/api/analysis/vbt-backtest?symbol=BTC&strategy=buy_hold').status_code for _ in range(3)]
    assert codes == [200, 200, 429]
