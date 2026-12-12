const trimSlash = (s: string) => s.replace(/\/+$/, '');

export const config = {
  ghostInternalUrl: trimSlash(process.env.GHOST_INTERNAL_URL || 'http://ghost:2368'),
  ghostPublicUrl: new URL(trimSlash(process.env.GHOST_PUBLIC_URL || 'https://ghost.sohamdarekar.dev')),
  /** The public front end readers see (may differ from Ghost's own url, e.g. a headless site). */
  site: {
    url: trimSlash(process.env.SITE_URL || process.env.GHOST_PUBLIC_URL || 'https://ghost.sohamdarekar.dev'),
    postPath: process.env.SITE_POST_PATH || '/{slug}/',
    pagePath: process.env.SITE_PAGE_PATH || '/{slug}/',
  },
  port: Number(process.env.PORT || 3000),
  staticRoot: process.env.STATIC_ROOT || new URL('../../client/dist', import.meta.url).pathname,
  /** Upper bound for streamed request bodies (uploads, theme zips). */
  maxBodyBytes: Number(process.env.MAX_BODY_MB || 1024) * 1024 * 1024,
};
