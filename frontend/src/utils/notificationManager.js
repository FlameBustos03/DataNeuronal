/**
 * Notification Manager
 * Gestiona notificaciones con almacenamiento y cleanup automático
 */

const STORAGE_KEY = 'neural_tree_notifications';
const CLEANUP_KEY = 'neural_tree_last_cleanup';
const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 horas

export const NotificationManager = {
  /**
   * Agregar notificación
   */
  add: (notification) => {
    const notifications = NotificationManager.getAll();
    const newNotification = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      ...notification
    };
    notifications.push(newNotification);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
    return newNotification;
  },

  /**
   * Obtener todas las notificaciones
   */
  getAll: () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      console.error('Error getting notifications:', e);
      return [];
    }
  },

  /**
   * Obtener notificaciones recientes (últimas 24 horas)
   */
  getRecent: () => {
    const all = NotificationManager.getAll();
    const now = new Date().getTime();
    const oneDayAgo = now - (24 * 60 * 60 * 1000);

    return all.filter(notif => {
      const notifTime = new Date(notif.timestamp).getTime();
      return notifTime > oneDayAgo;
    });
  },

  /**
   * Eliminar notificación por ID
   */
  remove: (id) => {
    const notifications = NotificationManager.getAll();
    const filtered = notifications.filter(n => n.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  },

  /**
   * Limpiar notificaciones antiguas (> 24 horas)
   */
  cleanup: () => {
    const now = new Date().getTime();
    const lastCleanup = localStorage.getItem(CLEANUP_KEY);
    
    // Solo limpiar si pasaron 24 horas desde la última limpieza
    if (lastCleanup && now - parseInt(lastCleanup) < CLEANUP_INTERVAL_MS) {
      return;
    }

    const all = NotificationManager.getAll();
    const oneDayAgo = now - (24 * 60 * 60 * 1000);

    const cleaned = all.filter(notif => {
      const notifTime = new Date(notif.timestamp).getTime();
      return notifTime > oneDayAgo;
    });

    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    localStorage.setItem(CLEANUP_KEY, now.toString());
  },

  /**
   * Limpiar todas las notificaciones
   */
  clearAll: () => {
    localStorage.removeItem(STORAGE_KEY);
  },

  /**
   * Inicializar cleanup automático
   */
  initAutoCleanup: () => {
    NotificationManager.cleanup();
    setInterval(() => NotificationManager.cleanup(), CLEANUP_INTERVAL_MS);
  }
};

export default NotificationManager;


/** Browser Notification API helpers (toast remains primary fallback). */
export async function requestBrowserPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return 'denied';
  }
}

export function pushBrowserNotification(title, body, opts = {}) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const n = new Notification(title, {
      body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: opts.tag || 'qnv-alert',
      renotify: true,
      silent: Boolean(opts.silent),
    });
    if (opts.onClick) n.onclick = opts.onClick;
    setTimeout(() => {
      try { n.close(); } catch { /* noop */ }
    }, opts.ttlMs || 8000);
    return true;
  } catch {
    return false;
  }
}

// Attach onto manager for convenience
NotificationManager.requestBrowserPermission = requestBrowserPermission;
NotificationManager.pushBrowser = pushBrowserNotification;

