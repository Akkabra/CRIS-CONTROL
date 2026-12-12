import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './src/server/createApp.ts';
import { initPhotoSigningSecret } from './src/server/photoSigning.ts';
import { runReminderSweep } from './src/server/push.ts';
import { attachWebSocketServer } from './src/server/realtime.ts';

const PORT = Number(process.env['PORT']) || 3000;

async function startServer() {
  const app = createApiApp();

  const server = http.createServer(app);
  await attachWebSocketServer(server);

  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vitePromise = createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      vitePromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cris Control Medicamentos listening on http://0.0.0.0:${PORT}`);
    void initPhotoSigningSecret();
    setInterval(() => {
      void runReminderSweep();
    }, 60_000);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
