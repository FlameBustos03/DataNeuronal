import { useCallback, useEffect, useState } from 'react';
import { RSI_LIVE_PACK, fetchKlinePack } from './useLiveMarket';

/**
 * Periodic REST klines for a small LIVE universe (screener + structure alerts).
 */
export function useKlinePack(symbols = RSI_LIVE_PACK, { interval = '1h', limit = 80, refreshMs = 60_000 } = {}) {
  const [candlesBySymbol, setCandlesBySymbol] = useState({});
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [retryToken, setRetryToken] = useState(0);
  const key = (symbols || []).join(',');

  const retry = useCallback(() => setRetryToken((n) => n + 1), []);

  useEffect(() => {
    const list = key ? key.split(',').filter(Boolean) : [];
    if (!list.length) {
      setCandlesBySymbol({});
      setStatus('idle');
      return undefined;
    }
    let cancelled = false;
    const abort = new AbortController();

    const load = async () => {
      setStatus((s) => (s === 'live' ? 'live' : 'loading'));
      try {
        const pack = await fetchKlinePack(list, { interval, limit, signal: abort.signal });
        if (cancelled) return;
        setCandlesBySymbol(pack);
        setUpdatedAt(Date.now());
        setError(null);
        setStatus(Object.keys(pack).length ? 'live' : 'empty');
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(err?.message || 'Klines pack offline');
        setStatus('error');
      }
    };

    load();
    const id = setInterval(load, refreshMs);
    return () => {
      cancelled = true;
      abort.abort();
      clearInterval(id);
    };
  }, [key, interval, limit, refreshMs, retryToken]);

  return { candlesBySymbol, status, error, updatedAt, retry };
}
