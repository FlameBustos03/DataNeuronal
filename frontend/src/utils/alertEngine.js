/**
 * Alert rule catalog + pure evaluator. Shared by the chart alert menu and the
 * always-on engine in App, so alerts fire on any screen.
 */

import { lastRsi, calcCHoCH, calcFVG } from './advancedIndicators';

export const RULE_META = {
  price_above: { label: 'Precio cruza arriba', unit: 'price', group: 'price' },
  price_below: { label: 'Precio cruza abajo', unit: 'price', group: 'price' },
  pct_move: { label: 'Movimiento 24h ±', unit: '%', group: 'move', defaultValue: 2 },
  breakout: { label: 'Rompe máximo 24h', unit: null, group: 'move' },
  breakdown: { label: 'Rompe mínimo 24h', unit: null, group: 'move' },
  retest: { label: 'Retest máx/mín 24h', unit: '%', group: 'move', defaultValue: 0.4 },
  rsi_ob: { label: 'RSI ≥ (velas 1h)', unit: 'rsi', group: 'structure', defaultValue: 70 },
  rsi_os: { label: 'RSI ≤ (velas 1h)', unit: 'rsi', group: 'structure', defaultValue: 30 },
  choch: { label: 'CHoCH (velas 1h)', unit: null, group: 'structure' },
  fvg: { label: 'FVG abierto (velas 1h)', unit: null, group: 'structure' },
};

const CANDLE_TYPES = new Set(['rsi_ob', 'rsi_os', 'choch', 'fvg']);
const STATS_TYPES = new Set(['breakout', 'breakdown', 'retest']);

export function isKnownRule(rule) {
  return Boolean(rule && RULE_META[rule.type]);
}

export function needsCandles(type) {
  return CANDLE_TYPES.has(type);
}

export function needsStats(type) {
  return STATS_TYPES.has(type);
}

export function needsValue(type) {
  return RULE_META[type]?.unit != null;
}

/** "Precio cruza" picks above/below from where the target sits vs last. */
export function crossTypeFor(target, last) {
  return Number(target) >= Number(last) ? 'price_above' : 'price_below';
}

function fmtPrice(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return v.toLocaleString(undefined, { maximumFractionDigits: v < 10 ? 4 : 2 });
}

export function describeRule(r) {
  const thr = Number(r.threshold);
  switch (r.type) {
    case 'price_above':
      return `${r.symbol} cruza arriba ${fmtPrice(thr)}`;
    case 'price_below':
      return `${r.symbol} cruza abajo ${fmtPrice(thr)}`;
    case 'pct_move':
      return `${r.symbol} ±${thr || 2}% en 24h`;
    case 'breakout':
      return `${r.symbol} rompe máximo 24h`;
    case 'breakdown':
      return `${r.symbol} rompe mínimo 24h`;
    case 'retest':
      return `${r.symbol} retest máx/mín 24h (${thr || 0.4}%)`;
    case 'rsi_ob':
      return `${r.symbol} RSI ≥ ${thr || 70} (1h)`;
    case 'rsi_os':
      return `${r.symbol} RSI ≤ ${thr || 30} (1h)`;
    case 'choch':
      return `${r.symbol} CHoCH en velas 1h`;
    case 'fvg':
      return `${r.symbol} FVG abierto en velas 1h`;
    default:
      return `${r.symbol} · ${r.type}`;
  }
}

/**
 * True when the rule fires for the given market snapshot.
 * Missing data never fires — no alert on a guess.
 */
export function evaluateRule(rule, { ticker, stats, candles } = {}) {
  if (!rule || rule.muted || rule.state === 'triggered') return false;
  const price = Number(ticker?.price);
  const thr = Number(rule.threshold);
  switch (rule.type) {
    case 'price_above':
      return Number.isFinite(price) && Number.isFinite(thr) && price >= thr;
    case 'price_below':
      return Number.isFinite(price) && Number.isFinite(thr) && price <= thr;
    case 'pct_move': {
      const chg = Number(ticker?.changePct);
      const bar = Number.isFinite(thr) && thr > 0 ? thr : 2;
      return Number.isFinite(chg) && Math.abs(chg) >= bar;
    }
    case 'breakout':
      return Number.isFinite(price) && Number(stats?.high) > 0 && price >= stats.high;
    case 'breakdown':
      return Number.isFinite(price) && Number(stats?.low) > 0 && price <= stats.low;
    case 'retest': {
      if (!Number.isFinite(price) || !(stats?.high > 0) || !(stats?.low > 0)) return false;
      const band = (Number.isFinite(thr) && thr > 0 ? thr : 0.4) / 100;
      return Math.abs(price - stats.high) / stats.high <= band || Math.abs(price - stats.low) / stats.low <= band;
    }
    case 'rsi_ob': {
      const rsi = lastRsi(candles);
      return rsi != null && rsi >= (Number.isFinite(thr) && thr > 0 ? thr : 70);
    }
    case 'rsi_os': {
      const rsi = lastRsi(candles);
      return rsi != null && rsi <= (Number.isFinite(thr) && thr > 0 ? thr : 30);
    }
    case 'choch':
      return Boolean(candles?.length && calcCHoCH(candles)?.event);
    case 'fvg':
      return Boolean(candles?.length && calcFVG(candles)?.gaps?.length);
    default:
      return false;
  }
}

/** Active price alerts drawn as horizontal lines on the chart. */
export function alertPriceLines(rules, symbol) {
  return (rules || [])
    .filter(
      (r) =>
        r.symbol === symbol &&
        !r.muted &&
        r.state !== 'triggered' &&
        (r.type === 'price_above' || r.type === 'price_below') &&
        Number.isFinite(Number(r.threshold))
    )
    .map((r) => ({ price: Number(r.threshold), title: 'Alerta', color: '#FF9800' }));
}
