import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

/**
 * CRA → Vite. Keep port 3000 and proxy API/socket to Flask :5001.
 * REACT_APP_* env names preserved via define (also accepts VITE_* aliases).
 * Does not print env values.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['REACT_APP_', 'VITE_']);
  const apiProxy = process.env.QB_API_PROXY || 'http://127.0.0.1:5001';
  const pick = (...keys) => {
    for (const k of keys) {
      if (env[k] != null && env[k] !== '') return env[k];
    }
    return '';
  };

  return {
    plugins: [react({ include: '**/*.{js,jsx,ts,tsx}' })],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      port: 3000,
      strictPort: true,
      host: '127.0.0.1',
      proxy: {
        '/api': {
          target: apiProxy,
          changeOrigin: true,
        },
        '/socket.io': {
          target: apiProxy,
          ws: true,
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: 3000,
      strictPort: true,
    },
    build: {
      outDir: 'build',
      sourcemap: false,
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
      'process.env.REACT_APP_API_URL': JSON.stringify(pick('REACT_APP_API_URL', 'VITE_API_URL')),
      'process.env.REACT_APP_SOCKET_URL': JSON.stringify(pick('REACT_APP_SOCKET_URL', 'VITE_SOCKET_URL')),
      'process.env.REACT_APP_FINNHUB_KEY': JSON.stringify(pick('REACT_APP_FINNHUB_KEY', 'VITE_FINNHUB_KEY')),
      'process.env.REACT_APP_LIVEKIT_URL': JSON.stringify(pick('REACT_APP_LIVEKIT_URL', 'VITE_LIVEKIT_URL')),
      'process.env.REACT_APP_STREAM_MODE': JSON.stringify(pick('REACT_APP_STREAM_MODE', 'VITE_STREAM_MODE')),
    },
    test: {
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.{test,spec}.{js,jsx}'],
      css: false,
      setupFiles: ['./src/setupTests.js'],
    },
  };
});
