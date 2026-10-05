/**
 * Storage utility for persistent data management
 * Handles localStorage with fallback and error handling
 */

const STORAGE_PREFIX = 'neuraltree_';

export const StorageManager = {
  /**
   * Set a value in localStorage
   */
  set: (key, value) => {
    try {
      const serialized = JSON.stringify(value);
      localStorage.setItem(STORAGE_PREFIX + key, serialized);
      return true;
    } catch (error) {
      console.error(`Storage set error (${key}):`, error);
      return false;
    }
  },

  /**
   * Get a value from localStorage
   */
  get: (key, defaultValue = null) => {
    try {
      const item = localStorage.getItem(STORAGE_PREFIX + key);
      return item ? JSON.parse(item) : defaultValue;
    } catch (error) {
      console.error(`Storage get error (${key}):`, error);
      return defaultValue;
    }
  },

  /**
   * Remove a value from localStorage
   */
  remove: (key) => {
    try {
      localStorage.removeItem(STORAGE_PREFIX + key);
      return true;
    } catch (error) {
      console.error(`Storage remove error (${key}):`, error);
      return false;
    }
  },

  /**
   * Clear all storage
   */
  clear: () => {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(STORAGE_PREFIX)) {
          localStorage.removeItem(key);
        }
      });
      return true;
    } catch (error) {
      console.error('Storage clear error:', error);
      return false;
    }
  },

  /**
   * Get all stored items
   */
  getAll: () => {
    try {
      const items = {};
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith(STORAGE_PREFIX)) {
          const cleanKey = key.replace(STORAGE_PREFIX, '');
          items[cleanKey] = JSON.parse(localStorage.getItem(key));
        }
      });
      return items;
    } catch (error) {
      console.error('Storage getAll error:', error);
      return {};
    }
  },

  /**
   * Persist order history
   */
  saveOrder: (order) => {
    try {
      const orders = StorageManager.get('orders', []);
      orders.push({
        ...order,
        timestamp: new Date().toISOString()
      });
      StorageManager.set('orders', orders);
      return true;
    } catch (error) {
      console.error('Save order error:', error);
      return false;
    }
  },

  /**
   * Get order history
   */
  getOrders: (limit = 100) => {
    const orders = StorageManager.get('orders', []);
    return orders.slice(-limit);
  },

  /**
   * Persist user preferences
   */
  savePreferences: (preferences) => {
    return StorageManager.set('preferences', preferences);
  },

  /**
   * Get user preferences
   */
  getPreferences: () => {
    return StorageManager.get('preferences', {
      theme: 'dark',
      notifications: true,
      soundEnabled: false,
      refreshRate: 2000
    });
  },

  /**
   * Save alert settings
   */
  saveAlerts: (alerts) => {
    return StorageManager.set('alerts', alerts);
  },

  /**
   * Get alert settings
   */
  getAlerts: () => {
    return StorageManager.get('alerts', []);
  },

  /**
   * Save price history for export
   */
  savePriceHistory: (market, prices) => {
    const key = `price_history_${market}`;
    const existing = StorageManager.get(key, []);
    const combined = [...existing, ...prices].slice(-1000); // Keep last 1000
    return StorageManager.set(key, combined);
  },

  /**
   * Get price history
   */
  getPriceHistory: (market) => {
    return StorageManager.get(`price_history_${market}`, []);
  }
};

export default StorageManager;
