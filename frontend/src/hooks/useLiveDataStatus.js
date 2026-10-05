import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';

const API = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

/**
 * Tracks backend market data_source (live | simulated) and last update time.
 * Polls /market/live (preferred) and falls back to /health.
 */
export function useLiveDataStatus(pollMs = 10000) {
  const [state, setState] = useState({
    dataSource: 'unknown', // live | simulated | unknown
    lastUpdate: null,
    price: null,
    symbol: null,
    loading: true,
    error: null,
  });

  const refresh = useCallback(async (signal) => {
    try {
      const { data } = await axios.get(`${API}/market/live`, {
        timeout: 10000,
        signal,
      });
      const ws = data?.websocket || {};
      const src =
        ws.data_source ||
        data?.data_source ||
        (Object.keys(data?.assets || {}).length ? 'live' : 'simulated');
      const next = {
        dataSource: src === 'live' ? 'live' : src === 'simulated' ? 'simulated' : 'unknown',
        lastUpdate: ws.timestamp || data?.fetched_at || new Date().toISOString(),
        price: ws.price ?? null,
        symbol: 'CL=F',
        loading: false,
        error: null,
      };
      setState((prev) =>
        prev.dataSource === next.dataSource &&
        prev.lastUpdate === next.lastUpdate &&
        prev.price === next.price
          ? prev
          : next
      );
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      // Fallback: health endpoint
      try {
        const { data } = await axios.get(`${API}/health`, { timeout: 6000, signal });
        setState({
          dataSource:
            data?.market_data_source === 'live'
              ? 'live'
              : data?.market_data_source === 'simulated'
              ? 'simulated'
              : 'unknown',
          lastUpdate: data?.timestamp || null,
          price: data?.market_price ?? null,
          symbol: 'CL=F',
          loading: false,
          error: null,
        });
      } catch (e2) {
        if (e2?.name === 'CanceledError' || e2?.code === 'ERR_CANCELED') return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: 'offline',
          dataSource: prev.dataSource === 'unknown' ? 'unknown' : prev.dataSource,
        }));
      }
    }
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    refresh(abort.signal);
    const id = setInterval(() => refresh(abort.signal), pollMs);
    return () => {
      abort.abort();
      clearInterval(id);
    };
  }, [pollMs, refresh]);

  return state;
}

export default useLiveDataStatus;
