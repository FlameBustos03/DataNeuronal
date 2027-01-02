/**
 * QuantBoard — Symbol universe across asset classes.
 *
 * Data honesty rule: `live` is true only for symbols the app can actually
 * stream (Binance public API, no key). Equities/ETFs use delayed Yahoo
 * (or Finnhub if keyed) via /api/market/quotes. Sin quote delayed el last queda vacío.
 */

import { BINANCE_MAP } from '../hooks/useLiveMarket';

export const ASSET_CLASSES = [
  { id: 'crypto', label: 'Crypto', color: '#F0B90B' },
  { id: 'equity', label: 'Equities', color: '#2962FF' },
  { id: 'etf', label: 'ETFs', color: '#26A69A' },
  { id: 'fx', label: 'Forex', color: '#5B8CFF' },
  { id: 'index', label: 'Índices', color: '#9C27B0' },
  { id: 'commodity', label: 'Commodities', color: '#FF9800' },
];

export const THEMES = [
  { id: 'ai', label: 'AI & Compute' },
  { id: 'semis', label: 'Semiconductores' },
  { id: 'energy', label: 'Energía' },
  { id: 'banks', label: 'Bancos' },
  { id: 'consumer', label: 'Consumo' },
  { id: 'defi', label: 'DeFi' },
  { id: 'l1', label: 'Layer 1' },
  { id: 'macro', label: 'Macro' },
  { id: 'metals', label: 'Metales' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'housing', label: 'Real estate' },
  { id: 'intl', label: 'Internacional' },
  { id: 'bonds', label: 'Rates / credit' },
];

/** Finviz-style ETF shelves — filter when class = etf. */
export const ETF_BUCKETS = [
  { id: 'broad', label: 'Broad / beta' },
  { id: 'sector', label: 'Sector' },
  { id: 'bond', label: 'Rates / credit' },
  { id: 'commodity', label: 'Commodity' },
  { id: 'intl', label: 'Internacional' },
  { id: 'crypto', label: 'Crypto beta' },
  { id: 'thematic', label: 'Temáticos' },
];

/** symbol, name, class, theme, currency. `live` is derived, never hardcoded. */
const RAW = [
  // ── Crypto (Binance-backed → live) ───────────────────────────
  ['BTCUSD', 'Bitcoin', 'crypto', 'l1'],
  ['ETHUSD', 'Ethereum', 'crypto', 'l1'],
  ['SOLUSD', 'Solana', 'crypto', 'l1'],
  ['BNBUSD', 'BNB', 'crypto', 'l1'],
  ['XRPUSD', 'XRP', 'crypto', 'l1'],
  ['DOGEUSD', 'Dogecoin', 'crypto', 'consumer'],
  ['AVAXUSD', 'Avalanche', 'crypto', 'l1'],
  ['LINKUSD', 'Chainlink', 'crypto', 'defi'],
  ['DYDX', 'dYdX', 'crypto', 'defi'],
  ['ADAUSD', 'Cardano', 'crypto', 'l1'],
  ['DOTUSD', 'Polkadot', 'crypto', 'l1'],
  ['LTCUSD', 'Litecoin', 'crypto', 'l1'],
  ['BCHUSD', 'Bitcoin Cash', 'crypto', 'l1'],
  ['ATOMUSD', 'Cosmos', 'crypto', 'l1'],
  ['NEARUSD', 'NEAR', 'crypto', 'l1'],
  ['APTUSD', 'Aptos', 'crypto', 'l1'],
  ['ARBUSD', 'Arbitrum', 'crypto', 'l1'],
  ['OPUSD', 'Optimism', 'crypto', 'l1'],
  ['SUIUSD', 'Sui', 'crypto', 'l1'],
  ['TONUSD', 'Toncoin', 'crypto', 'l1'],
  ['TRXUSD', 'TRON', 'crypto', 'l1'],
  ['FILUSD', 'Filecoin', 'crypto', 'l1'],
  ['AAVEUSD', 'Aave', 'crypto', 'defi'],
  ['UNIUSD', 'Uniswap', 'crypto', 'defi'],
  ['INJUSD', 'Injective', 'crypto', 'defi'],
  ['FETUSD', 'Fetch.ai', 'crypto', 'ai'],
  ['RENDER', 'Render', 'crypto', 'ai'],
  ['SEIUSD', 'Sei', 'crypto', 'l1'],
  ['TIAUSD', 'Celestia', 'crypto', 'l1'],
  ['HBARUSD', 'Hedera', 'crypto', 'l1'],
  ['ICPUSD', 'Internet Computer', 'crypto', 'l1'],
  ['XLMUSD', 'Stellar', 'crypto', 'l1'],
  ['ETCUSD', 'Ethereum Classic', 'crypto', 'l1'],
  ['SHIBUSD', 'Shiba Inu', 'crypto', 'consumer'],
  ['PEPEUSD', 'Pepe', 'crypto', 'consumer'],
  ['WIFUSD', 'dogwifhat', 'crypto', 'consumer'],
  ['POLUSD', 'Polygon', 'crypto', 'l1'],

  // ── Equities (reference tickers) ─────────────────────────────
  ['AAPL', 'Apple', 'equity', 'consumer'],
  ['MSFT', 'Microsoft', 'equity', 'ai'],
  ['NVDA', 'NVIDIA', 'equity', 'semis'],
  ['AMD', 'Advanced Micro Devices', 'equity', 'semis'],
  ['AVGO', 'Broadcom', 'equity', 'semis'],
  ['TSM', 'TSMC', 'equity', 'semis'],
  ['GOOGL', 'Alphabet', 'equity', 'ai'],
  ['AMZN', 'Amazon', 'equity', 'consumer'],
  ['META', 'Meta Platforms', 'equity', 'ai'],
  ['TSLA', 'Tesla', 'equity', 'consumer'],
  ['NFLX', 'Netflix', 'equity', 'consumer'],
  ['JPM', 'JPMorgan Chase', 'equity', 'banks'],
  ['BAC', 'Bank of America', 'equity', 'banks'],
  ['GS', 'Goldman Sachs', 'equity', 'banks'],
  ['XOM', 'Exxon Mobil', 'equity', 'energy'],
  ['CVX', 'Chevron', 'equity', 'energy'],
  ['COIN', 'Coinbase', 'equity', 'defi'],
  ['MSTR', 'MicroStrategy', 'equity', 'defi'],
  ['PLTR', 'Palantir', 'equity', 'ai'],
  ['ORCL', 'Oracle', 'equity', 'ai'],

  // ── ETFs (delayed Yahoo via backend; blank until the quote arrives) ──
  // Broad / beta
  ['SPY', 'SPDR S&P 500', 'etf', 'macro', 'broad'],
  ['VOO', 'Vanguard S&P 500', 'etf', 'macro', 'broad'],
  ['VTI', 'Vanguard Total Market', 'etf', 'macro', 'broad'],
  ['QQQ', 'Invesco Nasdaq 100', 'etf', 'ai', 'broad'],
  ['QQQM', 'Nasdaq 100 (low fee)', 'etf', 'ai', 'broad'],
  ['IWM', 'iShares Russell 2000', 'etf', 'macro', 'broad'],
  ['DIA', 'SPDR Dow Jones', 'etf', 'macro', 'broad'],
  ['RSP', 'S&P 500 Equal Weight', 'etf', 'macro', 'broad'],
  ['SPYM', 'SPDR Portfolio S&P 500', 'etf', 'macro', 'broad'],
  // Sector SPDR + industry
  ['XLK', 'Technology Select', 'etf', 'ai', 'sector'],
  ['XLF', 'Financials Select', 'etf', 'banks', 'sector'],
  ['XLE', 'Energy Select', 'etf', 'energy', 'sector'],
  ['XLV', 'Health Care Select', 'etf', 'healthcare', 'sector'],
  ['XLI', 'Industrials Select', 'etf', 'macro', 'sector'],
  ['XLY', 'Consumer Discretionary', 'etf', 'consumer', 'sector'],
  ['XLP', 'Consumer Staples', 'etf', 'consumer', 'sector'],
  ['XLU', 'Utilities Select', 'etf', 'macro', 'sector'],
  ['XLB', 'Materials Select', 'etf', 'metals', 'sector'],
  ['XLRE', 'Real Estate Select', 'etf', 'housing', 'sector'],
  ['XLC', 'Communication Services', 'etf', 'consumer', 'sector'],
  ['SMH', 'VanEck Semiconductor', 'etf', 'semis', 'sector'],
  ['SOXX', 'iShares Semiconductor', 'etf', 'semis', 'sector'],
  ['XBI', 'SPDR Biotech', 'etf', 'healthcare', 'sector'],
  ['KRE', 'SPDR Regional Banks', 'etf', 'banks', 'sector'],
  ['XOP', 'SPDR Oil & Gas Exp', 'etf', 'energy', 'sector'],
  // Rates / credit
  ['TLT', 'iShares 20Y Treasury', 'etf', 'bonds', 'bond'],
  ['IEF', 'iShares 7-10Y Treasury', 'etf', 'bonds', 'bond'],
  ['SHY', 'iShares 1-3Y Treasury', 'etf', 'bonds', 'bond'],
  ['BND', 'Vanguard Total Bond', 'etf', 'bonds', 'bond'],
  ['LQD', 'iShares IG Corporate', 'etf', 'bonds', 'bond'],
  ['HYG', 'iShares High Yield', 'etf', 'bonds', 'bond'],
  ['TIP', 'iShares TIPS Bond', 'etf', 'bonds', 'bond'],
  ['SGOV', 'iShares 0-3m Treasury', 'etf', 'bonds', 'bond'],
  // Commodity
  ['GLD', 'SPDR Gold Trust', 'etf', 'metals', 'commodity'],
  ['IAU', 'iShares Gold Trust', 'etf', 'metals', 'commodity'],
  ['SLV', 'iShares Silver Trust', 'etf', 'metals', 'commodity'],
  ['USO', 'United States Oil', 'etf', 'energy', 'commodity'],
  ['UNG', 'US Natural Gas', 'etf', 'energy', 'commodity'],
  ['PDBC', 'Invesco Commodity', 'etf', 'energy', 'commodity'],
  ['COPX', 'Global X Copper Miners', 'etf', 'metals', 'commodity'],
  ['DBA', 'Invesco Agriculture', 'etf', 'consumer', 'commodity'],
  // International
  ['EFA', 'iShares MSCI EAFE', 'etf', 'intl', 'intl'],
  ['EEM', 'iShares MSCI Emerging', 'etf', 'intl', 'intl'],
  ['VWO', 'Vanguard Emerging', 'etf', 'intl', 'intl'],
  ['FXI', 'iShares China Large-Cap', 'etf', 'intl', 'intl'],
  ['EWJ', 'iShares Japan', 'etf', 'intl', 'intl'],
  ['EWZ', 'iShares Brazil', 'etf', 'intl', 'intl'],
  ['INDA', 'iShares MSCI India', 'etf', 'intl', 'intl'],
  ['VGK', 'Vanguard FTSE Europe', 'etf', 'intl', 'intl'],
  // Crypto beta (spot/futures ETFs — not Binance pairs)
  ['IBIT', 'iShares Bitcoin Trust', 'etf', 'defi', 'crypto'],
  ['FBTC', 'Fidelity Wise Bitcoin', 'etf', 'defi', 'crypto'],
  ['GBTC', 'Grayscale Bitcoin Trust', 'etf', 'defi', 'crypto'],
  ['BITO', 'ProShares Bitcoin Strategy', 'etf', 'defi', 'crypto'],
  ['ETHA', 'iShares Ethereum Trust', 'etf', 'defi', 'crypto'],
  // Thematic
  ['ARKK', 'ARK Innovation', 'etf', 'ai', 'thematic'],
  ['BOTZ', 'Global X Robotics', 'etf', 'ai', 'thematic'],
  ['HACK', 'ETFMG Cybersecurity', 'etf', 'ai', 'thematic'],
  ['KWEB', 'KraneShares CSI China Internet', 'etf', 'intl', 'thematic'],
  ['TAN', 'Invesco Solar', 'etf', 'energy', 'thematic'],
  ['LIT', 'Global X Lithium', 'etf', 'energy', 'thematic'],
  ['ITA', 'iShares US Aerospace', 'etf', 'macro', 'thematic'],
  ['XHB', 'SPDR Homebuilders', 'etf', 'housing', 'thematic'],

  // ── Forex ────────────────────────────────────────────────────
  ['EURUSD', 'Euro / Dólar', 'fx', 'macro'],
  ['GBPUSD', 'Libra / Dólar', 'fx', 'macro'],
  ['USDJPY', 'Dólar / Yen', 'fx', 'macro'],
  ['USDCHF', 'Dólar / Franco', 'fx', 'macro'],
  ['USDCAD', 'Dólar / CAD', 'fx', 'macro'],
  ['AUDUSD', 'Dólar Aus / USD', 'fx', 'macro'],
  ['USDMXN', 'Dólar / Peso MXN', 'fx', 'macro'],
  ['USDBRL', 'Dólar / Real', 'fx', 'macro'],

  // ── Índices ──────────────────────────────────────────────────
  ['SPX', 'S&P 500', 'index', 'macro'],
  ['NDX', 'Nasdaq 100', 'index', 'ai'],
  ['DJI', 'Dow Jones 30', 'index', 'macro'],
  ['RUT', 'Russell 2000', 'index', 'macro'],
  ['VIX', 'Volatility Index', 'index', 'macro'],
  ['DXY', 'Dollar Index', 'index', 'macro'],
  ['DAX', 'DAX 40', 'index', 'macro'],
  ['NI225', 'Nikkei 225', 'index', 'macro'],

  // ── Commodities ──────────────────────────────────────────────
  ['XAUUSD', 'Oro (PAXG)', 'commodity', 'metals'],
  ['XAGUSD', 'Plata', 'commodity', 'metals'],
  ['WTI', 'Crudo WTI', 'commodity', 'energy'],
  ['BRENT', 'Crudo Brent', 'commodity', 'energy'],
  ['NATGAS', 'Gas Natural', 'commodity', 'energy'],
  ['COPPER', 'Cobre', 'commodity', 'metals'],
  ['CORN', 'Maíz', 'commodity', 'consumer'],
  ['COFFEE', 'Café', 'commodity', 'consumer'],
];

export const UNIVERSE = RAW.map(([symbol, name, cls, theme, bucket]) => ({
  symbol,
  name,
  assetClass: cls,
  theme,
  etfBucket: cls === 'etf' ? bucket || 'broad' : null,
  live: Object.prototype.hasOwnProperty.call(BINANCE_MAP, symbol),
}));

const BY_SYMBOL = new Map(UNIVERSE.map((a) => [a.symbol, a]));

/** Legacy tickers → current Yahoo symbols (e.g. SPLG renamed to SPYM). */
export const SYMBOL_ALIASES = {
  SPLG: 'SPYM',
};

export function resolveSymbol(symbol) {
  const s = String(symbol || '').toUpperCase();
  return SYMBOL_ALIASES[s] || s;
}

export function getAsset(symbol) {
  const s = resolveSymbol(symbol);
  return BY_SYMBOL.get(s) || null;
}

export function assetClassLabel(id) {
  return ASSET_CLASSES.find((c) => c.id === id)?.label || id;
}

export function assetClassColor(id) {
  return ASSET_CLASSES.find((c) => c.id === id)?.color || 'var(--text-muted)';
}

export function themeLabel(id) {
  return THEMES.find((t) => t.id === id)?.label || id;
}

/** Live symbols only — safe to feed into Binance batch endpoints. */
export const LIVE_SYMBOLS = UNIVERSE.filter((a) => a.live).map((a) => a.symbol);

export const ETF_UNIVERSE = UNIVERSE.filter((a) => a.assetClass === 'etf');

export function searchUniverse(query, { assetClass = null, theme = null, etfBucket = null, limit = 400 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  return UNIVERSE.filter((a) => {
    if (assetClass && a.assetClass !== assetClass) return false;
    if (theme && a.theme !== theme) return false;
    if (etfBucket && a.etfBucket !== etfBucket) return false;
    if (!q) return true;
    return a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q);
  }).slice(0, limit);
}

export function countsByEtfBucket() {
  const out = {};
  ETF_BUCKETS.forEach((b) => {
    out[b.id] = UNIVERSE.filter((a) => a.etfBucket === b.id).length;
  });
  return out;
}

export function etfBucketLabel(id) {
  return ETF_BUCKETS.find((b) => b.id === id)?.label || id;
}

export function countsByClass() {
  const out = {};
  ASSET_CLASSES.forEach((c) => {
    out[c.id] = UNIVERSE.filter((a) => a.assetClass === c.id).length;
  });
  return out;
}

/** LIVE for streamable symbols, REFERENCE for the rest. Never claims fake ticks. */
export function feedLabel(symbol) {
  return getAsset(symbol)?.live ? 'LIVE' : 'REFERENCE';
}
