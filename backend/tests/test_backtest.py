import numpy as np
from analysis.backtest import walk_forward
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
