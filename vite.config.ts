import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'sw-offline-media.js',
        ],
        manifest: {
          id: '/',
          name: 'سينما+ — أفلام ومسلسلات بدون إعلانات',
          short_name: 'سينما+',
          description: 'منصة عربية عصرية لمشاهدة وتحميل أحدث الأفلام والمسلسلات العربية والآسيوية والعالمية والأنمي بدون إعلانات.',
          theme_color: '#08080a',
          background_color: '#08080a',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          lang: 'ar',
          dir: 'rtl',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-offline-media.js'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallbackDenylist: [/^\/api\//, /^\/offline-hls\//],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          runtimeCaching: [
            {
              // Cache SPA navigation routes & HTML shell so offline opening works smoothly
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'app-pages-cache',
                networkTimeoutSeconds: 3,
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Cache JS/CSS modules & chunks (important for both prod chunks and dev mode offline)
              urlPattern: ({ request, url }) =>
                url.origin === self.location.origin &&
                (request.destination === 'script' ||
                  request.destination === 'style' ||
                  url.pathname.startsWith('/src/') ||
                  url.pathname.startsWith('/assets/')),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'app-code-cache',
                networkTimeoutSeconds: 3,
                expiration: { maxEntries: 180, maxAgeSeconds: 60 * 60 * 24 * 14 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Cache catalog & detail API responses so browse views work offline
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                (url.pathname.startsWith('/api/catalog/') || url.pathname.startsWith('/api/detail/')),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'api-catalog-cache',
                expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 7 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Cache proxied posters and external artwork for offline cards
              urlPattern: ({ url }) =>
                (url.origin === self.location.origin && url.pathname.startsWith('/api/img')) ||
                /^https:\/\/images\.metahub\.space\/.*/i.test(url.href) ||
                /^https:\/\/media\d*\.elcinema\.com\/.*/i.test(url.href) ||
                /^https:\/\/s4\.anilist\.co\/.*/i.test(url.href),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'media-artwork-cache',
                expiration: { maxEntries: 250, maxAgeSeconds: 60 * 60 * 24 * 21 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          // Use classic worker in dev so importScripts('/sw-offline-media.js') succeeds without TypeError
          enabled: true,
          type: 'classic',
        },
      }),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
