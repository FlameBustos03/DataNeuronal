// Client-side validation for the VectorBT backtest panel.
// Bounds mirror backend/analysis/vbt_backtest.py; the backend re-validates everything.

export const VBT_STRATEGIES = [
  { id: 'sma_cross', label: 'Cruce de medias (SMA)' },
  { id: 'rsi_reversion', label: 'Reversión RSI' },
  { id: 'buy_hold', label: 'Buy & hold' },
];
export const VBT_PERIODS = ['6mo', '1y', '2y', '5y'];
export const VBT_HOURLY_PERIODS = ['6mo', '1y', '2y'];
export const VBT_INTERVALS = ['1d', '1h'];
export const VBT_LIMITS = {
  window: [2, 250],
  rsiLevel: [1, 99],
  fees: [0, 1],
  trainPct: [50, 90],
  maxCombos: 200,
  maxGridValues: 40,
};
export const SYMBOL_RE = /^[A-Z0-9.^=-]{1,15}$/;

export const VBT_DEFAULTS = {
  symbol: 'BTC',
  strategy: 'sma_cross',
  period: '2y',
  interval: '1d',
  fees: '0.1',
  trainPct: '70',
  gridMode: false,
  fast: '10',
  slow: '30',
  fastGrid: '5,10,20,50',
  slowGrid: '30,100,200',
  rsiWindow: '14',
  rsiLower: '30',
  rsiUpper: '70',
  rsiWindowGrid: '7,14,21',
  rsiLowerGrid: '20,30',
  rsiUpperGrid: '70,80',
};

const INT_RE = /^[0-9]{1,6}$/;
const FLOAT_RE = /^[0-9]{1,4}(\.[0-9]{1,6})?$/;

function parseIntStrict(value, label, [lo, hi], errors, key) {
  const text = String(value ?? '').trim();
  if (!INT_RE.test(text)) {
    errors[key] = label + ': usa un número entero.';
    return null;
  }
  const n = Number(text);
  if (n < lo || n > hi) {
    errors[key] = label + ': fuera de rango (' + lo + '-' + hi + ').';
    return null;
  }
  return n;
}

function parseFloatStrict(value, label, [lo, hi], errors, key) {
  const text = String(value ?? '').trim();
  if (!FLOAT_RE.test(text)) {
    errors[key] = label + ': usa un número como 0.1.';
    return null;
  }
  const n = Number(text);
  if (n < lo || n > hi) {
    errors[key] = label + ': fuera de rango (' + lo + '-' + hi + ').';
    return null;
  }
  return n;
}

function parseGrid(value, label, bounds, integer, errors, key) {
  const text = String(value ?? '').trim();
  if (!text) {
    errors[key] = label + ': escribe valores separados por comas.';
    return null;
  }
  const parts = text.split(',').map((p) => p.trim());
  if (parts.length > VBT_LIMITS.maxGridValues) {
    errors[key] = label + ': máximo ' + VBT_LIMITS.maxGridValues + ' valores.';
    return null;
  }
  const out = [];
  for (const part of parts) {
    const sub = {};
    const n = integer
      ? parseIntStrict(part, label, bounds, sub, 'x')
      : parseFloatStrict(part, label, bounds, sub, 'x');
    if (n == null) {
      errors[key] = part === '' ? label + ': lista separada por comas.' : sub.x;
      return null;
    }
    if (out.includes(n)) {
      errors[key] = label + ': valor repetido ' + n + '.';
      return null;
    }
    out.push(n);
  }
  return out;
}

/** Returns { ok, errors, params, combos }. params is the query object when valid. */
export function validateVbtForm(form) {
  const errors = {};
  const f = { ...VBT_DEFAULTS, ...form };
  const symbol = String(f.symbol ?? '').trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) errors.symbol = 'Símbolo inválido: hasta 15 caracteres (letras, números o . ^ = -).';
  if (!VBT_STRATEGIES.some((s) => s.id === f.strategy)) errors.strategy = 'Estrategia desconocida.';
  if (!VBT_PERIODS.includes(f.period)) errors.period = 'Periodo no permitido.';
  if (!VBT_INTERVALS.includes(f.interval)) errors.interval = 'Intervalo no permitido.';
  if (f.interval === '1h' && !VBT_HOURLY_PERIODS.includes(f.period) && !errors.period) {
    errors.period = 'Con velas de 1h usa 6mo, 1y o 2y.';
  }
  const fees = parseFloatStrict(f.fees, 'Comisión', VBT_LIMITS.fees, errors, 'fees');
  const trainPct = parseFloatStrict(f.trainPct, 'Entrenamiento %', VBT_LIMITS.trainPct, errors, 'trainPct');

  const params = { symbol, strategy: f.strategy, period: f.period, interval: f.interval };
  let combos = 1;
  const grid = Boolean(f.gridMode);

  if (f.strategy === 'sma_cross') {
    let fast;
    let slow;
    if (grid) {
      fast = parseGrid(f.fastGrid, 'SMA rápida (rejilla)', VBT_LIMITS.window, true, errors, 'fastGrid');
      slow = parseGrid(f.slowGrid, 'SMA lenta (rejilla)', VBT_LIMITS.window, true, errors, 'slowGrid');
      if (fast && slow) {
        combos = fast.reduce((acc, a) => acc + slow.filter((b) => a < b).length, 0);
        if (combos === 0) errors.fastGrid = 'Ninguna combinación cumple rápida < lenta.';
      }
    } else {
      fast = parseIntStrict(f.fast, 'SMA rápida', VBT_LIMITS.window, errors, 'fast');
      slow = parseIntStrict(f.slow, 'SMA lenta', VBT_LIMITS.window, errors, 'slow');
      if (fast != null && slow != null && fast >= slow) errors.fast = 'La SMA rápida debe ser menor que la lenta.';
    }
    if (grid) {
      if (fast) params.fast_grid = fast.join(',');
      if (slow) params.slow_grid = slow.join(',');
    } else {
      if (fast != null) params.fast = String(fast);
      if (slow != null) params.slow = String(slow);
    }
  } else if (f.strategy === 'rsi_reversion') {
    let w;
    let lo;
    let hi;
    if (grid) {
      w = parseGrid(f.rsiWindowGrid, 'Ventana RSI (rejilla)', VBT_LIMITS.window, true, errors, 'rsiWindowGrid');
      lo = parseGrid(f.rsiLowerGrid, 'RSI inferior (rejilla)', VBT_LIMITS.rsiLevel, false, errors, 'rsiLowerGrid');
      hi = parseGrid(f.rsiUpperGrid, 'RSI superior (rejilla)', VBT_LIMITS.rsiLevel, false, errors, 'rsiUpperGrid');
      if (w && lo && hi) {
        combos = 0;
        for (const a of lo) for (const b of hi) if (a < b) combos += w.length;
        if (combos === 0) errors.rsiLowerGrid = 'Ninguna combinación cumple inferior < superior.';
      }
    } else {
      w = parseIntStrict(f.rsiWindow, 'Ventana RSI', VBT_LIMITS.window, errors, 'rsiWindow');
      lo = parseFloatStrict(f.rsiLower, 'RSI inferior', VBT_LIMITS.rsiLevel, errors, 'rsiLower');
      hi = parseFloatStrict(f.rsiUpper, 'RSI superior', VBT_LIMITS.rsiLevel, errors, 'rsiUpper');
      if (lo != null && hi != null && lo >= hi) errors.rsiLower = 'El RSI inferior debe ser menor que el superior.';
    }
    if (grid) {
      if (w) params.rsi_window_grid = w.join(',');
      if (lo) params.rsi_lower_grid = lo.join(',');
      if (hi) params.rsi_upper_grid = hi.join(',');
    } else {
      if (w != null) params.rsi_window = String(w);
      if (lo != null) params.rsi_lower = String(lo);
      if (hi != null) params.rsi_upper = String(hi);
    }
  }

  if (combos > VBT_LIMITS.maxCombos) {
    errors.grid = 'Rejilla demasiado grande: ' + combos + ' combinaciones (máximo ' + VBT_LIMITS.maxCombos + ').';
  }
  if (fees != null) params.fees = String(fees);
  if (trainPct != null) params.train_pct = String(Math.round(trainPct * 100) / 10000);

  const ok = Object.keys(errors).length === 0;
  return { ok, errors, params: ok ? params : null, combos };
}

export function formatPct(n, digits = 2) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const v = Number(n) * 100;
  return (v > 0 ? '+' : '') + v.toFixed(digits) + '%';
}

export function formatNum(n, digits = 2) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return Number(n).toFixed(digits);
}
