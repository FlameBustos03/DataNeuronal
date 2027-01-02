import { useState, useEffect } from 'react';
import api from '../utils/api';

export function useMarketData() {
  const [marketData, setMarketData] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchMarketData = async () => {
      setLoading(true);
      try {
        const response = await api.get('/market/usd-oil');
        setMarketData({
          'USD/OIL': response.data
        });
        setError(null);
      } catch (err) {
        console.error('Error fetching market data:', err);
        setError(err.message);
        setMarketData({});
      } finally {
        setLoading(false);
      }
    };

    fetchMarketData();
    const interval = setInterval(fetchMarketData, 30000); // Refresh every 30s

    return () => clearInterval(interval);
  }, []);

  return { marketData, loading, error };
}
