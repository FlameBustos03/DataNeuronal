import axios from 'axios';
import { io as socketIO } from 'socket.io-client';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';
const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5001';

// ==================== REST API Client ====================

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Response interceptor — silence intentional aborts (nav/unmount)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const aborted =
      error?.code === 'ERR_CANCELED' ||
      error?.name === 'CanceledError' ||
      error?.name === 'AbortError';
    if (!aborted) {
      console.warn('API Error:', error?.response?.status || error?.message || error);
    }
    return Promise.reject(error);
  }
);

// ==================== Market Data API ====================

export const MarketAPI = {
  getUSDOilData: (period = '1y') => 
    api.get('/market/usd-oil', { params: { period } }),
  
  getPredictions: (market = 'USD/OIL', days = 7) => 
    api.get('/market/predictions', { params: { market, days } }),
  
  getRSI: (prices, period = 14) => 
    api.post('/indicators/rsi', { prices, period }),
  
  getEMA: (prices, period = 12) => 
    api.post('/indicators/ema', { prices, period }),
  
  getNeuralTreeNodes: (market = 'USD/OIL') => 
    api.get('/tree/nodes', { params: { market } }),
  
  getNeuralTreeConnections: () => 
    api.get('/tree/connections'),
  
  getHealth: () => 
    api.get('/health'),

  getSignals: () => api.get('/analysis/signals'),
  getCorrelation: (markets) => api.post('/analysis/correlation', { markets }),
  getAdvancedAnalysis: (payload) => api.post('/analysis/advanced', payload),
  getPerformanceSummary: () => api.get('/performance/summary'),
  getBacktest: (symbol = 'BTC', horizon = 1) =>
    api.get('/analysis/backtest', { params: { symbol, horizon } }),
};

// ==================== WebSocket Client ====================

class WebSocketManager {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectDelay = 1000;
    this.maxReconnectDelay = 10000;
  }

  connect() {
    return new Promise((resolve, reject) => {
      try {
        this.socket = socketIO(SOCKET_URL, {
          reconnection: true,
          reconnectionDelay: this.reconnectDelay,
          reconnectionDelayMax: this.maxReconnectDelay,
          reconnectionAttempts: this.maxReconnectAttempts,
          transports: ['websocket', 'polling'],
          secure: window.location.protocol === 'https:'
        });

        this.socket.on('connect', () => {
          if (process.env.NODE_ENV === 'development') console.debug('[ws] connected');
          this.isConnected = true;
          this.reconnectAttempts = 0;
          this.emit('connected');
          resolve();
        });

        this.socket.on('disconnect', (reason) => {
          if (process.env.NODE_ENV === 'development') console.debug('[ws] disconnected', reason);
          this.isConnected = false;
          this.emit('disconnected', reason);
        });

        this.socket.on('connect_error', (error) => {
          this.reconnectAttempts++;
          if (process.env.NODE_ENV === 'development') console.debug('[ws] connect_error', error?.message || error);
          this.emit('connectError', error);
        });

        this.socket.on('market_update', (data) => {
          this.emit('marketUpdate', data);
        });

        this.socket.on('market_event', (data) => {
          this.emit('marketEvent', data);
        });

        this.socket.on('error', (error) => {
          if (process.env.NODE_ENV === 'development') console.debug('[ws] error', error);
          this.emit('error', error);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.isConnected = false;
    }
  }

  subscribe(room) {
    if (this.socket) {
      this.socket.emit('join', { room });
    }
  }

  unsubscribe(room) {
    if (this.socket) {
      this.socket.emit('leave', { room });
    }
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      const callbacks = this.listeners.get(event);
      const index = callbacks.indexOf(callback);
      if (index > -1) {
        callbacks.splice(index, 1);
      }
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => callback(data));
    }
  }
}

export const wsManager = new WebSocketManager();

// ==================== Analytical Functions ====================

export const AnalyticsUtils = {
  calculateTrendStrength: (rsi) => {
    if (rsi > 70) return { trend: 'Overbought', color: '#ef5350', strength: 'Strong' };
    if (rsi < 30) return { trend: 'Oversold', color: '#26a69a', strength: 'Strong' };
    if (rsi > 60) return { trend: 'Bullish', color: '#4caf50', strength: 'Moderate' };
    if (rsi < 40) return { trend: 'Bearish', color: '#ff9800', strength: 'Moderate' };
    return { trend: 'Neutral', color: '#2196f3', strength: 'Weak' };
  },

  calculateVolatility: (prices) => {
    if (!prices || prices.length < 2) return 0;
    const returns = [];
    for (let i = 1; i < prices.length; i++) {
      returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
    }
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
    return Math.sqrt(variance) * 100;
  },

  calculateSMA: (prices, period) => {
    const sma = [];
    for (let i = period - 1; i < prices.length; i++) {
      const sum = prices.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
      sma.push(sum / period);
    }
    return sma;
  },

  calculateEMA: (prices, period) => {
    const ema = [];
    const multiplier = 2 / (period + 1);
    let previousEMA = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    for (let i = period; i < prices.length; i++) {
      const currentEMA = (prices[i] - previousEMA) * multiplier + previousEMA;
      ema.push(currentEMA);
      previousEMA = currentEMA;
    }
    return ema;
  }
};

export default api;
