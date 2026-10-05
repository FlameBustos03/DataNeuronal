/**
 * Provider policy for QuantumNeuronalView.
 *
 * KEEP vs MIGRATE (2026 research):
 * - Binance public REST/WS: KEEP. No key, real klines + L2, multi-host fallback.
 *   Polygon / Twelve Data / Finnhub do not beat this for crypto tape.
 * - Equities/ETFs: no free L2 tape that is clearly superior. Optional Finnhub
 *   quotes (DELAYED badge) when REACT_APP_FINNHUB_KEY is set. Never labeled LIVE.
 * - News: KEEP backend RSS (Cointelegraph, Decrypt, CoinDesk, BBC Business, CNBC). No NewsAPI key.
 * - Stream: KEEP DEMO LIVE until LiveKit/Mux/IVS is wired.
 */

export function finnhubKey() {
  const k = String(process.env.REACT_APP_FINNHUB_KEY || '').trim();
  if (!k || k === 'your_finnhub_key') return '';
  return k;
}

export function hasFinnhub() {
  return Boolean(finnhubKey());
}

export const PROVIDERS = [
  {
    id: 'binance',
    label: 'Binance public',
    role: 'Crypto tape · klines · L2',
    auth: 'none',
    badge: 'LIVE',
    decision: 'KEEP',
    why: 'Sin key, WS real, depth L2. Polygon/Finnhub no mejoran crypto aquí.',
  },
  {
    id: 'finnhub',
    label: 'Finnhub quotes',
    role: 'ETF / equity last + calendar (optional)',
    auth: 'REACT_APP_FINNHUB_KEY',
    badge: 'DELAYED',
    decision: 'OVERLAY',
    why: 'Free ~60/min. No sustituye Binance. Solo quotes, nunca L2.',
  },
  {
    id: 'backend',
    label: 'QNV Flask',
    role: 'Health · news RSS · tree seed',
    auth: 'local',
    badge: 'LOCAL',
    decision: 'KEEP',
    why: 'RSS gratis multi-fuente vía Flask. Si cae, el desk crypto sigue.',
  },
  {
    id: 'stream',
    label: 'Broadcast',
    role: 'Lives + clips ≤30s',
    auth: 'none in demo',
    badge: 'DEMO LIVE',
    decision: 'KEEP DEMO',
    why: 'Sin CDN no hay live real. Mentir LIVE sería peor que DEMO.',
  },
];
