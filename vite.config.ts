import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    root: path.resolve(__dirname, 'client'),
    publicDir: path.resolve(__dirname, 'client/public'),
    plugins: [
      react(),
      tailwindcss(),
      // Inject built /assets/* URLs into dist/sw.js so the app shell is fully precached.
      {
        name: 'inject-sw-precache-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const assetsDir = path.resolve(distDir, 'assets');
          const swPath = path.resolve(distDir, 'sw.js');
          if (fs.existsSync(assetsDir) && fs.existsSync(swPath)) {
            const assetFiles = fs
              .readdirSync(assetsDir)
              .filter((f) => /\.(js|css|woff2?|png|svg)$/i.test(f))
              .map((f) => `/assets/${f}`);
            const swContent = fs.readFileSync(swPath, 'utf8');
            const updated = swContent.replace(
              '/*__EXTRA_PRECACHE_ASSETS__*/',
              assetFiles.map((u) => JSON.stringify(u)).join(', '),
            );
            fs.writeFileSync(swPath, updated, 'utf8');
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'marked', 'dompurify'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, 'client/src'),
        '@config': path.resolve(__dirname, 'config'),
      },
    },
    build: {
      outDir: path.resolve(__dirname, 'dist'),
      emptyOutDir: true,
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
