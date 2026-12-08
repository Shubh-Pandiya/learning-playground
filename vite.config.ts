import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { autoUpdate } from './scripts/auto-update.ts';

// Fixed host + port: progress lives in localStorage, which is per-origin.
// Changing the port would make saved progress "disappear".
export const PORT = 5199;

// Hosted build (GitHub Pages): LP_BASE=/learning-playground/ npm run build.
// Local `npm start` / build / preview stay at "/" with no service worker, so a stale SW can
// never hijack the dev server on localhost:5199.
const BASE = process.env.LP_BASE || '/';
const HOSTED = BASE !== '/';
let outDir = path.resolve('dist');

const MB = 1024 * 1024;

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    autoUpdate(),
    VitePWA({
      disable: !HOSTED,
      registerType: 'autoUpdate',
      injectRegister: false, // registered in src/main.tsx (virtual:pwa-register)
      includeAssets: ['icon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Learning Playground — DSA, System Design & Data Engineering',
        short_name: 'Playground',
        description:
          'Drag-and-drop playgrounds for DSA patterns, system design, Kafka, SQL and data modelling. Progress stays in your browser.',
        theme_color: '#1f1b16',
        background_color: '#f4ebe0',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell + all route chunks precached → works offline after the first visit.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
        globIgnores: ['404.html', '**/firebase-sync-*.js'],
        maximumFileSizeToCacheInBytes: 8 * MB,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // PGlite's ~16 MB wasm/data are cached on first use of the SQL module, not at install.
        runtimeCaching: [
          {
            urlPattern: /\.(?:wasm|data|tar\.gz)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'pglite-assets', expiration: { maxEntries: 20 } },
          },
          {
            // Optional Firebase SDK: prepared on startup only when cloud sync is configured.
            urlPattern: /\/assets\/firebase-sync-[^/]+\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'cloud-sync', expiration: { maxEntries: 4 } },
          },
        ],
      },
    }),
    {
      // GitHub Pages serves 404.html for unknown paths: make it the SPA so deep links work.
      name: 'lp:spa-404',
      apply: 'build',
      configResolved(c) {
        outDir = path.resolve(c.root, c.build.outDir);
      },
      closeBundle() {
        if (!HOSTED) return;
        const dist = outDir;
        if (fs.existsSync(path.join(dist, 'index.html')))
          fs.copyFileSync(path.join(dist, 'index.html'), path.join(dist, '404.html'));
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // PGlite (Postgres in WASM) loads its .wasm/.data assets relative to its own module URL;
  // pre-bundling would break those URLs.
  optimizeDeps: {
    exclude: ['@electric-sql/pglite'],
  },
  worker: {
    format: 'es',
  },
  server: {
    host: 'localhost',
    port: PORT,
    strictPort: true,
    watch: { ignored: ['**/.tools/**', '**/dist/**'] },
  },
  preview: {
    host: 'localhost',
    port: PORT,
    strictPort: true,
  },
});
