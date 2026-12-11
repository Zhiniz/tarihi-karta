import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' — сайт работает и на GitHub Pages (https://<user>.github.io/<repo>/), и из папки dist без сервера.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: { input: { main: 'index.html', admin: 'admin.html' } },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'Тарихи карта — Қазақстан тарихы',
        short_name: 'Тарихи карта',
        description: 'Қазақстан тарихының тұлғалары картада. НЗМ, 9–10-сынып, ВСО-ға дайындық.',
        lang: 'kk',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0b5d52',
        theme_color: '#0b5d52',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,json,svg,png,webp,ico}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/admin\.html$/],
        maximumFileSizeToCacheInBytes: 3_000_000,
        runtimeCaching: [
          {
            // тайлы OSM: только то, что пользователь уже просматривал, с лимитом (политика OSM)
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 14 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
