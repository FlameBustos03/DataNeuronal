import { useCallback, useEffect, useRef, useState } from 'react';
import { fetch24hStats } from './useLiveMarket';
import { LIVE_SYMBOLS } from '../utils/universe';

/**
 * Shared 24h book for the whole desk (Heatmap, Intel, Markets browser).
 * One fetch per interval, aborts on unmount, keeps last good data on error
 * so a flap never blanks a section.
 */
export function useMarketStats({ symbols = LIVE_SYMBOLS, intervalMs = 30_000 } = {}) {
  const [stats, setStats] = useState({});
  const [status, setStatus] = useState('loading'); // loading | live | stale | error
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [token, setToken] = useState(0);
  const hasData = useRef(false);
  const key = symbols.join(',');

  const retry = useCallback(() => setToken((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    const abort = new AbortController();
    const list = key ? key.split(',') : [];

    const load = async () => {
      if (!list.length) {
        setStatus('error');
        setError('Sin símbolos live configurados');
        return;
      }
      try {
        const next = await fetch24hStats(list, { signal: abort.signal });
        if (cancelled) return;
        const count = Object.keys(next || {}).length;
        if (count) {
          hasData.current = true;
          setStats(next);
          setUpdatedAt(Date.now());
          setStatus('live');
          setError('');
        } else if (!hasData.current) {
          setStatus('error');
          setError('El feed 24h no devolvió datos');
        } else {
          setStatus('stale');
        }
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setStatus(hasData.current ? 'stale' : 'error');
        setError(
          hasData.current
            ? 'Feed 24h intermitente — mostrando último dato bueno'
            : 'Feed 24h offline'
        );
      }
    };

    setStatus((prev) => (prev === 'live' ? 'live' : 'loading'));
    load();
    const id = setInterval(load, intervalMs);

    return () => {
      cancelled = true;
      abort.abort();
      clearInterval(id);
    };
  }, [key, intervalMs, token]);

  return { stats, status, error, updatedAt, retry };
}
