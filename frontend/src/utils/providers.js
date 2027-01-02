import { useEffect, useState } from 'react';

/**
 * Provider policy for QuantBoard.
 *
 * KEEP vs MIGRATE (2026 research):
 * - Binance public REST/WS: KEEP. No key, real klines + L2, multi-host fallback.
 *   Polygon / Twelve Data / Finnhub do not beat this for crypto tape.
 * - Equities/ETFs: no free L2 tape that is clearly superior. Optional Finnhub
 *   quotes (DELAYED badge) when the backend has FINNHUB_API_KEY set. Never labeled LIVE.
 * - News: KEEP backend RSS (Cointelegraph, Decrypt, CoinDesk, BBC Business, CNBC). No NewsAPI key.
 * - Stream: KEEP DEMO LIVE until LiveKit/Mux/IVS is wired.
 */

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';
const listeners = new Set();
let available = false;
let statusPromise = null;

export function hasFinnhub() {
  return available;
}

export function finnhubUrl(endpoint, params = {}) {
  const query = new URLSearchParams(params).toString();
  return API + '/finnhub/' + endpoint + (query ? '?' + query : '');
}

export function loadFinnhubStatus() {
  if (!statusPromise) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    statusPromise = Promise.resolve()
      .then(() => fetch(API + '/finnhub/status', { signal: ctrl.signal }))
      .then((res) => {
        if (!res.ok) throw new Error('Finnhub status unavailable');
        return res.json();
      })
      .then((data) => {
        available = data?.enabled === true;
        return available;
      })
      .catch(() => {
        available = false;
        statusPromise = null;
        return false;
      })
      .finally(() => {
        clearTimeout(timer);
        listeners.forEach((listener) => listener(available));
      });
  }
  return statusPromise;
}

export function useFinnhubAvailable() {
  const [enabled, setEnabled] = useState(available);
  useEffect(() => {
    listeners.add(setEnabled);
    loadFinnhubStatus().then(setEnabled);
    return () => {
      listeners.delete(setEnabled);
    };
  }, []);
  return enabled;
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
    auth: 'FINNHUB_API_KEY (backend)',
    badge: 'DELAYED',
    decision: 'OVERLAY',
    why: 'Free ~60/min. No sustituye Binance. Solo quotes, nunca L2.',
  },
  {
    id: 'backend',
    label: 'QB Flask',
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
