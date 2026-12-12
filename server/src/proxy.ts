import type { Context } from 'hono';
import { buildDownstreamResponseHeaders, buildUpstreamRequestHeaders, type ProxyTarget } from './rewrite.js';
import { logRequest } from './log.js';

export interface ProxyOptions {
  internalUrl: string;
  target: ProxyTarget;
  maxBodyBytes: number;
}

/** Streams /ghost/api/admin/* to Ghost over the internal Docker network. */
export function createGhostProxy(opts: ProxyOptions) {
  return async (c: Context) => {
    const started = performance.now();
    const req = c.req.raw;
    const url = new URL(req.url);
    const upstreamUrl = `${opts.internalUrl}${url.pathname}${url.search}`;

    const declared = Number(req.headers.get('content-length') || 0);
    if (declared > opts.maxBodyBytes) {
      logRequest(req.method, url.pathname, 413, performance.now() - started);
      return c.json({ errors: [{ message: 'Upload is too large.' }] }, 413);
    }

    const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
    const clientIp = env?.incoming?.socket?.remoteAddress;
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && req.body !== null;

    let upstream: Response;
    try {
      upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers: buildUpstreamRequestHeaders(req.headers, opts.target, clientIp),
        body: hasBody ? req.body : undefined,
        redirect: 'manual',
        // required by Node's fetch for streamed request bodies
        duplex: 'half',
        signal: req.signal,
      } as RequestInit & { duplex: 'half' });
    } catch (err) {
      const ms = performance.now() - started;
      logRequest(req.method, url.pathname, 502, ms, (err as Error)?.message);
      const aborted = (err as Error)?.name === 'AbortError';
      return c.json(
        { errors: [{ message: aborted ? 'Request was cancelled.' : 'Ghost is not reachable right now.' }] },
        502,
      );
    }

    logRequest(req.method, url.pathname, upstream.status, performance.now() - started);
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: buildDownstreamResponseHeaders(upstream.headers, opts.target),
    });
  };
}
