import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createGhostProxy } from './proxy.js';

export interface AppOptions {
  ghostInternalUrl: string;
  ghostPublicUrl: URL;
  staticRoot: string;
  maxBodyBytes: number;
  site?: { url: string; postPath: string; pagePath: string };
}

const NO_CACHE = 'no-cache';
const IMMUTABLE = 'public, max-age=31536000, immutable';

export function createApp(opts: AppOptions) {
  const app = new Hono();
  const target = { publicUrl: opts.ghostPublicUrl };

  // Non-secret runtime settings for the client (public site URL + permalink patterns).
  app.get('/app-config.json', (c) => {
    c.header('cache-control', NO_CACHE);
    return c.json({ site: opts.site ?? null });
  });

  app.get('/healthz', async (c) => {
    let ghost = false;
    try {
      const res = await fetch(`${opts.ghostInternalUrl}/ghost/api/admin/site/`, {
        headers: {
          'x-forwarded-proto': 'https',
          host: opts.ghostPublicUrl.host,
          accept: 'application/json',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
      });
      ghost = res.ok;
      await res.body?.cancel();
    } catch {
      ghost = false;
    }
    c.header('cache-control', 'no-store');
    return c.json({ ok: true, ghost });
  });

  // Only the Admin API is proxied; nothing else from Ghost is exposed.
  app.all(
    '/ghost/api/admin/*',
    createGhostProxy({ internalUrl: opts.ghostInternalUrl, target, maxBodyBytes: opts.maxBodyBytes }),
  );
  app.all('/ghost/*', (c) => c.json({ errors: [{ message: 'Not found' }] }, 404));

  // Static client
  app.use(
    '*',
    serveStatic({
      root: opts.staticRoot,
      onFound: (path, c) => {
        if (/\/assets\/.+-[\w-]{8,}\.\w+$/.test(path) || path.includes('/fonts/')) {
          c.header('cache-control', IMMUTABLE);
        } else {
          c.header('cache-control', NO_CACHE);
        }
      },
    }),
  );

  // SPA fallback: any GET that isn't a file gets index.html
  let indexHtml: string | null = null;
  app.get('*', async (c) => {
    if (/\.\w{2,5}$/.test(c.req.path)) return c.notFound();
    indexHtml ??= await readFile(join(opts.staticRoot, 'index.html'), 'utf8');
    c.header('cache-control', NO_CACHE);
    return c.html(indexHtml);
  });

  return app;
}
