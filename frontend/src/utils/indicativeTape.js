/**
 * Indicative tape for symbols we do not stream (ETFs, names).
 * Never labelled LIVE. Finnhub DELAYED, if present, always wins.
 */

const SEED = {
  SPY: 564.2, VOO: 518.4, VTI: 291.8, QQQ: 489.6, QQQM: 201.3, IWM: 219.4,
  DIA: 412.7, RSP: 181.2, SPYM: 91.2,
  XLK: 232.1, XLF: 46.8, XLE: 91.2, XLV: 148.6, XLI: 136.4, XLY: 196.1,
  XLP: 81.3, XLU: 74.9, XLB: 91.8, XLRE: 41.6, XLC: 96.4,
  SMH: 262.4, SOXX: 241.8, XBI: 94.7, KRE: 54.2, XOP: 139.5,
  TLT: 93.1, IEF: 95.4, SHY: 82.6, BND: 73.2, LQD: 108.7, HYG: 77.4, TIP: 107.9, SGOV: 100.4,
  GLD: 246.8, IAU: 50.6, SLV: 28.4, USO: 74.2, UNG: 13.8, PDBC: 13.9, COPX: 44.7, DBA: 21.6,
  EFA: 84.9, EEM: 43.8, VWO: 46.1, FXI: 29.4, EWJ: 69.2, EWZ: 29.8, INDA: 55.1, VGK: 68.4,
  IBIT: 52.6, FBTC: 81.3, GBTC: 64.8, BITO: 21.4, ETHA: 24.7,
  ARKK: 49.2, BOTZ: 32.8, HACK: 72.1, KWEB: 32.4, TAN: 38.6, LIT: 41.3, ITA: 148.2, XHB: 108.6,
};

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const ALIASES = { SPLG: 'SPYM' };

export function seedPrice(symbol) {
  let s = String(symbol || '').toUpperCase();
  s = ALIASES[s] || s;
  if (SEED[s]) return SEED[s];
  return 12 + (hash32(s) % 2400) / 10;
}

export function stepIndicative(prev, symbol, tick) {
  const h = hash32(`${symbol}:${tick}`);
  const n = (h % 10000) / 10000;
  const drift = (n - 0.48) * 0.0018;
  const next = Math.max(0.05, prev * (1 + drift));
  return Math.round(next * 10000) / 10000;
}

export function indicativeQuote(symbol, price, open) {
  const changePct = open > 0 ? ((price - open) / open) * 100 : 0;
  return {
    price,
    changePct: Math.round(changePct * 100) / 100,
    high: Math.max(price, open),
    low: Math.min(price, open),
    open,
    volumeQuote: 0,
    source: 'indicative',
    feed: 'REF',
    ts: Date.now(),
  };
}
