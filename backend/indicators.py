"""
Technical Indicators Module
Calculates RSI, EMA, Volume Flow, and other technical indicators
"""

import numpy as np
import pandas as pd

class TechnicalIndicators:
    """Calculate technical indicators for market analysis"""
    
    @staticmethod
    def calculate_rsi(prices, period=14):
        """
        Calculate Relative Strength Index (RSI)
        RSI = 100 - (100 / (1 + RS))
        where RS = Average Gain / Average Loss
        """
        if isinstance(prices, pd.Series):
            prices = prices.values
        elif not isinstance(prices, np.ndarray):
            prices = np.array(prices)
        
        if len(prices) < period:
            return np.full_like(prices, np.nan, dtype=float)
        
        # Calculate price changes
        deltas = np.diff(prices)
        
        # Separate gains and losses
        gains = np.where(deltas > 0, deltas, 0)
        losses = np.where(deltas < 0, -deltas, 0)
        
        # Calculate average gains and losses
        avg_gains = np.zeros_like(prices, dtype=float)
        avg_losses = np.zeros_like(prices, dtype=float)
        
        avg_gains[period] = np.mean(gains[:period])
        avg_losses[period] = np.mean(losses[:period])
        
        # Calculate smoothed average gains and losses
        for i in range(period + 1, len(prices)):
            avg_gains[i] = (avg_gains[i-1] * (period - 1) + gains[i-1]) / period
            avg_losses[i] = (avg_losses[i-1] * (period - 1) + losses[i-1]) / period
        
        # Calculate RS and RSI
        rs = np.zeros_like(prices, dtype=float)
        rsi = np.full_like(prices, np.nan, dtype=float)
        
        with np.errstate(divide='ignore', invalid='ignore'):
            rs = avg_gains / avg_losses
            rsi[period:] = 100 - (100 / (1 + rs[period:]))
        
        return rsi
    
    @staticmethod
    def calculate_ema(prices, period=12):
        """
        Calculate Exponential Moving Average (EMA)
        EMA = (Price - Previous EMA) * Multiplier + Previous EMA
        where Multiplier = 2 / (period + 1)
        """
        if isinstance(prices, pd.Series):
            prices = prices.values
        elif not isinstance(prices, np.ndarray):
            prices = np.array(prices)
        
        if len(prices) < period:
            return np.full_like(prices, np.nan, dtype=float)
        
        ema = np.zeros_like(prices, dtype=float)
        multiplier = 2 / (period + 1)
        
        # Initialize with SMA
        ema[:period] = np.mean(prices[:period])
        ema[period - 1] = np.mean(prices[:period])
        
        # Calculate EMA
        for i in range(period, len(prices)):
            ema[i] = (prices[i] - ema[i-1]) * multiplier + ema[i-1]
        
        return ema
    
    @staticmethod
    def calculate_macd(prices, fast=12, slow=26, signal=9):
        """
        Calculate MACD (Moving Average Convergence Divergence)
        MACD = EMA(12) - EMA(26)
        Signal = EMA(9) of MACD
        """
        ema_fast = TechnicalIndicators.calculate_ema(prices, fast)
        ema_slow = TechnicalIndicators.calculate_ema(prices, slow)
        
        macd = ema_fast - ema_slow
        signal_line = TechnicalIndicators.calculate_ema(macd, signal)
        histogram = macd - signal_line
        
        return macd, signal_line, histogram
    
    @staticmethod
    def calculate_bollinger_bands(prices, period=20, std_dev=2):
        """
        Calculate Bollinger Bands
        Middle = SMA
        Upper = SMA + (std_dev * Standard Deviation)
        Lower = SMA - (std_dev * Standard Deviation)
        """
        if isinstance(prices, pd.Series):
            prices = prices.values
        elif not isinstance(prices, np.ndarray):
            prices = np.array(prices)
        
        sma = np.convolve(prices, np.ones(period) / period, mode='valid')
        std = np.std(prices[:len(sma)])
        
        upper = sma + (std_dev * std)
        lower = sma - (std_dev * std)
        
        # Pad to match original length
        sma_padded = np.full_like(prices, np.nan, dtype=float)
        upper_padded = np.full_like(prices, np.nan, dtype=float)
        lower_padded = np.full_like(prices, np.nan, dtype=float)
        
        sma_padded[period-1:] = sma
        upper_padded[period-1:] = upper
        lower_padded[period-1:] = lower
        
        return upper_padded, sma_padded, lower_padded
    
    @staticmethod
    def calculate_volume_flow(prices, volumes):
        """
        Calculate Volume Flow Index (Money Flow)
        Positive Volume Flow = Sum of (Volume when Price Up)
        Negative Volume Flow = Sum of (Volume when Price Down)
        """
        if isinstance(prices, pd.Series):
            prices = prices.values
        if isinstance(volumes, pd.Series):
            volumes = volumes.values
        
        prices = np.array(prices)
        volumes = np.array(volumes)
        
        price_changes = np.diff(prices)
        positive_flow = np.zeros_like(prices, dtype=float)
        negative_flow = np.zeros_like(prices, dtype=float)
        
        for i in range(1, len(prices)):
            if price_changes[i-1] > 0:
                positive_flow[i] = volumes[i]
            elif price_changes[i-1] < 0:
                negative_flow[i] = volumes[i]
        
        # Calculate cumulative flows
        cum_positive = np.cumsum(positive_flow)
        cum_negative = np.cumsum(negative_flow)
        
        return cum_positive, cum_negative
    
    @staticmethod
    def calculate_atr(high, low, close, period=14):
        """
        Calculate Average True Range (ATR)
        Used to measure market volatility
        """
        high = np.array(high)
        low = np.array(low)
        close = np.array(close)
        
        # Calculate True Range
        tr1 = high - low
        tr2 = np.abs(high - np.roll(close, 1))
        tr3 = np.abs(low - np.roll(close, 1))
        
        tr = np.maximum(tr1, np.maximum(tr2, tr3))
        
        # Calculate ATR
        atr = np.zeros_like(close, dtype=float)
        atr[period-1] = np.mean(tr[:period])
        
        for i in range(period, len(close)):
            atr[i] = (atr[i-1] * (period - 1) + tr[i]) / period
        
        return atr
