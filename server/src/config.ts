const trimSlash = (s: string) => s.replace(/\/+$/, '');

export const config = {
  ghostInternalUrl: trimSlash(process.env.GHOST_INTERNAL_URL || 'http://ghost:2368'),
  ghostPublicUrl: new URL(trimSlash(process.env.GHOST_PUBLIC_URL || 'https://ghost.sohamdarekar.dev')),
  port: Number(process.env.PORT || 3000),
  staticRoot: process.env.STATIC_ROOT || new URL('../../client/dist', import.meta.url).pathname,
  /** Upper bound for streamed request bodies (uploads, theme zips). */
  maxBodyBytes: Number(process.env.MAX_BODY_MB || 1024) * 1024 * 1024,
};
