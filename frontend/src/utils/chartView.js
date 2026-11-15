/** Candle size / density for Lightweight Charts timeScale.barSpacing */

export const BAR_SPACING = {
  min: 4,
  max: 42,
  default: 12,
};

export const DEFAULT_VISIBLE = 80;
export const RIGHT_OFFSET = 6;

/** TradingView-like chrome. Dark stays the night desk; light matches the day tokens. */
export function chartChrome(isDark) {
  if (isDark) {
    return {
      background: '#131722',
      text: '#D1D4DC',
      grid: '#1E222D',
      border: '#2A2E39',
      cross: 'rgba(41,98,255,0.5)',
      label: '#2962FF',
    };
  }
  return {
    background: '#FFFFFF',
    text: '#131722',
    grid: '#E6E9F0',
    border: '#D6DAE3',
    cross: 'rgba(41,98,255,0.55)',
    label: '#2962FF',
  };
}

/** Snap CSS size to the device pixel grid so the canvas is not resampled (blur). */
export function crispChartSize(width, height, dpr = 1) {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const snap = (n) => {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return 1;
    return Math.max(1, Math.round(v * ratio) / ratio);
  };
  return { width: snap(width), height: snap(height), devicePixelRatio: ratio };
}

export const RANGE_PRESETS = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', 'ALL'];

const INTERVAL_MS = {
  '1m': 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
  '4h': 4 * 60 * 60_000,
  '1d': 24 * 60 * 60_000,
};

export function clampSpacing(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return BAR_SPACING.default;
  return Math.min(BAR_SPACING.max, Math.max(BAR_SPACING.min, x));
}

export function toUnix(ms) {
  if (!Number.isFinite(ms)) return null;
  return ms > 1e12 ? Math.floor(ms / 1000) : Math.floor(ms);
}

export function barsForPreset(preset, interval, total) {
  if (!total) return DEFAULT_VISIBLE;
  if (preset === 'ALL') return total;
  const step = INTERVAL_MS[interval] || INTERVAL_MS['1m'];
  const now = Date.now();
  let span = 86400_000;
  if (preset === '5D') span = 5 * 86400_000;
  else if (preset === '1M') span = 30 * 86400_000;
  else if (preset === '3M') span = 90 * 86400_000;
  else if (preset === '6M') span = 180 * 86400_000;
  else if (preset === '1Y') span = 365 * 86400_000;
  else if (preset === 'YTD') {
    const y = new Date();
    span = now - Date.UTC(y.getUTCFullYear(), 0, 1);
  }
  const n = Math.ceil(span / step);
  return Math.min(total, Math.max(12, n));
}

export function mapCandles(candles) {
  const ohlc = [];
  const vol = [];
  const seen = new Set();
  (candles || []).forEach((c) => {
    const time = toUnix(c.x);
    const o = Number(c.y?.[0]);
    const h = Number(c.y?.[1]);
    const l = Number(c.y?.[2]);
    const cl = Number(c.y?.[3]);
    if (!Number.isFinite(time) || seen.has(time)) return;
    if (![o, h, l, cl].every(Number.isFinite)) return;
    seen.add(time);
    ohlc.push({ time, open: o, high: h, low: l, close: cl });
    const up = cl >= o;
    vol.push({
      time,
      value: Number(c.v) || 0,
      color: up ? 'rgba(38,166,154,0.45)' : 'rgba(239,83,80,0.45)',
    });
  });
  return { ohlc, vol };
}

export function overlayLines(advPack) {
  const lines = [];
  const fib = advPack?.fibonacci;
  const golden = fib?.levels?.find((l) => l.golden) || (fib?.nearLevel?.golden ? fib.nearLevel : null);
  if (golden && Number.isFinite(golden.price)) {
    lines.push({ price: golden.price, title: '61.8', color: '#2962FF' });
  }
  const zones = advPack?.sr?.zones || [];
  zones.slice(0, 2).forEach((z) => {
    if (!Number.isFinite(z.mid)) return;
    lines.push({
      price: z.mid,
      title: z.kind === 'support' ? 'S' : 'R',
      color: z.kind === 'support' ? '#26A69A' : '#EF5350',
    });
  });
  return lines;
}

export function overlayMarkers(advPack, tradeSignal, candles) {
  const markers = [];
  const last = candles?.[candles.length - 1];
  if (last && tradeSignal && (tradeSignal.action === 'COMPRA' || tradeSignal.action === 'VENTA')) {
    const time = toUnix(last.x);
    if (time) {
      const buy = tradeSignal.action === 'COMPRA';
      markers.push({
        time,
        position: buy ? 'belowBar' : 'aboveBar',
        color: buy ? '#26A69A' : '#EF5350',
        shape: buy ? 'arrowUp' : 'arrowDown',
        text: tradeSignal.action,
      });
    }
  }
  const pat = advPack?.candlestick?.markers;
  const latest = pat?.[pat.length - 1];
  if (latest) {
    const time = toUnix(latest.x);
    if (time && !markers.some((m) => m.time === time)) {
      markers.push({
        time,
        position: latest.bias === 'bearish' ? 'aboveBar' : 'belowBar',
        color: latest.bias === 'bearish' ? '#EF5350' : latest.bias === 'bullish' ? '#26A69A' : '#FF9800',
        shape: 'circle',
        text: String(latest.name || '').replace('Bull Engulfing', 'Eng').replace('Bear Engulfing', 'Eng'),
      });
    }
  }
  return markers;
}


/** EMA / Bollinger series aligned to candle times for Lightweight Charts. */
function emaSeries(closes, period) {
  const out = new Array(closes.length).fill(null);
  if (closes.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += closes[i];
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < closes.length; i++) {
    prev = closes[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function buildIndicatorSeries(candles) {
  const mapped = mapCandles(candles);
  const closes = mapped.ohlc.map((b) => b.close);
  const times = mapped.ohlc.map((b) => b.time);
  const ema9 = emaSeries(closes, 9);
  const ema21 = emaSeries(closes, 21);
  const bbPeriod = 20;
  const sma = new Array(closes.length).fill(null);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);
  for (let i = bbPeriod - 1; i < closes.length; i++) {
    let s = 0;
    for (let j = i - bbPeriod + 1; j <= i; j++) s += closes[j];
    const m = s / bbPeriod;
    let v = 0;
    for (let j = i - bbPeriod + 1; j <= i; j++) v += (closes[j] - m) ** 2;
    const sd = Math.sqrt(v / bbPeriod);
    sma[i] = m;
    upper[i] = m + 2 * sd;
    lower[i] = m - 2 * sd;
  }
  const pack = (arr) =>
    times
      .map((time, i) => (arr[i] == null || !Number.isFinite(arr[i]) ? null : { time, value: arr[i] }))
      .filter(Boolean);
  return {
    ema9: pack(ema9),
    ema21: pack(ema21),
    bbMid: pack(sma),
    bbUpper: pack(upper),
    bbLower: pack(lower),
  };
}

function wilderRsi(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  const rsiAt = () => (loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
  out[period] = rsiAt();
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (period - 1) + (d > 0 ? d : 0)) / period;
    loss = (loss * (period - 1) + (d < 0 ? -d : 0)) / period;
    out[i] = rsiAt();
  }
  return out;
}

function emaOnValues(values, period) {
  const out = new Array(values.length).fill(null);
  const idx = [];
  for (let i = 0; i < values.length; i++) if (values[i] != null && Number.isFinite(values[i])) idx.push(i);
  if (idx.length < period) return out;
  let sum = 0;
  for (let k = 0; k < period; k++) sum += values[idx[k]];
  let prev = sum / period;
  out[idx[period - 1]] = prev;
  const alpha = 2 / (period + 1);
  for (let k = period; k < idx.length; k++) {
    prev = values[idx[k]] * alpha + prev * (1 - alpha);
    out[idx[k]] = prev;
  }
  return out;
}

/** RSI 14 + MACD 12/26/9 aligned to candle times, for stacked study panes. */
export function buildStudySeries(candles) {
  const mapped = mapCandles(candles);
  const closes = mapped.ohlc.map((b) => b.close);
  const times = mapped.ohlc.map((b) => b.time);
  const rsi = wilderRsi(closes, 14);
  const fast = emaSeries(closes, 12);
  const slow = emaSeries(closes, 26);
  const macd = closes.map((_, i) =>
    fast[i] != null && slow[i] != null ? fast[i] - slow[i] : null
  );
  const signal = emaOnValues(macd, 9);
  const hist = macd.map((m, i) => (m != null && signal[i] != null ? m - signal[i] : null));
  const line = (arr) =>
    times
      .map((time, i) => (arr[i] == null || !Number.isFinite(arr[i]) ? null : { time, value: arr[i] }))
      .filter(Boolean);
  return {
    rsi: line(rsi),
    macd: line(macd),
    signal: line(signal),
    hist: times
      .map((time, i) =>
        hist[i] == null || !Number.isFinite(hist[i])
          ? null
          : { time, value: hist[i], color: hist[i] >= 0 ? 'rgba(38,166,154,0.85)' : 'rgba(239,83,80,0.85)' }
      )
      .filter(Boolean),
  };
}
