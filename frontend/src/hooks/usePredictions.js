import { useState, useEffect } from 'react';
import api from '../utils/api';

/**
 * Legacy Flask forecast. Never invents a DEMO series.
 * Live desk forecast uses velas + indicators in PredictionPanel.
 */
export function usePredictions(activeAsset) {
  const [predictions, setPredictions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState('unknown');
  const [error, setError] = useState(null);
  const [retryToken, setRetryToken] = useState(0);

  const retry = () => setRetryToken((n) => n + 1);

  useEffect(() => {
    if (activeAsset == null) {
      setLoading(false);
      setPredictions(null);
      setSource('skipped');
      setError(null);
      return undefined;
    }

    let cancelled = false;
    const abort = new AbortController();

    const fetchPredictions = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await api.get('/market/predictions', {
          params: { market: activeAsset, days: 7 },
          signal: abort.signal,
        });
        if (cancelled) return;
        const data = response.data || {};
        const preds = Array.isArray(data.predictions) ? data.predictions : [];
        setPredictions({ ...data, predictions: preds });
        setSource(data.source || 'unavailable');
        if (!preds.length) {
          setError(data.reason || 'Sin forecast para este símbolo');
        }
      } catch (err) {
        if (cancelled || err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
        setSource('unavailable');
        setError('Forecast API offline');
        setPredictions({ market: activeAsset, source: 'unavailable', predictions: [] });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchPredictions();
    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [activeAsset, retryToken]);

  return { predictions, loading, source, error, retry };
}
