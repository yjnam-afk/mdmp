import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  // @geo = the overlay editor ported from ../참고/app (AURON); its files import each other as @geo/…
  resolve: { alias: { '@geo': fileURLToPath(new URL('./src/geo', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8787',
      '/tiles': 'http://localhost:8787',
      // map glyphs only — the Pretendard web font (/fonts/*.woff2) is served from web/public
      '/fonts': { target: 'http://localhost:8787', bypass: (req) => (req.url && /\.pbf(\?|$)/.test(req.url) ? undefined : req.url) }
    },
    fs: { allow: ['..'] }
  },
  build: { chunkSizeWarningLimit: 1500 }
});
