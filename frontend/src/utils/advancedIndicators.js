/**
 * QuantBoard — Advanced Indicators Pack
 * Honest implementations from OHLC candles. Visual-first outputs for
 * Apex annotations + panel tiles. Models documented inline where approximate.
 *
 * Candle shape: { x: timestamp, y: [o,h,l,c], v?: volume }
 */

import { formatDeskPrice } from './formatPrice';

const FIB_RETRACE = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const FIB_EXT = [1.272, 1.618, 2.618];

/** ApexCharts crashes if annotation.label is missing or undefined. */
const QUIET_LABEL = {
  text: ' ',
  borderColor: 'transparent',
  style: {
    color: 'transparent',
    background: 'transparent',
    fontSize: '0px',
  },
};

function finite(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

function withQuietLabel(ann) {
  if (!ann || typeof ann !== 'object') return null;
  const text = ann.label?.text;
  if (text != null && String(text).trim()) return ann;
  return { ...ann, label: QUIET_LABEL };
}

function ohlc(c) {
  return { o: c.y[0], h: c.y[1], l: c.y[2], c: c.y[3], t: c.x, v: c.v || 0 };
}

function closes(candles) {
  return candles.map((c) => c.y[3]);
}

function ema(series, period) {
  if (series.length < period) return [];
  const k = 2 / (period + 1);
  const out = new Array(series.length).fill(null);
  let prev = series.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < series.length; i++) {
    prev = series[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function rsi(series, period = 14) {
  if (series.length < period + 1) return [];
  const out = new Array(series.length).fill(null);
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = series[i] - series[i - 1];
    if (d >= 0) gains += d;
    else losses -= d;
  }
  let avgG = gains / period;
  let avgL = losses / period;
  out[period] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  for (let i = period + 1; i < series.length; i++) {
    const d = series[i] - series[i - 1];
    avgG = (avgG * (period - 1) + Math.max(d, 0)) / period;
    avgL = (avgL * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

/** Last Wilder RSI from OHLC candles. Null if the series is too short. */
export function lastRsi(candles, period = 14) {
  if (!candles?.length) return null;
  const arr = rsi(closes(candles), period);
  for (let i = arr.length - 1; i >= 0; i -= 1) {
    if (arr[i] != null && Number.isFinite(arr[i])) return arr[i];
  }
  return null;
}

/** Pivot swings: local extremes over `left/right` bars. */
export function findSwings(candles, left = 3, right = 3) {
  const highs = [];
  const lows = [];
  for (let i = left; i < candles.length - right; i++) {
    const h = candles[i].y[1];
    const l = candles[i].y[2];
    let isH = true;
    let isL = true;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      if (candles[j].y[1] >= h) isH = false;
      if (candles[j].y[2] <= l) isL = false;
    }
    if (isH) highs.push({ i, price: h, t: candles[i].x });
    if (isL) lows.push({ i, price: l, t: candles[i].x });
  }
  return { highs, lows };
}

function lastTwoSwings(candles) {
  const { highs, lows } = findSwings(candles);
  if (!highs.length || !lows.length) return null;
  const lastH = highs[highs.length - 1];
  const lastL = lows[lows.length - 1];
  if (lastL.i < lastH.i) {
    // uptrend swing low → high
    return { type: 'up', from: lastL, to: lastH };
  }
  return { type: 'down', from: lastH, to: lastL };
}

// ─── FIBONACCI ─────────────────────────────────────────────
export function calcFibonacci(candles) {
  const swing = lastTwoSwings(candles);
  if (!swing) {
    return {
      id: 'fibonacci',
      bias: 'neutral',
      label: 'Fibonacci',
      summary: 'Insufficient swings for Fib levels',
      tip: 'If the market pulls back, where might the trend continue?',
      levels: [],
      extensions: [],
      confluence: [],
      apexYaxis: [],
    };
  }
  const a = swing.from.price;
  const b = swing.to.price;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  const span = hi - lo;
  const retraceLevels = FIB_RETRACE.map((r) => ({
    ratio: r,
    price: swing.type === 'up' ? hi - span * r : lo + span * r,
    key: r === 0 ? (swing.type === 'up' ? '0% High' : '0% Low') : r === 1 ? (swing.type === 'up' ? '100% Low' : '100% High') : `${(r * 100).toFixed(1)}%`,
    golden: r === 0.618,
    customary: r === 0.5,
  }));
  const extensions = FIB_EXT.map((r) => ({
    ratio: r,
    price: swing.type === 'up' ? hi + span * (r - 1) : lo - span * (r - 1),
    key: `${(r * 100).toFixed(1)}%`,
  }));

  const last = candles[candles.length - 1].y[3];
  const near = retraceLevels
    .filter((lv) => lv.ratio > 0 && lv.ratio < 1)
    .map((lv) => ({ ...lv, dist: Math.abs(last - lv.price) / span }))
    .sort((x, y) => x.dist - y.dist)[0];

  let bias = 'neutral';
  if (near && near.dist < 0.04) {
    bias = swing.type === 'up' ? 'bullish' : 'bearish';
  }

  const apexYaxis = [
    ...retraceLevels.map((lv) => ({
      y: lv.price,
      borderColor: lv.golden ? '#2962FF' : lv.customary ? '#FF9800' : 'rgba(120,123,134,0.55)',
      strokeDashArray: lv.golden ? 0 : 4,
      label: {
        text: `Fib ${lv.key}`,
        style: {
          color: '#D1D4DC',
          background: lv.golden ? 'rgba(41,98,255,0.25)' : 'rgba(30,34,45,0.9)',
          fontSize: '9px',
        },
      },
    })),
    ...extensions.slice(0, 2).map((lv) => ({
      y: lv.price,
      borderColor: 'rgba(38,166,154,0.55)',
      strokeDashArray: 6,
      label: {
        text: `Ext ${lv.key}`,
        style: { color: '#26A69A', background: 'rgba(38,166,154,0.12)', fontSize: '9px' },
      },
    })),
  ];

  return {
    id: 'fibonacci',
    bias,
    label: 'Fibonacci',
    summary:
      near && near.dist < 0.05
        ? `Price near Fib ${near.key} — pullback zone`
        : `Swing ${swing.type} mapped · waiting for pullback`,
    tip: 'If the market pulls back, where might the trend continue?',
    facts: [
      '61.8% = Golden Ratio (~1.618)',
      '50% included by market habit',
      'Fib is a zone, not magic',
      'Pros combine with S/R + structure',
    ],
    swing,
    levels: retraceLevels,
    extensions,
    nearLevel: near,
    apexYaxis,
    score: near && near.dist < 0.04 ? (bias === 'bullish' ? 1 : -1) : 0,
  };
}

// ─── SUPPORT / RESISTANCE ──────────────────────────────────
export function calcSupportResistance(candles, lookback = 60) {
  const slice = candles.slice(-lookback);
  const { highs, lows } = findSwings(slice, 2, 2);
  const zones = [];
  const cluster = (swings, kind) => {
    swings.forEach((s) => {
      const existing = zones.find((z) => Math.abs(z.mid - s.price) / s.price < 0.004);
      if (existing) {
        existing.touches += 1;
        existing.mid = (existing.mid * (existing.touches - 1) + s.price) / existing.touches;
      } else {
        zones.push({
          mid: s.price,
          kind,
          touches: 1,
          lo: s.price * 0.998,
          hi: s.price * 1.002,
        });
      }
    });
  };
  cluster(highs, 'resistance');
  cluster(lows, 'support');
  zones.sort((a, b) => b.touches - a.touches);
  const top = zones.slice(0, 6);
  const last = candles[candles.length - 1]?.y[3];
  const near = top
    .map((z) => ({ ...z, dist: Math.abs(last - z.mid) / last }))
    .sort((a, b) => a.dist - b.dist)[0];
  let bias = 'neutral';
  if (near && near.dist < 0.006) {
    bias = near.kind === 'support' ? 'bullish' : 'bearish';
  }
  return {
    id: 'sr',
    bias,
    label: 'Support & Resistance',
    summary: near ? `Near ${near.kind} · ${near.touches} touches` : 'No strong zones',
    tip: 'Zones beat single-pixel lines — count the touches.',
    zones: top,
    apexYaxis: top.map((z) => ({
      y: z.lo,
      y2: z.hi,
      borderColor: z.kind === 'support' ? 'rgba(38,166,154,0.5)' : 'rgba(239,83,80,0.5)',
      fillColor: z.kind === 'support' ? 'rgba(38,166,154,0.12)' : 'rgba(239,83,80,0.12)',
      label: {
        text: `${z.kind === 'support' ? 'S' : 'R'} ×${z.touches}`,
        style: { fontSize: '9px', color: '#D1D4DC', background: '#1E222D' },
      },
    })),
    score: near && near.dist < 0.006 ? (bias === 'bullish' ? 1 : -1) : 0,
  };
}

export function calcDynamicSR(candles) {
  const c = closes(candles);
  const e20 = ema(c, 20);
  const e50 = ema(c, 50);
  const last = c[c.length - 1];
  const d20 = e20[e20.length - 1];
  const d50 = e50[e50.length - 1];
  let bias = 'neutral';
  if (d20 && d50) {
    if (last > d20 && d20 > d50) bias = 'bullish';
    else if (last < d20 && d20 < d50) bias = 'bearish';
  }
  return {
    id: 'dynamic_sr',
    bias,
    label: 'Dynamic S/R',
    summary: d20 ? `EMA20 ${formatDeskPrice(d20)} · EMA50 ${d50 != null ? formatDeskPrice(d50) : '—'}` : 'Need more bars',
    tip: 'Moving structure — dynamic floors/ceilings follow price.',
    ema20: d20,
    ema50: d50,
    apexYaxis: [d20, d50].filter(Boolean).map((y, i) => ({
      y,
      borderColor: i === 0 ? '#2962FF' : '#5B8CFF',
      strokeDashArray: 3,
      label: { text: i === 0 ? 'EMA20' : 'EMA50', style: { fontSize: '9px', background: '#1E222D', color: '#D1D4DC' } },
    })),
    score: bias === 'bullish' ? 1 : bias === 'bearish' ? -1 : 0,
  };
}

// ─── BREAKOUT ──────────────────────────────────────────────
export function calcBreakout(candles, lookback = 24) {
  if (candles.length < lookback + 5) {
    return {
      id: 'breakout',
      bias: 'neutral',
      label: 'Breakout',
      summary: 'Need more bars for range detect',
      patterns: [],
      apexXaxis: [],
      apexYaxis: [],
      score: 0,
    };
  }
  const window = candles.slice(-lookback - 3, -3);
  const hi = Math.max(...window.map((c) => c.y[1]));
  const lo = Math.min(...window.map((c) => c.y[2]));
  const range = hi - lo;
  const midVol =
    window.reduce((s, c) => s + (c.v || 0), 0) / Math.max(1, window.length);
  const last = ohlc(candles[candles.length - 1]);
  const prev = ohlc(candles[candles.length - 2]);
  const compressed = range / ((hi + lo) / 2) < 0.035;

  let pattern = 'Rectangle / Range';
  const first = window[0].y[3];
  const lastW = window[window.length - 1].y[3];
  if (compressed && lastW > first * 1.005) pattern = 'Ascending triangle bias';
  else if (compressed && lastW < first * 0.995) pattern = 'Descending triangle bias';
  else if (compressed) pattern = 'Rectangle / Range';

  let event = null;
  let fakeout = false;
  let bias = 'neutral';
  if (last.c > hi && prev.c <= hi) {
    event = 'Breakout ↑';
    bias = 'bullish';
    if ((last.v || 0) < midVol * 0.7) fakeout = true;
  } else if (last.c < lo && prev.c >= lo) {
    event = 'Breakdown ↓';
    bias = 'bearish';
    if ((last.v || 0) < midVol * 0.7) fakeout = true;
  } else if (last.c > hi * 0.998 && last.c < hi * 1.008 && candles.slice(-6).some((c) => c.y[3] > hi)) {
    event = 'Retest resistance→support';
    bias = 'bullish';
  } else if (last.c < lo * 1.002 && last.c > lo * 0.992 && candles.slice(-6).some((c) => c.y[3] < lo)) {
    event = 'Retest support→resistance';
    bias = 'bearish';
  }

  const x0 = window[0].x;
  const x1 = window[window.length - 1].x;

  return {
    id: 'breakout',
    bias: fakeout ? 'neutral' : bias,
    label: 'Breakout',
    summary: fakeout
      ? `⚠️ Fakeout risk — ${event}`
      : event || (compressed ? `Consolidating · ${pattern}` : `Range mapped · ${pattern}`),
    tip: 'Biggest risk is the false breakout — wait for close + volume.',
    pattern,
    event,
    fakeout,
    range: { hi, lo },
    entryModes: ['immediate', 'retest'],
    apexYaxis: [
      {
        y: lo,
        y2: hi,
        borderColor: 'rgba(41,98,255,0.35)',
        fillColor: 'rgba(41,98,255,0.08)',
        label: QUIET_LABEL,
      },
    ],
    apexXaxis: [
      {
        x: x0,
        x2: x1,
        fillColor: 'rgba(41,98,255,0.04)',
        borderColor: 'transparent',
      },
    ],
    patterns: [pattern, event, fakeout ? 'Fakeout flag' : null].filter(Boolean),
    score: fakeout ? 0 : bias === 'bullish' ? 1 : bias === 'bearish' ? -1 : 0,
  };
}

// ─── CANDLESTICK PATTERNS ──────────────────────────────────
export function calcCandlestickPatterns(candles) {
  const markers = [];
  const n = candles.length;
  for (let i = 1; i < n; i++) {
    const cur = ohlc(candles[i]);
    const prev = ohlc(candles[i - 1]);
    const body = Math.abs(cur.c - cur.o);
    const range = cur.h - cur.l || 1e-9;
    const upper = cur.h - Math.max(cur.o, cur.c);
    const lower = Math.min(cur.o, cur.c) - cur.l;

    let name = null;
    let bias = 'neutral';
    if (body / range < 0.12) {
      name = 'Doji';
    } else if (cur.c > cur.o && prev.c < prev.o && cur.o <= prev.c && cur.c >= prev.o) {
      name = 'Bull Engulfing';
      bias = 'bullish';
    } else if (cur.c < cur.o && prev.c > prev.o && cur.o >= prev.c && cur.c <= prev.o) {
      name = 'Bear Engulfing';
      bias = 'bearish';
    } else if (lower > body * 2 && upper < body * 0.4 && cur.c > cur.o) {
      name = 'Hammer';
      bias = 'bullish';
    } else if (upper > body * 2 && lower < body * 0.4 && cur.c < cur.o) {
      name = 'Shooting Star';
      bias = 'bearish';
    } else if (lower > body * 1.5 && upper < body && body / range < 0.35) {
      name = 'Pin Bar';
      bias = cur.c >= cur.o ? 'bullish' : 'bearish';
    }
    if (name) {
      markers.push({
        x: cur.t,
        y: bias === 'bearish' ? cur.h : cur.l,
        name,
        bias,
      });
    }
  }
  const last = markers[markers.length - 1];
  return {
    id: 'candlestick',
    bias: last?.bias || 'neutral',
    label: 'Candlestick',
    summary: last ? `${last.name} on last signals` : 'No key pattern recently',
    tip: 'Engulfing / pin / doji — confirmation, not prophecy.',
    markers: markers.slice(-12),
    apexPoints: markers.slice(-3).map((m, i, arr) => ({
      x: m.x,
      y: m.y,
      marker: {
        size: 4,
        fillColor: m.bias === 'bullish' ? '#26A69A' : m.bias === 'bearish' ? '#EF5350' : '#FF9800',
        strokeColor: '#131722',
        strokeWidth: 1,
      },
      label:
        i === arr.length - 1
          ? {
              text: m.name === 'Bull Engulfing' ? 'Engulf ↑' : m.name === 'Bear Engulfing' ? 'Engulf ↓' : m.name,
              offsetY: -6,
              borderColor: '#1E222D',
              style: { fontSize: '9px', background: '#1E222D', color: '#D1D4DC' },
            }
          : QUIET_LABEL,
    })),
    score: last?.bias === 'bullish' ? 1 : last?.bias === 'bearish' ? -1 : 0,
  };
}

// ─── FVG ───────────────────────────────────────────────────
export function calcFVG(candles) {
  const gaps = [];
  for (let i = 2; i < candles.length; i++) {
    const a = ohlc(candles[i - 2]);
    const c = ohlc(candles[i]);
    // Bullish FVG: candle[i-2].high < candle[i].low
    if (a.h < c.l) {
      gaps.push({
        type: 'bullish',
        lo: a.h,
        hi: c.l,
        t0: candles[i - 2].x,
        t1: candles[i].x,
        filled: candles.slice(i).some((k) => k.y[2] <= a.h),
      });
    }
    if (a.l > c.h) {
      gaps.push({
        type: 'bearish',
        lo: c.h,
        hi: a.l,
        t0: candles[i - 2].x,
        t1: candles[i].x,
        filled: candles.slice(i).some((k) => k.y[1] >= a.l),
      });
    }
  }
  const open = gaps.filter((g) => !g.filled).slice(-4);
  const last = open[open.length - 1];
  return {
    id: 'fvg',
    bias: last ? (last.type === 'bullish' ? 'bullish' : 'bearish') : 'neutral',
    label: 'Fair Value Gap',
    summary: last
      ? `${last.type} FVG ${last.filled ? 'filled' : 'unfilled'}`
      : 'No open imbalance',
    tip: 'Imbalance boxes — price often revisits to fill.',
    gaps: open,
    apexYaxis: open.map((g) => ({
      y: g.lo,
      y2: g.hi,
      borderColor: g.type === 'bullish' ? 'rgba(38,166,154,0.5)' : 'rgba(239,83,80,0.5)',
      fillColor: g.type === 'bullish' ? 'rgba(38,166,154,0.15)' : 'rgba(239,83,80,0.15)',
      label: {
        text: `FVG ${g.type}`,
        style: { fontSize: '9px', background: '#1E222D', color: '#D1D4DC' },
      },
    })),
    score: last && !last.filled ? (last.type === 'bullish' ? 1 : -1) : 0,
  };
}

// ─── HEIKIN ASHI ───────────────────────────────────────────
export function calcHeikinAshi(candles) {
  const ha = [];
  let prev = null;
  candles.forEach((c) => {
    const o = c.y[0];
    const h = c.y[1];
    const l = c.y[2];
    const cl = c.y[3];
    const haClose = (o + h + l + cl) / 4;
    const haOpen = prev ? (prev.o + prev.c) / 2 : (o + cl) / 2;
    const bar = {
      x: c.x,
      y: [haOpen, Math.max(h, haOpen, haClose), Math.min(l, haOpen, haClose), haClose],
      o: haOpen,
      c: haClose,
    };
    ha.push(bar);
    prev = bar;
  });
  const streak = (() => {
    let s = 0;
    for (let i = ha.length - 1; i >= 0; i--) {
      const up = ha[i].c >= ha[i].o;
      if (i === ha.length - 1) {
        s = up ? 1 : -1;
        continue;
      }
      if ((s > 0 && up) || (s < 0 && !up)) s += s > 0 ? 1 : -1;
      else break;
    }
    return s;
  })();
  return {
    id: 'heikin_ashi',
    bias: streak > 0 ? 'bullish' : streak < 0 ? 'bearish' : 'neutral',
    label: 'Heikin Ashi',
    summary: `HA streak ${Math.abs(streak)} ${streak > 0 ? 'up' : 'down'}`,
    tip: 'Smoothed candles — trend clarity, lag on reversals.',
    series: ha,
    score: streak > 2 ? 1 : streak < -2 ? -1 : 0,
  };
}

// ─── RENKO (brick panel) ───────────────────────────────────
export function calcRenko(candles, brickPct = 0.004) {
  if (!candles.length) {
    return { id: 'renko', bias: 'neutral', label: 'Renko', summary: 'No data', bricks: [], score: 0 };
  }
  const brickSize = candles[candles.length - 1].y[3] * brickPct;
  const bricks = [];
  let level = candles[0].y[3];
  candles.forEach((c) => {
    const price = c.y[3];
    while (price >= level + brickSize) {
      const from = level;
      level += brickSize;
      bricks.push({ from, to: level, dir: 1, t: c.x });
    }
    while (price <= level - brickSize) {
      const from = level;
      level -= brickSize;
      bricks.push({ from, to: level, dir: -1, t: c.x });
    }
  });
  const last = bricks[bricks.length - 1];
  return {
    id: 'renko',
    bias: last?.dir === 1 ? 'bullish' : last?.dir === -1 ? 'bearish' : 'neutral',
    label: 'Renko',
    summary: last ? `Last brick ${last.dir > 0 ? '▲' : '▼'} · size ~${formatDeskPrice(brickSize)}` : 'Building bricks…',
    tip: 'Noise filtered — direction changes only on brick flips.',
    bricks: bricks.slice(-40),
    brickSize,
    score: last?.dir === 1 ? 1 : last?.dir === -1 ? -1 : 0,
  };
}

// ─── MOMENTUM ──────────────────────────────────────────────
export function calcMomentum(candles, period = 10) {
  const c = closes(candles);
  const mom = c.map((v, i) => (i >= period ? ((v - c[i - period]) / c[i - period]) * 100 : null));
  const last = mom[mom.length - 1];
  let bias = 'neutral';
  if (last > 1) bias = 'bullish';
  else if (last < -1) bias = 'bearish';
  return {
    id: 'momentum',
    bias,
    label: 'Momentum',
    summary: last == null ? 'Warming up' : `ROC(${period}) ${last >= 0 ? '+' : ''}${last.toFixed(2)}%`,
    tip: 'Rate of change — regime of thrust, not entry alone.',
    histogram: mom.slice(-40),
    score: bias === 'bullish' ? 1 : bias === 'bearish' ? -1 : 0,
  };
}

// ─── DIVERGENCE ────────────────────────────────────────────
export function calcDivergence(candles) {
  const c = closes(candles);
  const r = rsi(c, 14);
  if (c.length < 40) {
    return { id: 'divergence', bias: 'neutral', label: 'Divergence', summary: 'Need more bars', score: 0 };
  }
  const { highs, lows } = findSwings(candles, 3, 3);
  let found = null;
  if (highs.length >= 2) {
    const a = highs[highs.length - 2];
    const b = highs[highs.length - 1];
    if (b.price > a.price && r[b.i] != null && r[a.i] != null && r[b.i] < r[a.i]) {
      found = { type: 'regular bearish', bias: 'bearish' };
    }
    if (b.price < a.price && r[b.i] != null && r[a.i] != null && r[b.i] > r[a.i]) {
      found = { type: 'hidden bullish', bias: 'bullish' };
    }
  }
  if (lows.length >= 2 && !found) {
    const a = lows[lows.length - 2];
    const b = lows[lows.length - 1];
    if (b.price < a.price && r[b.i] != null && r[a.i] != null && r[b.i] > r[a.i]) {
      found = { type: 'regular bullish', bias: 'bullish' };
    }
    if (b.price > a.price && r[b.i] != null && r[a.i] != null && r[b.i] < r[a.i]) {
      found = { type: 'hidden bearish', bias: 'bearish' };
    }
  }
  return {
    id: 'divergence',
    bias: found?.bias || 'neutral',
    label: 'Divergence',
    summary: found ? `${found.type} (RSI vs price)` : 'No clear RSI divergence',
    tip: 'Regular = reversal hint · Hidden = trend continuation.',
    found,
    score: found?.bias === 'bullish' ? 1 : found?.bias === 'bearish' ? -1 : 0,
  };
}

// ─── CHoCH ─────────────────────────────────────────────────
export function calcCHoCH(candles) {
  const { highs, lows } = findSwings(candles, 2, 2);
  if (highs.length < 2 || lows.length < 2) {
    return { id: 'choch', bias: 'neutral', label: 'CHoCH', summary: 'Building structure', score: 0, apexPoints: [] };
  }
  const h1 = highs[highs.length - 2];
  const h2 = highs[highs.length - 1];
  const l1 = lows[lows.length - 2];
  const l2 = lows[lows.length - 1];
  const last = candles[candles.length - 1].y[3];
  let event = null;
  let bias = 'neutral';
  // Bullish CHoCH: was making LH/LL then breaks last lower-high
  if (h2.price < h1.price && l2.price < l1.price && last > h2.price) {
    event = 'Bullish CHoCH — broke last lower high';
    bias = 'bullish';
  }
  if (h2.price > h1.price && l2.price > l1.price && last < l2.price) {
    event = 'Bearish CHoCH — broke last higher low';
    bias = 'bearish';
  }
  return {
    id: 'choch',
    bias,
    label: 'CHoCH',
    summary: event || 'Structure intact — no character change',
    tip: 'Change of Character = first crack in the trend structure.',
    event,
    apexPoints: event
      ? [
          {
            x: candles[candles.length - 1].x,
            y: last,
            marker: { size: 6, fillColor: bias === 'bullish' ? '#26A69A' : '#EF5350', strokeColor: '#fff' },
            label: { text: 'CHoCH', style: { fontSize: '9px', background: '#1E222D', color: '#D1D4DC' } },
          },
        ]
      : [],
    score: bias === 'bullish' ? 1 : bias === 'bearish' ? -1 : 0,
  };
}

// ─── GANN ANGLE (fan from swing) ───────────────────────────
export function calcGann(candles) {
  const swing = lastTwoSwings(candles);
  if (!swing) {
    return { id: 'gann', bias: 'neutral', label: 'Gann Angle', summary: 'Need swing', apexYaxis: [], score: 0 };
  }
  const origin = swing.from.price;
  const bars = Math.max(1, swing.to.i - swing.from.i);
  const unit = Math.abs(swing.to.price - swing.from.price) / bars;
  // Classic 1x1 and 2x1 / 1x2 approximations as horizontal projections from last bar distance
  const dist = candles.length - 1 - swing.from.i;
  const angles = [
    { name: '1x1', mult: 1 },
    { name: '2x1', mult: 2 },
    { name: '1x2', mult: 0.5 },
  ].map((a) => ({
    name: a.name,
    price: swing.type === 'up' ? origin + unit * a.mult * dist : origin - unit * a.mult * dist,
  }));
  const last = candles[candles.length - 1].y[3];
  const near = angles.map((a) => ({ ...a, d: Math.abs(last - a.price) })).sort((x, y) => x.d - y.d)[0];
  return {
    id: 'gann',
    bias: near && near.d / last < 0.008 ? (swing.type === 'up' ? 'bullish' : 'bearish') : 'neutral',
    label: 'Gann Angle',
    summary: `Fan from swing · nearest ${near?.name || '—'}`,
    tip: 'Geometric time/price angles — approximate overlay model.',
    angles,
    model: 'Approximate Gann fan from last swing using bar-unit slope (not geometric charting paper).',
    apexYaxis: angles.map((a) => ({
      y: a.price,
      borderColor: 'rgba(255,152,0,0.55)',
      strokeDashArray: 5,
      label: { text: `Gann ${a.name}`, style: { fontSize: '9px', background: '#1E222D', color: '#FF9800' } },
    })),
    score: 0,
  };
}

// ─── ELLIOTT WAVE (heuristic) ──────────────────────────────
export function calcElliott(candles) {
  const { highs, lows } = findSwings(candles, 2, 2);
  const points = [...highs.map((h) => ({ ...h, k: 'H' })), ...lows.map((l) => ({ ...l, k: 'L' }))]
    .sort((a, b) => a.i - b.i)
    .slice(-6);
  let label = 'Corrective bias';
  let confidence = 'low';
  let bias = 'neutral';
  if (points.length >= 5) {
    label = 'Impulse structure (probable)';
    confidence = 'medium';
    const last = points[points.length - 1];
    bias = last.k === 'H' ? 'bullish' : 'bearish';
  }
  return {
    id: 'elliott',
    bias,
    label: 'Elliott Wave',
    summary: `${label} · confidence ${confidence}`,
    tip: 'Labelling is probabilistic — never sole entry reason.',
    confidence,
    points,
    model: 'Heuristic swing sequencing (not full Elliott engine). Confidence capped.',
    apexPoints: points.slice(-5).map((p, idx) => ({
      x: p.t,
      y: p.price,
      marker: { size: 4, fillColor: '#5B8CFF', strokeColor: '#fff' },
      label: { text: `${idx + 1}`, style: { fontSize: '9px', background: '#1E222D', color: '#5B8CFF' } },
    })),
    score: confidence === 'medium' ? (bias === 'bullish' ? 1 : -1) : 0,
  };
}

// ─── HARMONIC (Gartley-ish XA/AB/BC/CD ratios) ─────────────
export function calcHarmonic(candles) {
  const { highs, lows } = findSwings(candles, 2, 2);
  const pts = [...highs, ...lows].sort((a, b) => a.i - b.i);
  if (pts.length < 5) {
    return {
      id: 'harmonic',
      bias: 'neutral',
      label: 'Harmonic Patterns',
      summary: 'Need 5 swings (XABCD)',
      tip: 'Gartley/Bat/Butterfly/Crab — ratio dependent.',
      score: 0,
    };
  }
  const X = pts[pts.length - 5];
  const A = pts[pts.length - 4];
  const B = pts[pts.length - 3];
  const C = pts[pts.length - 2];
  const D = pts[pts.length - 1];
  const xa = Math.abs(A.price - X.price) || 1;
  const ab = Math.abs(B.price - A.price) / xa;
  const ad = Math.abs(D.price - A.price) / xa;
  let pattern = null;
  if (ab > 0.55 && ab < 0.7 && ad > 0.7 && ad < 0.9) pattern = 'Gartley-like';
  else if (ab > 0.35 && ab < 0.55 && ad > 0.8 && ad < 1.05) pattern = 'Bat-like';
  else if (ab > 0.7 && ab < 0.9 && ad > 1.2 && ad < 1.7) pattern = 'Butterfly-like';
  else if (ab > 0.35 && ab < 0.65 && ad > 1.5 && ad < 2.7) pattern = 'Crab-like';
  const bullish = D.price < A.price;
  return {
    id: 'harmonic',
    bias: pattern ? (bullish ? 'bullish' : 'bearish') : 'neutral',
    label: 'Harmonic Patterns',
    summary: pattern ? `${pattern} · AB ${formatDeskPrice(ab)} AD ${formatDeskPrice(ad)}` : 'No clean XABCD match',
    tip: 'Ratio zones approximate — confirm with structure.',
    pattern,
    model: 'Ratio matching on last 5 swings (tolerance bands).',
    apexPoints: pattern
      ? [X, A, B, C, D].map((p, i) => ({
          x: p.t,
          y: p.price,
          marker: { size: 4, fillColor: '#2962FF' },
          label: { text: 'XABCD'[i], style: { fontSize: '9px', background: '#1E222D', color: '#5B8CFF' } },
        }))
      : [],
    score: pattern ? (bullish ? 1 : -1) : 0,
  };
}

// ─── MOON CYCLES (experimental secondary) ──────────────────
export function calcMoonCycles(candles) {
  // Synodic month ≈ 29.53 days. Mark phase from unix time — experimental confluence only.
  const SYNODIC = 29.530588;
  const knownNew = Date.UTC(2000, 0, 6, 18, 14); // reference new moon
  const lastT = candles[candles.length - 1]?.x || Date.now();
  const days = (lastT - knownNew) / 86400000;
  const phase = ((days % SYNODIC) + SYNODIC) % SYNODIC;
  const pct = phase / SYNODIC;
  let name = 'Waxing';
  if (pct < 0.03 || pct > 0.97) name = 'New Moon';
  else if (pct > 0.47 && pct < 0.53) name = 'Full Moon';
  else if (pct < 0.5) name = 'Waxing';
  else name = 'Waning';

  return {
    id: 'moon',
    bias: 'neutral',
    label: 'Moon Cycles',
    summary: `${name} · ${(pct * 100).toFixed(0)}% cycle`,
    tip: 'Experimental secondary confluence — not a magic signal.',
    experimental: true,
    phase: pct,
    name,
    score: 0,
  };
}

/** Catalog + runner */
export const ADVANCED_CATALOG = [
  { id: 'fibonacci', title: 'Fibonacci', priority: 'high', run: calcFibonacci },
  { id: 'breakout', title: 'Breakout', priority: 'high', run: calcBreakout },
  { id: 'candlestick', title: 'Candlestick', priority: 'high', run: calcCandlestickPatterns },
  { id: 'fvg', title: 'Fair Value Gap', priority: 'high', run: calcFVG },
  { id: 'sr', title: 'Support & Resistance', priority: 'high', run: calcSupportResistance },
  { id: 'dynamic_sr', title: 'Dynamic S/R', priority: 'med', run: calcDynamicSR },
  { id: 'choch', title: 'CHoCH', priority: 'high', run: calcCHoCH },
  { id: 'heikin_ashi', title: 'Heikin Ashi', priority: 'med', run: calcHeikinAshi },
  { id: 'renko', title: 'Renko', priority: 'med', run: calcRenko },
  { id: 'momentum', title: 'Momentum', priority: 'med', run: calcMomentum },
  { id: 'divergence', title: 'Divergence', priority: 'med', run: calcDivergence },
  { id: 'gann', title: 'Gann Angle', priority: 'med', run: calcGann },
  { id: 'elliott', title: 'Elliott Wave', priority: 'med', run: calcElliott },
  { id: 'harmonic', title: 'Harmonic Patterns', priority: 'med', run: calcHarmonic },
  { id: 'moon', title: 'Moon Cycles', priority: 'low', run: calcMoonCycles },
];

export function runAdvancedPack(candles, enabledIds) {
  const set = new Set(enabledIds || ADVANCED_CATALOG.map((c) => c.id));
  const results = {};
  ADVANCED_CATALOG.forEach((item) => {
    if (!set.has(item.id)) return;
    try {
      results[item.id] = item.run(candles);
    } catch (err) {
      results[item.id] = {
        id: item.id,
        bias: 'neutral',
        label: item.title,
        summary: 'Calc error',
        error: String(err?.message || err),
        score: 0,
      };
    }
  });
  return results;
}

/** Merge Apex annotations from enabled pack results.
 * clean=true (Market chart): lines stay, labels don't stack.
 * Always emit a valid `label` — Apex throws if it is missing. */
export function buildApexOverlays(packResults, { clean = false } = {}) {
  const yaxis = [];
  const xaxis = [];
  const points = [];
  Object.values(packResults || {}).forEach((r) => {
    if (r.apexYaxis) yaxis.push(...r.apexYaxis);
    if (r.apexXaxis) xaxis.push(...r.apexXaxis);
    if (r.apexPoints) points.push(...r.apexPoints);
  });

  const yWork = clean
    ? yaxis.flatMap((a) => {
        const t = String(a?.label?.text || '');
        if (/^Ext /.test(t) || /Fib 0%/.test(t) || /Fib 100%/.test(t) || /23\.6/.test(t) || /78\.6/.test(t) || /-27/.test(t)) {
          return [];
        }
        if (/Fib 61\.8/.test(t)) {
          return [
            {
              ...a,
              label: {
                text: '61.8',
                position: 'left',
                borderColor: '#2962FF',
                style: { fontSize: '9px', fontWeight: 700, color: '#D1D4DC', background: 'rgba(41,98,255,0.25)' },
              },
            },
          ];
        }
        return [{ ...a, label: QUIET_LABEL }];
      })
    : yaxis;

  const pts = [...points].sort((a, b) => (a.x || 0) - (b.x || 0));
  const pWork = clean
    ? pts.slice(-3).map((p, i, arr) => {
        const isLast = i === arr.length - 1;
        const short = String(p.label?.text || '')
          .replace('Bull Engulfing', 'Engulf ↑')
          .replace('Bear Engulfing', 'Engulf ↓')
          .replace('Shooting Star', 'Star')
          .replace('Pin Bar', 'Pin')
          .replace('Rectangle / Range', '');
        if (!isLast || !short.trim()) return { ...p, label: QUIET_LABEL };
        return {
          ...p,
          label: {
            text: short,
            offsetY: -8,
            borderColor: '#1E222D',
            style: { fontSize: '9px', background: '#1E222D', color: '#D1D4DC' },
          },
        };
      })
    : pts;

  return {
    yaxis: yWork.filter((a) => a && finite(a.y)).map(withQuietLabel).filter(Boolean).slice(0, clean ? 8 : 18),
    xaxis: (xaxis || []).filter((a) => a && finite(a.x)).map(withQuietLabel).filter(Boolean).slice(0, clean ? 2 : 4),
    points: pWork.filter((p) => p && finite(p.x) && finite(p.y)).map(withQuietLabel).filter(Boolean).slice(0, clean ? 4 : 12),
  };
}
