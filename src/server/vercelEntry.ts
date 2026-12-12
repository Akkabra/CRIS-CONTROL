import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from './createApp.ts';

let cachedApp: ReturnType<typeof createApiApp> | null = null;

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!cachedApp) {
      cachedApp = createApiApp();
    }
    return cachedApp(
      req as Parameters<ReturnType<typeof createApiApp>>[0],
      res as Parameters<ReturnType<typeof createApiApp>>[1],
    );
  } catch (err) {
    console.error('Vercel handler initialization error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: 'Error al iniciar el servidor de datos. Revisa DATABASE_URL en Vercel.',
      }),
    );
  }
}
