/**
 * Cross-module link bus — Tree ↔ Heatmap ↔ Quant ↔ Analysis stay in sync.
 * One symbol is "linked" at a time; every module can highlight it and react.
 */

const EVENT = 'qnv:link';
let current = { symbol: null, source: null, at: 0 };

export function linkSymbol(symbol, source = 'unknown', extra = {}) {
  if (!symbol) return;
  current = { symbol: String(symbol).toUpperCase(), source, at: Date.now(), ...extra };
  window.dispatchEvent(new CustomEvent(EVENT, { detail: current }));
}

export function getLinked() {
  return current;
}

export function subscribeLink(handler) {
  const fn = (e) => handler(e.detail || { symbol: null, source: null });
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
