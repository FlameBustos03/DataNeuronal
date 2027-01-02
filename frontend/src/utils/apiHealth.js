/**
 * Module → provider map for the Data / API Health desk.
 */

export const MODULE_PROVIDERS = [
  { module: 'Chart / Market', provider: 'binance', uses: 'crypto klines WS + REST; ETFs usan velas Yahoo DELAYED', badge: 'LIVE' },
  { module: 'FLOW L2', provider: 'binance', uses: 'depth + aggTrades. ETFs: NO L2, paper al last DELAYED', badge: 'LIVE' },
  { module: 'Heatmap / Screener', provider: 'binance', uses: 'ticker/24hr', badge: 'LIVE' },
  { module: 'Neural Tree', provider: 'binance', uses: '24h heat + klines insight', badge: 'LIVE' },
  { module: 'QUANT / Confluence', provider: 'binance', uses: 'crypto LIVE; ETFs con velas Yahoo DELAYED', badge: 'LIVE' },
  { module: 'ETFs / Equities', provider: 'yahoo', uses: 'quotes y velas delayed vía Flask; Finnhub overlay opcional', badge: 'DELAYED' },
  { module: 'Calendar / Earnings', provider: 'finnhub', uses: 'Finnhub si hay key; si no, agenda SAMPLE', badge: 'SAMPLE' },
  { module: 'Macro panel', provider: 'openbb', uses: 'Fed curve, BLS CPI, Fed calendar via :6900', badge: 'CONTEXT' },
  { module: 'Crypto derivatives', provider: 'openbb', uses: 'Deribit funding, DVOL, BTC/ETH options', badge: 'CONTEXT' },
  { module: 'Equities / ETFs OpenBB', provider: 'openbb', uses: 'Nasdaq delayed quotes, SEC financials, ETF holdings', badge: 'DELAYED' },
  { module: 'COT / EIA', provider: 'openbb', uses: 'CFTC weekly COT; EIA needs EIA_API_KEY', badge: 'CONTEXT' },
  { module: 'Quant context / FX', provider: 'openbb', uses: 'Sortino, beta, GARCH, ECB FX — descriptive', badge: 'CONTEXT' },
  { module: 'Equity options', provider: 'openbb', uses: 'Nasdaq delayed chains, analysis and paper only', badge: 'DELAYED' },
  { module: 'News Pulse', provider: 'backend', uses: 'RSS Cointelegraph + Decrypt, plus OpenBB RSS and SF Fed sentiment', badge: 'CONTEXT' },
  { module: 'Stream', provider: 'stream', uses: 'broadcast demo', badge: 'DEMO LIVE' },
  { module: 'Notebook / Alerts / Paper', provider: 'local', uses: 'localStorage', badge: 'LOCAL' },
];

export function badgeTone(badge) {
  if (badge === 'LIVE') return 'up';
  if (badge === 'DELAYED' || badge === 'DEMO LIVE' || badge === 'FALLBACK' || badge === 'CONTEXT' || badge === 'SAMPLE') return 'warn';
  if (badge === 'DOWN') return 'down';
  return 'muted';
}
