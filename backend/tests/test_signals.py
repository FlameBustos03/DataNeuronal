import numpy as np
from analysis.signals import build_asset_signal, pearson_correlation
from indicators.technical_indicators import TechnicalIndicators


class _Ind(TechnicalIndicators):
    pass


def test_pearson_identical_is_one():
    a = list(range(20))
    assert abs(pearson_correlation(a, a) - 1.0) < 1e-9


def test_pearson_short_returns_none():
    assert pearson_correlation([1, 2, 3], [3, 2, 1]) is None


def test_signal_oversold_prefers_compra():
    # Sharp drop then flat → low RSI
    closes = list(np.linspace(100, 60, 40))
    sig = build_asset_signal('TEST', closes, None, _Ind)
    assert sig['action'] in ('COMPRA', 'ESPERAR')
    assert sig['validated'] is False
    assert any('RSI' in r or 'rsi' in r.lower() for r in sig['reasons'])


def test_signal_insufficient_data():
    sig = build_asset_signal('X', [1, 2, 3], None, _Ind)
    assert sig['action'] == 'ESPERAR'
    assert 'insuficientes' in sig['reasons'][0].lower() or 'insuficientes' in ''.join(sig['reasons']).lower()


def test_yahoo_signal_stays_delayed():
    from analysis.signals import build_signals_bundle

    closes = list(np.linspace(100, 110, 30))
    payload = build_signals_bundle(
        {'WTI': {'source': 'yahoo', 'closes': closes, 'price': 80.87}},
        _Ind,
    )
    assert payload['data_source'] == 'delayed'
    assert payload['signals']['WTI']['data_source'] == 'delayed'
