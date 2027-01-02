/**
 * Unified buy/sell signal engine — explainable rules for terminal UI.
 * Labels: COMPRA | VENTA | ESPERAR (mixed / insufficient).
 */

import { IndicatorsEngine } from './indicators';
import { formatDeskPrice } from './formatPrice';

const weight = { strong: 2, medium: 1.5, weak: 1 };

/**
 * Build full indicator pack from OHLCV series.
 */
export function computeIndicatorPack(candles) {
  if (!candles?.length) return null;
  const closes = candles.map((c) => c.y[3]);
  const highs = candles.map((c) => c.y[1]);
  const lows = candles.map((c) => c.y[2]);
  const volumes = candles.map((c) => c.v || 0);

  if (closes.length < 30) return null;

  return {
    closes,
    highs,
    lows,
    volumes,
    price: closes[closes.length - 1],
    rsi: IndicatorsEngine.calculateRSI(closes),
    macd: IndicatorsEngine.calculateMACD(closes),
    boll: IndicatorsEngine.calculateBollingerBands(closes),
    stoch: IndicatorsEngine.calculateStochastic(closes),
    atr: IndicatorsEngine.calculateATR(highs, lows, closes),
    sma: IndicatorsEngine.calculateSMA(closes, 20),
    ema9: IndicatorsEngine.calculateEMAValue(closes, 9),
    ema21: IndicatorsEngine.calculateEMAValue(closes, 21),
    vwap: IndicatorsEngine.calculateVWAP(highs, lows, closes, volumes),
    momentum: IndicatorsEngine.calculateMomentum(closes, 10),
    volSpike: IndicatorsEngine.calculateVolumeSpike(volumes, 20),
    trend: IndicatorsEngine.calculateTrendStrength(closes, highs, lows),
    vroc: IndicatorsEngine.calculateVROC(volumes),
  };
}

/**
 * Derive actionable trade signal with human-readable reasons.
 */
export function evaluateTradeSignal(pack, { changePct24h, treeValue } = {}) {
  if (!pack) {
    return {
      action: 'ESPERAR',
      tone: 'neutral',
      confidence: 0,
      mixed: false,
      insufficient: true,
      reasons: ['Insufficient data — serie OHLC demasiado corta para señales fiables.'],
      votes: { buy: 0, sell: 0, wait: 0 },
      updatedAt: Date.now(),
    };
  }

  const votes = [];
  const reasons = [];

  // RSI
  if (pack.rsi) {
    if (pack.rsi.status === 'oversold') {
      votes.push({ side: 'buy', w: weight.medium, src: 'RSI' });
      reasons.push(`RSI ${pack.rsi.value.toFixed(1)} en oversold → sesgo de COMPRA.`);
    } else if (pack.rsi.status === 'overbought') {
      votes.push({ side: 'sell', w: weight.medium, src: 'RSI' });
      reasons.push(`RSI ${pack.rsi.value.toFixed(1)} en overbought → sesgo de VENTA.`);
    } else {
      votes.push({ side: 'wait', w: 0.5, src: 'RSI' });
      reasons.push(`RSI ${pack.rsi.value.toFixed(1)} neutral (30–70).`);
    }
  }

  // MACD
  if (pack.macd) {
    if (pack.macd.trend === 'bullish') {
      votes.push({ side: 'buy', w: weight.strong, src: 'MACD' });
      reasons.push('MACD histograma positivo — momentum alcista.');
    } else {
      votes.push({ side: 'sell', w: weight.strong, src: 'MACD' });
      reasons.push('MACD histograma negativo — momentum bajista.');
    }
  }

  // EMA cross
  if (pack.ema9 != null && pack.ema21 != null) {
    if (pack.ema9 > pack.ema21) {
      votes.push({ side: 'buy', w: weight.medium, src: 'EMA' });
      reasons.push('EMA9 > EMA21 — tendencia corta alcista.');
    } else {
      votes.push({ side: 'sell', w: weight.medium, src: 'EMA' });
      reasons.push('EMA9 < EMA21 — tendencia corta bajista.');
    }
  }

  // SMA vs price
  if (pack.sma?.value != null) {
    if (pack.price > pack.sma.value) {
      votes.push({ side: 'buy', w: weight.weak, src: 'SMA' });
      reasons.push(`Precio sobre SMA20 (${formatDeskPrice(pack.sma.value)}).`);
    } else {
      votes.push({ side: 'sell', w: weight.weak, src: 'SMA' });
      reasons.push(`Precio bajo SMA20 (${formatDeskPrice(pack.sma.value)}).`);
    }
  }

  // Stochastic
  if (pack.stoch) {
    if (pack.stoch.status === 'oversold') {
      votes.push({ side: 'buy', w: weight.weak, src: 'Stoch' });
      reasons.push(`Stochastic %K ${pack.stoch.k.toFixed(0)} oversold.`);
    } else if (pack.stoch.status === 'overbought') {
      votes.push({ side: 'sell', w: weight.weak, src: 'Stoch' });
      reasons.push(`Stochastic %K ${pack.stoch.k.toFixed(0)} overbought.`);
    }
  }

  // Bollinger
  if (pack.boll) {
    if (pack.boll.position < -1.2) {
      votes.push({ side: 'buy', w: weight.weak, src: 'BB' });
      reasons.push('Precio cerca de banda inferior de Bollinger.');
    } else if (pack.boll.position > 1.2) {
      votes.push({ side: 'sell', w: weight.weak, src: 'BB' });
      reasons.push('Precio cerca de banda superior de Bollinger.');
    }
  }

  // VWAP
  if (pack.vwap?.value != null) {
    if (pack.price > pack.vwap.value) {
      votes.push({ side: 'buy', w: weight.weak, src: 'VWAP' });
      reasons.push('Precio sobre VWAP — compradores en control de sesión.');
    } else {
      votes.push({ side: 'sell', w: weight.weak, src: 'VWAP' });
      reasons.push('Precio bajo VWAP — vendedores en control de sesión.');
    }
  }

  // Momentum
  if (pack.momentum) {
    if (pack.momentum.state === 'bullish') {
      votes.push({ side: 'buy', w: weight.weak, src: 'MOM' });
      reasons.push(`Momentum +${pack.momentum.value.toFixed(2)}% (10 periodos).`);
    } else if (pack.momentum.state === 'bearish') {
      votes.push({ side: 'sell', w: weight.weak, src: 'MOM' });
      reasons.push(`Momentum ${pack.momentum.value.toFixed(2)}% (10 periodos).`);
    }
  }

  // Volume spike — confirms direction of recent move
  if (pack.volSpike?.spike && Number.isFinite(changePct24h)) {
    if (changePct24h > 0) {
      votes.push({ side: 'buy', w: weight.medium, src: 'VOL' });
      reasons.push(`Volume spike ×${pack.volSpike.ratio.toFixed(1)} con sesgo 24h alcista.`);
    } else if (changePct24h < 0) {
      votes.push({ side: 'sell', w: weight.medium, src: 'VOL' });
      reasons.push(`Volume spike ×${pack.volSpike.ratio.toFixed(1)} con sesgo 24h bajista.`);
    }
  }

  // ATR / volatility — dampen confidence when extreme
  let volPenalty = 0;
  if (pack.atr?.volatilityLevel === 'high') {
    volPenalty = 0.15;
    reasons.push(`Volatilidad alta (ATR ${pack.atr.atrPercent.toFixed(2)}%) — reducir tamaño / esperar confirmación.`);
  }

  // Tree node heat (optional)
  if (treeValue != null && treeValue > 0.85) {
    reasons.push('Nodo Tree en zona de anomalía (heat alto) — revisar correlaciones.');
  }

  let buyScore = 0;
  let sellScore = 0;
  votes.forEach((v) => {
    if (v.side === 'buy') buyScore += v.w;
    if (v.side === 'sell') sellScore += v.w;
  });

  const total = buyScore + sellScore || 1;
  const edge = Math.abs(buyScore - sellScore) / total;
  const mixed = edge < 0.2 && buyScore > 0 && sellScore > 0;

  let action = 'ESPERAR';
  let tone = 'neutral';
  if (!mixed) {
    if (buyScore > sellScore + 0.5) {
      action = 'COMPRA';
      tone = 'up';
    } else if (sellScore > buyScore + 0.5) {
      action = 'VENTA';
      tone = 'down';
    }
  } else {
    action = 'ESPERAR';
    tone = 'mixed';
    reasons.unshift('Señales mixtas — COMPRA y VENTA en conflicto; esperar confirmación.');
  }

  const confidence = Math.round(
    Math.min(95, Math.max(15, edge * 100 * (1 - volPenalty) + (votes.length > 4 ? 10 : 0)))
  );

  // Cap reasons for UI
  const topReasons = reasons.slice(0, 5);

  return {
    action,
    tone,
    confidence,
    mixed,
    insufficient: false,
    reasons: topReasons.length ? topReasons : ['Sin convicción clara — ESPERAR.'],
    votes: { buy: buyScore, sell: sellScore, wait: votes.filter((v) => v.side === 'wait').length },
    pack,
    updatedAt: Date.now(),
  };
}

/** Map action to chart annotation marker. */
export function signalToMarker(signal, candle) {
  if (!signal || !candle || signal.action === 'ESPERAR') return null;
  return {
    x: candle.x,
    y: candle.y[3],
    action: signal.action,
    confidence: signal.confidence,
  };
}
