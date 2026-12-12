import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// `npm run dev` proxies the Admin API to the Hono server (`npm run dev:server`, port 3000),
// which in turn talks to Ghost exactly like production does.
const API_TARGET = process.env.DEV_API_TARGET || 'http://localhost:3000';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg', 'fonts/*.woff2'],
      manifest: {
        name: 'Ghost Admin',
        short_name: 'Ghost',
        description: 'Write, publish and manage your Ghost site.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0A0A0B',
        theme_color: '#0A0A0B',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the app shell, including the lazy editor chunk, so writing works offline.
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: '/index.html',
        // Never treat the Admin API or health check as navigations.
        navigateFallbackDenylist: [/^\/ghost\//, /^\/healthz/, /^\/app-config\.json/],
        // No runtime caching at all: Admin API responses must never be cached.
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    sourcemap: false,
  },
  server: {
    port: 5173,
    proxy: {
      '/ghost/api/admin': { target: API_TARGET, changeOrigin: false },
      '/healthz': { target: API_TARGET },
      '/app-config.json': { target: API_TARGET },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/ghost/api/admin': { target: API_TARGET, changeOrigin: false },
    },
  },
});
