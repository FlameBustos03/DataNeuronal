/** Shared formatters for delayed and context panels. Never a trade verdict. */

import { formatDeskPrice } from './formatPrice';

export function finiteNumber(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function formatPrice(value) {
  const n = finiteNumber(value);
  if (n == null) return '—';
  return formatDeskPrice(n);
}

export function formatPct(value) {
  const n = finiteNumber(value);
  if (n == null) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

export function formatWeight(value) {
  const n = finiteNumber(value);
  if (n == null) return '—';
  return `${n.toFixed(2)}%`;
}

export function formatCompact(value) {
  const n = finiteNumber(value);
  if (n == null) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function commandLooksLikeDesk(query) {
  const text = String(query || '').trim();
  if (!text) return false;
  const verb = text.replace(/^\//, '').split(/\s+/)[0].toUpperCase();
  return [
    'HELP', 'MACRO', 'DERIV', 'DERIVADOS', 'QUOTE', 'PRECIO', 'HOLDINGS', 'ETF',
    'FIN', 'FINANCIALS', 'COT', 'EIA', 'FX', 'OPTIONS', 'OPCIONES', 'QUANT',
    'NEWS', 'SENTIMENT', 'SENT', 'BUY', 'SELL', 'COMPRA', 'VENTA',
  ].includes(verb);
}
