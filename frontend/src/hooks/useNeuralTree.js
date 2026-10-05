import { useState, useEffect, useMemo } from 'react';
import { buildSubtreeGraph } from '../utils/treeGraph';
import { fetch24hStats, BINANCE_MAP } from './useLiveMarket';

/**
 * Neural Tree with professional subtrees.
 * - Graph is built locally (Crypto / Forex / Commodities / Indices / Momentum / Risk)
 * - Live 24h stats heat the asset nodes (Binance)
 * - No Flask USD/OIL socket — that feed was a random walk
 */
export function useNeuralTree() {
  const [liveStats, setLiveStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [source, setSource] = useState('loading');
  const [retryToken, setRetryToken] = useState(0);

  const retry = () => setRetryToken((n) => n + 1);

  const { nodes, connections, subtrees } = useMemo(
    () => buildSubtreeGraph(liveStats),
    [liveStats]
  );

  useEffect(() => {
    let isMounted = true;
    const abort = new AbortController();

    setLoading(true);
    setError(null);
    setSource('loading');

    const loadStats = async () => {
      const symbols = Object.keys(BINANCE_MAP);
      try {
        const stats = await fetch24hStats(symbols, { signal: abort.signal });
        if (!isMounted) return;
        setLiveStats(stats || {});
        setSource(Object.keys(stats || {}).length ? 'live' : 'structure');
        setError(null);
      } catch (err) {
        if (!isMounted || err?.name === 'AbortError') return;
        setLiveStats({});
        setSource('structure');
        setError('Live heat offline — subárboles estructurales activos');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadStats();
    const id = setInterval(loadStats, 45000);

    return () => {
      isMounted = false;
      abort.abort();
      clearInterval(id);
    };
  }, [retryToken]);

  return {
    nodes,
    connections,
    subtrees,
    loading,
    error,
    source,
    liveStats,
    retry,
  };
}
