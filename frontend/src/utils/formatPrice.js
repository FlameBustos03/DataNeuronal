/**
 * Desk price labels. Tiny Binance names such as PEPE and SHIB need more
 * than four decimals; otherwise the last prints as 0.0000.
 */
export function formatDeskPrice(value) {
  if (value == null || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1000) {
    return n.toLocaleString(undefined, { maximumFractionDigits: abs >= 10000 ? 0 : 2 });
  }
  if (abs >= 10) return n.toFixed(2);
  if (abs >= 0.01) return n.toFixed(4);
  if (abs >= 0.0001) return n.toFixed(6);
  if (abs === 0) return '0';
  if (abs < 1e-8) return n.toExponential(3);
  return n.toFixed(8);
}

/** Ticket inputs must stay parseable: no thousands separators. */
export function formatTicketPrice(value) {
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  const abs = Math.abs(n);
  if (abs >= 10) return String(n);
  if (abs >= 0.01) return n.toFixed(4);
  if (abs >= 0.0001) return n.toFixed(6);
  if (abs === 0) return '0';
  return n.toFixed(8);
}
