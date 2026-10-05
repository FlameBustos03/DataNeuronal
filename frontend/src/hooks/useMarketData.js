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
        // Provide mock data for development
        setMarketData({
          'USD/OIL': {
            market: 'USD/OIL',
            current_price: 75.45,
            high: 76.82,
            low: 74.20,
            volume: 2500000,
            indicators: {
              rsi: 65,
              ema_9: 75.12,
              ema_21: 74.80,
              volume_flow: 2450000
            },
            historical: {
              dates: Array.from({ length: 60 }, (_, i) => {
                const d = new Date();
                d.setDate(d.getDate() - (60 - i));
                return d.toISOString().split('T')[0];
              }),
              prices: Array.from({ length: 60 }, (_, i) => 70 + Math.sin(i / 10) * 5 + Math.random() * 2),
              rsi: Array.from({ length: 60 }, () => 30 + Math.random() * 40),
              ema_9: Array.from({ length: 60 }, (_, i) => 72 + Math.sin(i / 15) * 3),
              ema_21: Array.from({ length: 60 }, (_, i) => 72 + Math.sin(i / 20) * 2),
              volume: Array.from({ length: 60 }, () => 2000000 + Math.random() * 1000000)
            }
          }
        });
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
