import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp(config);

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  process.stdout.write(
    `ghost-admin-pwa listening on :${info.port} → ${config.ghostInternalUrl} (as ${config.ghostPublicUrl.host})\n`,
  );
});

// Long uploads over a slow tailnet link must not be cut off.
server.setTimeout?.(0);

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
