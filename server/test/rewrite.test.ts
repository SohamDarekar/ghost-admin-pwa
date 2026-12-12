import { describe, expect, it } from 'vitest';
import {
  buildDownstreamResponseHeaders,
  buildUpstreamRequestHeaders,
  rewriteLocation,
  rewriteSetCookie,
} from '../src/rewrite.js';

const target = { publicUrl: new URL('https://ghost.sohamdarekar.dev') };

describe('buildUpstreamRequestHeaders', () => {
  const incoming = new Headers({
    host: 'homelab.tail2b2da0.ts.net:3143',
    origin: 'https://homelab.tail2b2da0.ts.net:3143',
    referer: 'https://homelab.tail2b2da0.ts.net:3143/posts',
    cookie: 'ghost-admin-api-session=abc',
    'content-type': 'multipart/form-data; boundary=x',
    'content-length': '1234',
    'accept-version': 'v6.0',
    connection: 'keep-alive',
    'x-forwarded-proto': 'http',
    'accept-encoding': 'gzip, br',
  });
  const out = buildUpstreamRequestHeaders(incoming, target, '100.118.51.93');

  it('rewrites Host to the public Ghost host', () => {
    expect(out.get('host')).toBe('ghost.sohamdarekar.dev');
  });
  it('sets Origin to the public origin and drops Referer', () => {
    expect(out.get('origin')).toBe('https://ghost.sohamdarekar.dev');
    expect(out.has('referer')).toBe(false);
  });
  it('always sets Origin, even when the browser sent none (same-origin GET)', () => {
    const h = buildUpstreamRequestHeaders(new Headers({ cookie: 'a=b' }), target);
    expect(h.get('origin')).toBe('https://ghost.sohamdarekar.dev');
  });
  it('sets forwarded proto/host and replaces client-sent forwarded headers', () => {
    expect(out.get('x-forwarded-proto')).toBe('https');
    expect(out.get('x-forwarded-host')).toBe('ghost.sohamdarekar.dev');
    expect(out.get('x-forwarded-for')).toBe('100.118.51.93');
  });
  it('keeps cookies, content type and Accept-Version', () => {
    expect(out.get('cookie')).toBe('ghost-admin-api-session=abc');
    expect(out.get('content-type')).toBe('multipart/form-data; boundary=x');
    expect(out.get('accept-version')).toBe('v6.0');
  });
  it('drops hop-by-hop and length headers, asks for identity encoding', () => {
    expect(out.has('connection')).toBe(false);
    expect(out.has('content-length')).toBe(false);
    expect(out.get('accept-encoding')).toBe('identity');
  });
});

describe('rewriteSetCookie', () => {
  it('strips Domain and keeps the other attributes', () => {
    const c =
      'ghost-admin-api-session=s%3Aabc; Domain=ghost.sohamdarekar.dev; Path=/ghost; Expires=Wed, 01 Jul 2026 00:00:00 GMT; HttpOnly; Secure; SameSite=None';
    expect(rewriteSetCookie(c)).toBe(
      'ghost-admin-api-session=s%3Aabc; Path=/ghost; Expires=Wed, 01 Jul 2026 00:00:00 GMT; HttpOnly; Secure; SameSite=None',
    );
  });
  it('is case-insensitive about Domain', () => {
    expect(rewriteSetCookie('a=b; domain=.example.com; path=/')).toBe('a=b; path=/');
  });
  it('leaves cookies without Domain untouched', () => {
    expect(rewriteSetCookie('a=b; Path=/ghost; HttpOnly')).toBe('a=b; Path=/ghost; HttpOnly');
  });
});

describe('rewriteLocation', () => {
  it('makes admin API redirects relative', () => {
    expect(rewriteLocation('https://ghost.sohamdarekar.dev/ghost/api/admin/session/?x=1', target)).toBe(
      '/ghost/api/admin/session/?x=1',
    );
  });
  it('leaves other hosts and paths alone', () => {
    expect(rewriteLocation('https://ghost.sohamdarekar.dev/p/abc/', target)).toBe(
      'https://ghost.sohamdarekar.dev/p/abc/',
    );
    expect(rewriteLocation('https://evil.example/ghost/api/admin/', target)).toBe(
      'https://evil.example/ghost/api/admin/',
    );
  });
  it('leaves relative locations alone', () => {
    expect(rewriteLocation('/ghost/api/admin/site/', target)).toBe('/ghost/api/admin/site/');
  });
});

describe('buildDownstreamResponseHeaders', () => {
  it('rewrites every Set-Cookie and Location, drops encoding/length', () => {
    const up = new Headers();
    up.append('set-cookie', 'ghost-admin-api-session=1; Domain=ghost.sohamdarekar.dev; Path=/ghost; HttpOnly');
    up.append('set-cookie', 'other=2; Domain=x; Path=/');
    up.set('location', 'https://ghost.sohamdarekar.dev/ghost/api/admin/users/me/');
    up.set('content-encoding', 'gzip');
    up.set('content-length', '10');
    up.set('content-type', 'application/json');
    const out = buildDownstreamResponseHeaders(up, target);
    expect(out.getSetCookie()).toEqual([
      'ghost-admin-api-session=1; Path=/ghost; HttpOnly',
      'other=2; Path=/',
    ]);
    expect(out.get('location')).toBe('/ghost/api/admin/users/me/');
    expect(out.has('content-encoding')).toBe(false);
    expect(out.has('content-length')).toBe(false);
    expect(out.get('content-type')).toBe('application/json');
    expect(out.get('cache-control')).toBe('no-store');
  });
});
