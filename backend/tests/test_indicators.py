import numpy as np
from indicators.technical_indicators import TechnicalIndicators


def test_rsi_mixed_moves_in_range():
    rng = np.random.default_rng(1)
    # oscillating path → RSI not stuck at extremes forever
    prices = 100 + np.cumsum(rng.normal(0, 0.5, 80))
    rsi = TechnicalIndicators.calculate_rsi(prices, 14)
    assert len(rsi) == len(prices)
    last = float(rsi[-1])
    assert 0 <= last <= 100


def test_rsi_rising_is_high():
    prices = np.concatenate([np.full(20, 100.0), np.linspace(100, 130, 20)])
    rsi = TechnicalIndicators.calculate_rsi(prices, 14)
    assert float(rsi[-1]) > 60


def test_ema_tracks_uptrend():
    prices = np.linspace(10, 50, 50)
    ema = TechnicalIndicators.calculate_ema(prices, 9)
    assert float(ema[-1]) > float(ema[20])
    assert abs(float(ema[-1]) - prices[-1]) < 5


def test_macd_returns_three_series():
    prices = np.sin(np.linspace(0, 12, 80)) * 5 + 100
    macd, signal, hist = TechnicalIndicators.calculate_macd(prices)
    assert len(macd) == len(prices)
    assert len(signal) == len(prices)
    assert len(hist) == len(prices)


def test_bollinger_contains_price_band():
    prices = np.random.default_rng(0).normal(100, 1, 60)
    upper, mid, lower = TechnicalIndicators.calculate_bollinger_bands(prices, 20, 2)
    assert float(upper[-1]) >= float(mid[-1]) >= float(lower[-1])
