import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_NAME } from '../config/limits.ts';
import { hasConfiguredGeminiKey, warmGreetingTtsCache } from './lib/gemini.ts';
import { animateRouter } from './routes/animate.ts';
import { chatRouter } from './routes/chat.ts';
import { connectorsRouter } from './routes/connectors.ts';
import { imageRouter } from './routes/image.ts';
import { intelligenceRouter } from './routes/intelligence.ts';
import { tasksRouter } from './routes/tasks.ts';
import { transcribeRouter } from './routes/transcribe.ts';
import { ttsRouter } from './routes/tts.ts';
import { usageRouter } from './routes/usage.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');
const port = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    next();
  });

  app.use(express.json({ limit: '20mb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({
      ok: true,
      app: APP_NAME,
      geminiConfigured: hasConfiguredGeminiKey(),
    });
  });

  app.use('/api/animate', animateRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/connectors', connectorsRouter);
  app.use('/api/image', imageRouter);
  app.use('/api/intelligence', intelligenceRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/transcribe', transcribeRouter);
  app.use('/api/usage', usageRouter);
  app.use('/api/tts', ttsRouter);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(rootDir, 'vite.config.ts'),
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'false',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );

    app.get(['/sw.js', '/manifest.webmanifest', '/offline.html'], (req, res, next) => {
      const target = path.join(distDir, req.path.replace(/^\//, ''));
      if (fs.existsSync(target)) {
        if (req.path === '/sw.js') {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        } else if (req.path === '/manifest.webmanifest') {
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        } else {
          res.setHeader('Cache-Control', 'no-cache');
        }
        res.sendFile(target);
        return;
      }
      next();
    });

    app.use(express.static(distDir, { index: false }));

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`${APP_NAME} server listening on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
    void warmGreetingTtsCache();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
