import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// public/model already holds the WASM runtime; drop the copy the bundler emits.
const dropBundledWasm = (): Plugin => ({
  name: 'drop-bundled-wasm',
  generateBundle(_, bundle) {
    for (const file of Object.keys(bundle)) if (file.endsWith('.wasm')) delete bundle[file];
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  resolve: {
    alias: [{ find: /^onnxruntime-web(\/webgpu)?$/, replacement: 'onnxruntime-web/wasm' }],
  },
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist', target: 'es2022' },
  worker: { format: 'es', plugins: () => [dropBundledWasm()] },
  plugins: [
    react(),
    tailwindcss(),
    dropBundledWasm(),
    VitePWA({
      disable: mode === 'demo',
      registerType: 'prompt',
      includeAssets: ['icon-180.png'],
      manifest: {
        id: './',
        name: 'MyCloset',
        short_name: 'MyCloset',
        description: 'Your closet, outfits and what you wore',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        background_color: '#5c1524',
        theme_color: '#f6f6f7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png}'],
        globIgnores: ['model/**', 'demo/**', 'splash/**'],
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/model/'),
            handler: 'CacheFirst',
            options: { cacheName: 'model', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
}));
