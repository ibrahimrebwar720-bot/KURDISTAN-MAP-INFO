import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function resolveAndBumpAppVersion(command: string): string {
  const versionFile = path.resolve(import.meta.dirname || '.', 'version.json');
  let version = { major: 1, minor: 0, patch: 0 };
  try {
    const raw = fs.readFileSync(versionFile, 'utf-8');
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.major === 'number' &&
      typeof parsed?.minor === 'number' &&
      typeof parsed?.patch === 'number'
    ) {
      version = {
        major: parsed.major,
        minor: parsed.minor,
        patch: parsed.patch,
      };
    }
  } catch {
    // fallback to 1.0.0
  }

  if (command === 'build') {
    version.patch += 1;
    try {
      fs.writeFileSync(versionFile, JSON.stringify(version, null, 2) + '\n', 'utf-8');
    } catch {
      // ignore read-only FS
    }
  }

  return `${version.major}.${version.minor}.${version.patch}`;
}

export default defineConfig(({ command }) => {
  const appVersion = resolveAndBumpAppVersion(command);
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['clean-logo-white.svg', 'clean-logo-dark.svg', 'favicon.png', 'apple-touch-icon.png', 'pwa-192x192.png', 'icon.svg'],
        manifest: {
          id: '/',
          name: 'kurdistan info map',
          short_name: 'kurdistan info map',
          description: 'نەخشە و ئینسایکلۆپیدیای کارلێککاری دەسەڵات، میرنشین و مێژووی کوردستان',
          theme_color: '#030712',
          background_color: '#030712',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'ckb',
          dir: 'rtl',
          orientation: 'portrait-primary',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            'assets/aistudio/**',
            'google*.html',
            'sitemap.html',
            'sitemap.xml',
            'robots.txt',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png',
            '**/*FactsListAdminModals*',
            '**/*FactEditorModal*',
            '**/*SubmittedPhotosModal*',
            '**/*CollectionManagerModal*',
            '**/*CrossLangSyncModal*',
            '**/*TelegramBroadcastUnlockModal*',
            '**/*TelegramConnectionModal*',
          ],
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/google[a-z0-9]+\.html$/i,
            /^\/sitemap\.xml$/i,
            /^\/sitemap\.html$/i,
            /^\/robots\.txt$/i,
          ],
          // Online-first runtime caching strategy for Firestore & Maps data
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/firestore\.googleapis\.com\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'firebase-firestore-cache',
                networkTimeoutSeconds: 4,
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/.*\.arcgisonline\.com\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'esri-map-tiles',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 150,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || '.', '.'),
      },
    },
    build: {
      target: 'es2022',
      cssMinify: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/leaflet')) {
              return 'vendor-leaflet';
            }
            if (id.includes('node_modules/firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'vendor-react';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      ws: process.env.DISABLE_HMR === 'true' ? false : undefined,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
