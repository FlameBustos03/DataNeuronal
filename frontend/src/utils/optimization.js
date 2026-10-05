/**
 * Responsive Design & Mobile Optimization Utilities
 */

export const ResponsiveUtils = {
  /**
   * Media query breakpoints
   */
  breakpoints: {
    mobile: '480px',
    tablet: '768px',
    desktop: '1024px',
    wide: '1440px',
    ultrawide: '1920px'
  },

  /**
   * Media query templates
   */
  media: {
    mobile: (css) => `@media (max-width: 479px) { ${css} }`,
    tablet: (css) => `@media (max-width: 767px) { ${css} }`,
    desktop: (css) => `@media (min-width: 1024px) { ${css} }`,
    wide: (css) => `@media (min-width: 1440px) { ${css} }`,
    landscape: (css) => `@media (orientation: landscape) { ${css} }`,
    portrait: (css) => `@media (orientation: portrait) { ${css} }`,
    touch: (css) => `@media (hover: none) { ${css} }`,
    hover: (css) => `@media (hover: hover) { ${css} }`
  },

  /**
   * Check if device is mobile
   */
  isMobile: () => {
    return typeof window !== 'undefined' && window.innerWidth <= 768;
  },

  /**
   * Check if device is touch-enabled
   */
  isTouchDevice: () => {
    return (
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || navigator.msMaxTouchPoints > 0)
    );
  },

  /**
   * Check viewport width
   */
  getViewportWidth: () => {
    return typeof window !== 'undefined' ? window.innerWidth : null;
  },

  /**
   * Check viewport height
   */
  getViewportHeight: () => {
    return typeof window !== 'undefined' ? window.innerHeight : null;
  },

  /**
   * Get device orientation
   */
  getOrientation: () => {
    if (typeof window === 'undefined') return null;
    return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
  },

  /**
   * Throttle function for performance
   */
  throttle: (func, limit) => {
    let inThrottle;
    return function (...args) {
      if (!inThrottle) {
        func.apply(this, args);
        inThrottle = true;
        setTimeout(() => (inThrottle = false), limit);
      }
    };
  },

  /**
   * Debounce function for optimization
   */
  debounce: (func, delay) => {
    let timeoutId;
    return function (...args) {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
  },

  /**
   * Request animation frame with fallback
   */
  requestFrame: (callback) => {
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      return window.requestAnimationFrame(callback);
    }
    return setTimeout(callback, 1000 / 60);
  },

  /**
   * Cancel animation frame
   */
  cancelFrame: (id) => {
    if (typeof window !== 'undefined' && window.cancelAnimationFrame) {
      window.cancelAnimationFrame(id);
    } else {
      clearTimeout(id);
    }
  },

  /**
   * Lazy load images
   */
  lazyLoadImages: () => {
    if (typeof window === 'undefined') return;

    if ('IntersectionObserver' in window) {
      const imageObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const img = entry.target;
            img.src = img.dataset.src;
            img.classList.add('loaded');
            imageObserver.unobserve(img);
          }
        });
      });

      document.querySelectorAll('img[data-src]').forEach(img => {
        imageObserver.observe(img);
      });
    }
  },

  /**
   * Optimize large lists with virtualization
   */
  getVisibleItems: (items, itemHeight, containerHeight, scrollTop) => {
    const startIndex = Math.floor(scrollTop / itemHeight);
    const endIndex = Math.ceil((scrollTop + containerHeight) / itemHeight);
    return items.slice(Math.max(0, startIndex), Math.min(items.length, endIndex));
  },

  /**
   * Preload resources
   */
  preloadResource: (url, type = 'script') => {
    if (typeof document === 'undefined') return;

    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = type;
    link.href = url;
    document.head.appendChild(link);
  },

  /**
   * Get safe padding for notch devices
   */
  getSafeAreaInsets: () => {
    if (typeof window === 'undefined') return { top: 0, bottom: 0, left: 0, right: 0 };

    const css = window.getComputedStyle(document.documentElement);
    return {
      top: parseInt(css.getPropertyValue('env(safe-area-inset-top)')) || 0,
      bottom: parseInt(css.getPropertyValue('env(safe-area-inset-bottom)')) || 0,
      left: parseInt(css.getPropertyValue('env(safe-area-inset-left)')) || 0,
      right: parseInt(css.getPropertyValue('env(safe-area-inset-right)')) || 0
    };
  }
};

/**
 * Performance monitoring utilities
 */
export const PerformanceUtils = {
  /**
   * Measure render time
   */
  measureRender: (componentName) => {
    const startTime = performance.now();
    
    return {
      end: () => {
        const endTime = performance.now();
        const duration = (endTime - startTime).toFixed(2);
        console.log(`⏱️ ${componentName} rendered in ${duration}ms`);
        return duration;
      }
    };
  },

  /**
   * Monitor memory usage
   */
  getMemoryUsage: () => {
    if (typeof performance === 'undefined' || !performance.memory) {
      return null;
    }

    return {
      usedJSHeapSize: (performance.memory.usedJSHeapSize / 1048576).toFixed(2) + ' MB',
      totalJSHeapSize: (performance.memory.totalJSHeapSize / 1048576).toFixed(2) + ' MB',
      jsHeapSizeLimit: (performance.memory.jsHeapSizeLimit / 1048576).toFixed(2) + ' MB'
    };
  },

  /**
   * Log performance metrics
   */
  logMetrics: () => {
    if (typeof window === 'undefined' || !window.performance) return;

    const navigation = performance.getEntriesByType('navigation')[0];
    const paint = performance.getEntriesByType('paint');

    console.log('📊 Performance Metrics:');
    console.log(`  DNS: ${navigation.domainLookupEnd - navigation.domainLookupStart}ms`);
    console.log(`  TCP: ${navigation.connectEnd - navigation.connectStart}ms`);
    console.log(`  Request: ${navigation.responseStart - navigation.requestStart}ms`);
    console.log(`  Response: ${navigation.responseEnd - navigation.responseStart}ms`);
    console.log(`  DOM Interactive: ${navigation.domInteractive - navigation.fetchStart}ms`);
    console.log(`  DOM Complete: ${navigation.domComplete - navigation.fetchStart}ms`);
    console.log(`  Load Complete: ${navigation.loadEventEnd - navigation.fetchStart}ms`);

    paint.forEach(p => {
      console.log(`  ${p.name}: ${p.startTime.toFixed(2)}ms`);
    });
  },

  /**
   * Check if animation is preferred
   */
  prefersReducedMotion: () => {
    return typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },

  /**
   * Check color scheme preference
   */
  prefersDarkMode: () => {
    return typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
};

/**
 * Network status monitoring
 */
export const NetworkUtils = {
  /**
   * Check if online
   */
  isOnline: () => {
    return typeof navigator !== 'undefined' && navigator.onLine;
  },

  /**
   * Get connection type
   */
  getConnectionType: () => {
    if (typeof navigator === 'undefined') return 'unknown';

    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return connection ? connection.effectiveType : 'unknown';
  },

  /**
   * Get connection speed
   */
  getConnectionSpeed: () => {
    const type = NetworkUtils.getConnectionType();
    const speeds = {
      '4g': 100,
      '3g': 10,
      '2g': 1,
      'slow-2g': 0.5,
      'unknown': 50
    };
    return speeds[type] || 50;
  },

  /**
   * Is connection slow
   */
  isSlowConnection: () => {
    const speed = NetworkUtils.getConnectionSpeed();
    return speed < 10;
  }
};

export default {
  ResponsiveUtils,
  PerformanceUtils,
  NetworkUtils
};
