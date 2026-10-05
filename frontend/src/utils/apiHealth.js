/**
 * Module → provider map for the Data / API Health desk.
 */

export const MODULE_PROVIDERS = [
  { module: 'Chart / Market', provider: 'binance', uses: 'klines WS + REST', badge: 'LIVE' },
  { module: 'FLOW L2', provider: 'binance', uses: 'depth + aggTrades', badge: 'LIVE' },
  { module: 'Heatmap / Screener', provider: 'binance', uses: 'ticker/24hr', badge: 'LIVE' },
  { module: 'Neural Tree', provider: 'binance', uses: '24h heat + klines insight', badge: 'LIVE' },
  { module: 'QUANT / Confluence', provider: 'binance', uses: 'velas + pack interno', badge: 'LIVE' },
  { module: 'ETFs / Equities', provider: 'finnhub', uses: 'quotes opcionales', badge: 'DELAYED' },
  { module: 'Calendar / Earnings', provider: 'finnhub', uses: 'economic + earnings calendar', badge: 'DELAYED' },
  { module: 'News Pulse', provider: 'backend', uses: 'RSS Cointelegraph + Decrypt', badge: 'LOCAL' },
  { module: 'Stream', provider: 'stream', uses: 'broadcast demo', badge: 'DEMO LIVE' },
  { module: 'Notebook / Alerts / Paper', provider: 'local', uses: 'localStorage', badge: 'LOCAL' },
];

export function badgeTone(badge) {
  if (badge === 'LIVE') return 'up';
  if (badge === 'DELAYED' || badge === 'DEMO LIVE' || badge === 'FALLBACK') return 'warn';
  if (badge === 'DOWN') return 'down';
  return 'muted';
}
