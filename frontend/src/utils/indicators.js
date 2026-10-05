// Advanced Technical Indicators Calculations

export const IndicatorsEngine = {
  // MACD - Moving Average Convergence Divergence
  calculateMACD: (prices, shortPeriod = 12, longPeriod = 26, signalPeriod = 9) => {
    if (prices.length < longPeriod + signalPeriod) return null;

    const shortEMA = calculateEMA(prices, shortPeriod);
    const longEMA = calculateEMA(prices, longPeriod);
    // Align from the end — series lengths differ by construction
    const len = Math.min(shortEMA.length, longEMA.length);
    if (len < signalPeriod + 1) return null;
    const shortAligned = shortEMA.slice(-len);
    const longAligned = longEMA.slice(-len);
    const macdLine = shortAligned.map((s, i) => s - longAligned[i]);
    const signalLine = calculateEMA(macdLine, signalPeriod);
    const sigLen = Math.min(macdLine.length, signalLine.length);
    const macdTail = macdLine.slice(-sigLen);
    const signalTail = signalLine.slice(-sigLen);
    const histogram = macdTail.map((m, i) => m - signalTail[i]);
    const lastHist = histogram[histogram.length - 1];
    if (!Number.isFinite(lastHist)) return null;

    return {
      macd: macdTail[macdTail.length - 1],
      signal: signalTail[signalTail.length - 1],
      histogram: lastHist,
      trend: lastHist > 0 ? 'bullish' : 'bearish',
      strength: Math.abs(lastHist),
    };
  },

  // Bollinger Bands
  calculateBollingerBands: (prices, period = 20, stdDeviation = 2) => {
    if (prices.length < period) return null;

    const recentPrices = prices.slice(-period);
    const sma = recentPrices.reduce((a, b) => a + b) / period;
    const variance = recentPrices.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / period;
    const std = Math.sqrt(variance);

    return {
      middle: sma,
      upper: sma + std * stdDeviation,
      lower: sma - std * stdDeviation,
      bandwidth: (std * stdDeviation * 2) / sma * 100,
      position: (recentPrices[recentPrices.length - 1] - sma) / (std * stdDeviation),
    };
  },

  // RSI - Relative Strength Index
  calculateRSI: (prices, period = 14) => {
    if (prices.length < period + 1) return null;

    const changes = [];
    for (let i = 1; i < prices.length; i++) {
      changes.push(prices[i] - prices[i - 1]);
    }

    const gains = changes.filter(c => c > 0).reduce((a, b) => a + b, 0) / period;
    const losses = Math.abs(changes.filter(c => c < 0).reduce((a, b) => a + b, 0) / period);

    const rs = gains / losses;
    const rsi = 100 - (100 / (1 + rs));

    return {
      value: rsi,
      status: rsi > 70 ? 'overbought' : rsi < 30 ? 'oversold' : 'neutral',
      strength: Math.abs(rsi - 50) / 50,
    };
  },

  // Stochastic Oscillator
  calculateStochastic: (prices, period = 14, smoothK = 3, smoothD = 3) => {
    if (prices.length < period) return null;

    const recentPrices = prices.slice(-period);
    const highest = Math.max(...recentPrices);
    const lowest = Math.min(...recentPrices);
    const fastK = ((prices[prices.length - 1] - lowest) / (highest - lowest)) * 100;

    return {
      k: fastK,
      d: fastK, // Simplified - in production would smooth over periods
      status: fastK > 80 ? 'overbought' : fastK < 20 ? 'oversold' : 'neutral',
      momentum: fastK > 50 ? 'bullish' : 'bearish',
    };
  },

  // ATR - Average True Range
  calculateATR: (high, low, close, period = 14) => {
    if (close.length < period) return null;

    const trueRanges = [];
    for (let i = 1; i < close.length; i++) {
      const tr = Math.max(
        high[i] - low[i],
        Math.abs(high[i] - close[i - 1]),
        Math.abs(low[i] - close[i - 1])
      );
      trueRanges.push(tr);
    }

    const atr = trueRanges.slice(-period).reduce((a, b) => a + b, 0) / period;
    const atrPercent = (atr / close[close.length - 1]) * 100;

    return {
      atr,
      atrPercent,
      volatilityLevel: atrPercent > 3 ? 'high' : atrPercent > 1.5 ? 'medium' : 'low',
    };
  },

  // Volume Rate of Change
  calculateVROC: (volumes, period = 12) => {
    if (volumes.length < period + 1) return null;

    const currentVol = volumes[volumes.length - 1];
    const previousVol = volumes[volumes.length - 1 - period];
    const vroc = ((currentVol - previousVol) / previousVol) * 100;

    return {
      value: vroc,
      trend: vroc > 0 ? 'increasing' : 'decreasing',
      strength: Math.abs(vroc),
    };
  },

  // ADX - Average Directional Index (Trend Strength) — simplified
  calculateADX: (high, low, close, period = 14) => {
    if (close.length < period) return null;

    let upMove = 0, downMove = 0;
    if (high[high.length - 1] > high[high.length - 2]) {
      upMove = high[high.length - 1] - high[high.length - 2];
    }
    if (low[low.length - 2] > low[low.length - 1]) {
      downMove = low[low.length - 2] - low[low.length - 1];
    }

    const trendStrength = upMove > downMove ? 'strong_up' : downMove > upMove ? 'strong_down' : 'weak';

    return {
      trendStrength,
      diPlus: upMove,
      diMinus: downMove,
      adx: (upMove + downMove) / 2,
    };
  },

  /** SMA with state label */
  calculateSMA: (prices, period = 20) => {
    if (prices.length < period) return null;
    const slice = prices.slice(-period);
    const value = slice.reduce((a, b) => a + b, 0) / period;
    const price = prices[prices.length - 1];
    return {
      value,
      state: price > value ? 'bullish' : price < value ? 'bearish' : 'neutral',
      distancePct: ((price - value) / value) * 100,
    };
  },

  /** Single EMA value (last) */
  calculateEMAValue: (prices, period = 9) => {
    const series = calculateEMA(prices, period);
    if (!series?.length) return null;
    return series[series.length - 1];
  },

  /** Session-style VWAP approximation over available bars */
  calculateVWAP: (high, low, close, volume) => {
    if (!close?.length || close.length < 5) return null;
    let pv = 0;
    let vol = 0;
    for (let i = 0; i < close.length; i++) {
      const typical = (high[i] + low[i] + close[i]) / 3;
      const v = volume[i] || 0;
      pv += typical * v;
      vol += v;
    }
    if (vol <= 0) return null;
    const value = pv / vol;
    const price = close[close.length - 1];
    return {
      value,
      state: price > value ? 'bullish' : price < value ? 'bearish' : 'neutral',
    };
  },

  /** Rate of change momentum */
  calculateMomentum: (prices, period = 10) => {
    if (prices.length < period + 1) return null;
    const prev = prices[prices.length - 1 - period];
    if (!prev) return null;
    const value = ((prices[prices.length - 1] - prev) / prev) * 100;
    return {
      value,
      state: value > 0.3 ? 'bullish' : value < -0.3 ? 'bearish' : 'neutral',
    };
  },

  /** Volume spike vs SMA */
  calculateVolumeSpike: (volumes, period = 20) => {
    if (volumes.length < period + 1) return null;
    const avg = volumes.slice(-period - 1, -1).reduce((a, b) => a + b, 0) / period;
    if (avg <= 0) return null;
    const current = volumes[volumes.length - 1];
    const ratio = current / avg;
    return {
      ratio,
      spike: ratio >= 1.8,
      state: ratio >= 1.8 ? 'bullish' : ratio <= 0.5 ? 'bearish' : 'neutral',
    };
  },

  /** Trend strength from EMA slope + ADX proxy */
  calculateTrendStrength: (closes, highs, lows) => {
    if (closes.length < 30) return null;
    const ema9 = IndicatorsEngine.calculateEMAValue(closes, 9);
    const ema21 = IndicatorsEngine.calculateEMAValue(closes, 21);
    const adx = IndicatorsEngine.calculateADX(highs, lows, closes);
    if (ema9 == null || ema21 == null) return null;
    const sep = Math.abs(ema9 - ema21) / closes[closes.length - 1] * 100;
    const direction = ema9 > ema21 ? 'bullish' : 'bearish';
    const strength = sep > 1.2 ? 'strong' : sep > 0.4 ? 'moderate' : 'weak';
    return {
      direction,
      strength,
      separationPct: sep,
      adxProxy: adx?.adx ?? 0,
      state: strength === 'weak' ? 'neutral' : direction,
    };
  },
};

// Helper function - EMA calculation
function calculateEMA(prices, period) {
  if (prices.length < period) return prices;

  const ema = [];
  const multiplier = 2 / (period + 1);

  // Calculate SMA first
  const sma = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;
  ema.push(sma);

  for (let i = period; i < prices.length; i++) {
    const previousEMA = ema[ema.length - 1];
    const currentEMA = (prices[i] - previousEMA) * multiplier + previousEMA;
    ema.push(currentEMA);
  }

  return ema;
}

// Trading Signal Generator
export const SignalGenerator = {
  generateSignals: (price, indicators) => {
    const signals = [];

    // MACD Signal
    if (indicators.macd) {
      if (indicators.macd.histogram > 0 && indicators.macd.trend === 'bullish') {
        signals.push({ type: 'buy', strength: 'strong', source: 'MACD' });
      } else if (indicators.macd.histogram < 0 && indicators.macd.trend === 'bearish') {
        signals.push({ type: 'sell', strength: 'strong', source: 'MACD' });
      }
    }

    // RSI Signal
    if (indicators.rsi) {
      if (indicators.rsi.status === 'oversold') {
        signals.push({ type: 'buy', strength: 'medium', source: 'RSI' });
      } else if (indicators.rsi.status === 'overbought') {
        signals.push({ type: 'sell', strength: 'medium', source: 'RSI' });
      }
    }

    // Stochastic Signal
    if (indicators.stochastic) {
      if (indicators.stochastic.momentum === 'bullish') {
        signals.push({ type: 'buy', strength: 'weak', source: 'Stochastic' });
      }
    }

    // Bollinger Bands Signal
    if (indicators.bollinger) {
      if (indicators.bollinger.position < -2) {
        signals.push({ type: 'buy', strength: 'weak', source: 'Bollinger' });
      } else if (indicators.bollinger.position > 2) {
        signals.push({ type: 'sell', strength: 'weak', source: 'Bollinger' });
      }
    }

    return {
      signals,
      consensus: calculateConsensus(signals),
      confidence: signals.length > 0 ? (signals.length / 4) * 100 : 0,
    };
  },
};

function calculateConsensus(signals) {
  if (signals.length === 0) return 'neutral';
  const buys = signals.filter(s => s.type === 'buy').length;
  const sells = signals.filter(s => s.type === 'sell').length;
  return buys > sells ? 'bullish' : sells > buys ? 'bearish' : 'neutral';
}
