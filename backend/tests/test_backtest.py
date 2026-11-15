import numpy as np
from analysis.backtest import annualized_sharpe, walk_forward
from indicators.technical_indicators import TechnicalIndicators


def test_walk_forward_returns_structure():
    rng = np.random.default_rng(0)
    closes = list(100 + np.cumsum(rng.normal(0, 1, 120)))
    out = walk_forward(closes, TechnicalIndicators, min_bars=30, horizon=1)
    assert out.get('validated') is False
    if out.get('trades', 0) > 0:
        assert 0 <= out['hit_rate'] <= 1
        assert 'note' in out


def test_walk_forward_short_history():
    out = walk_forward([1, 2, 3], TechnicalIndicators)
    assert out['available'] is False


def test_walk_forward_equity_metrics():
    rng = np.random.default_rng(42)
    closes = list(100 + np.cumsum(rng.normal(0.05, 1.2, 180)))
    out = walk_forward(closes, TechnicalIndicators, min_bars=30, horizon=1)
    if out.get('trades', 0) == 0:
        return
    assert 'equity_curve' in out
    assert len(out['equity_curve']) >= 2
    assert out['max_drawdown'] <= 0
    assert out['buy_hold_max_drawdown'] <= 0
    assert 'strategy_return' in out
    assert 'strategy_return_gross' in out
    assert 'buy_hold_return' in out
    assert 'buy_hold_sharpe' in out
    assert out['cost_bps'] == 10.0
    assert out['slippage_bps'] == 5.0
    assert out['round_trip_cost_bps'] == 30.0
    point = out['equity_curve'][0]
    assert 'equity' in point and 'buy_hold' in point and 'equity_gross' in point


def test_walk_forward_costs_reduce_return():
    rng = np.random.default_rng(7)
    closes = list(100 + np.cumsum(rng.normal(0.08, 0.9, 200)))
    free = walk_forward(
        closes, TechnicalIndicators, min_bars=30, horizon=1, cost_bps=0, slippage_bps=0
    )
    costly = walk_forward(
        closes, TechnicalIndicators, min_bars=30, horizon=1, cost_bps=10, slippage_bps=5
    )
    if free.get('trades', 0) == 0:
        return
    assert costly['strategy_return'] <= free['strategy_return']
    assert costly['strategy_return'] <= costly['strategy_return_gross']
    assert costly['round_trip_cost_bps'] == 30.0


def test_annualized_sharpe_positive_trend():
    rng = np.random.default_rng(0)
    rets = list(0.001 + rng.normal(0, 0.0002, 200))
    s = annualized_sharpe(rets, periods_per_year=8760, risk_free_rate=0.0)
    assert s is not None and s > 0
