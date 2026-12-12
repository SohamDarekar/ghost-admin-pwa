// Pure header-rewriting helpers for the Ghost Admin API proxy. Unit tested in test/rewrite.test.ts.

/** Headers that describe a single hop and must never be forwarded. */
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'expect', // undici rejects Expect: 100-continue
]);

/** Request headers we drop and then set ourselves (or must not pass on). */
const REQUEST_DROP = new Set([
  ...HOP_BY_HOP,
  'host',
  'origin',
  'referer',
  'referrer',
  'content-length', // body is streamed; let the client lib frame it
  'accept-encoding', // ask Ghost for identity so bytes pass through untouched
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'x-real-ip',
]);

const RESPONSE_DROP = new Set([...HOP_BY_HOP, 'content-length', 'content-encoding', 'set-cookie']);

export interface ProxyTarget {
  /** e.g. https://ghost.sohamdarekar.dev (no trailing slash) */
  publicUrl: URL;
}

/**
 * Build the headers sent upstream to Ghost.
 *
 * Ghost's session service (ghost/core/server/auth/session) compares the
 * request origin with the admin origin on login AND on every session-authed
 * request (cookieCsrfProtection). It reads `Origin`, falling back to
 * `Referer`. Browsers omit `Origin` on same-origin GETs, so we always set it
 * to the public origin and drop `Referer` entirely.
 */
export function buildUpstreamRequestHeaders(
  incoming: Headers,
  target: ProxyTarget,
  clientIp?: string,
): Headers {
  const out = new Headers();
  incoming.forEach((value, key) => {
    if (!REQUEST_DROP.has(key.toLowerCase())) out.set(key, value);
  });
  out.set('host', target.publicUrl.host);
  out.set('origin', target.publicUrl.origin);
  out.set('x-forwarded-proto', 'https');
  out.set('x-forwarded-host', target.publicUrl.host);
  out.set('accept-encoding', 'identity');
  if (clientIp) out.set('x-forwarded-for', clientIp);
  return out;
}

/**
 * Rewrite a single Set-Cookie header so the browser stores it against this
 * app's origin: drop Domain, keep everything else (Path, HttpOnly, Secure,
 * SameSite, Expires, Max-Age).
 */
export function rewriteSetCookie(cookie: string): string {
  return cookie
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !/^domain\s*=/i.test(part))
    .join('; ');
}

/**
 * Turn absolute redirects that point at the public Ghost admin API into
 * relative paths so the browser stays on this app. Anything else is left as is.
 */
export function rewriteLocation(location: string, target: ProxyTarget): string {
  let url: URL;
  try {
    url = new URL(location, target.publicUrl);
  } catch {
    return location;
  }
  const isAbsolute = /^[a-z][a-z0-9+.-]*:\/\//i.test(location) || location.startsWith('//');
  if (!isAbsolute) return location;
  const sameHost = url.host === target.publicUrl.host;
  if (sameHost && url.pathname.startsWith('/ghost/api/admin')) {
    return `${url.pathname}${url.search}${url.hash}`;
  }
  return location;
}

/** Build the response headers sent back to the browser. */
export function buildDownstreamResponseHeaders(upstream: Headers, target: ProxyTarget): Headers {
  const out = new Headers();
  upstream.forEach((value, key) => {
    const k = key.toLowerCase();
    if (RESPONSE_DROP.has(k)) return;
    if (k === 'location') {
      out.set(key, rewriteLocation(value, target));
      return;
    }
    out.set(key, value);
  });
  for (const cookie of upstream.getSetCookie()) {
    out.append('set-cookie', rewriteSetCookie(cookie));
  }
  // Never let a browser/service worker cache API responses.
  if (!out.has('cache-control')) out.set('cache-control', 'no-store');
  return out;
}
