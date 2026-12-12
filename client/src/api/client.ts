// Small typed wrapper around fetch for the Ghost Admin API (proxied same-origin).

export const API_ROOT = '/ghost/api/admin';

let acceptVersion = 'v6.0';
/** Set from /site/ `version` (e.g. "6.83" → "v6.83"). */
export function setGhostVersion(version: string | undefined) {
  if (version && /^\d+\.\d+/.test(version)) acceptVersion = `v${version.match(/^\d+\.\d+/)![0]}`;
}
export function getAcceptVersion() {
  return acceptVersion;
}

export class GhostError extends Error {
  status: number;
  code?: string;
  type?: string;
  context?: string;
  constructor(status: number, message: string, extra: { code?: string; type?: string; context?: string } = {}) {
    super(message);
    this.status = status;
    this.code = extra.code;
    this.type = extra.type;
    this.context = extra.context;
  }
  get isOffline() {
    return this.status === 0;
  }
  /** Ghost answers a missing/expired session with 403 "Authorization failed", not 401. */
  get isSignedOut() {
    return this.status === 401 || (this.status === 403 && this.type === 'NoPermissionError' && /authorization failed/i.test(this.message));
  }
}

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();
export function onUnauthorized(fn: Listener) {
  unauthorizedListeners.add(fn);
  return () => {
    unauthorizedListeners.delete(fn);
  };
}

export type Query = Record<string, string | number | boolean | undefined | null>;

export function apiUrl(path: string, query?: Query) {
  const url = new URL(`${API_ROOT}${path}`, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  return url.pathname + url.search;
}

/** Human-readable fallback messages by status. */
function friendly(status: number): string {
  if (status === 0) return "You're offline. Check your connection and try again.";
  if (status === 401) return 'Your session has ended. Sign in again to continue.';
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "That item doesn't exist any more.";
  if (status === 409) return 'Someone else changed this in the meantime.';
  if (status === 413) return 'That file is too large to upload.';
  if (status === 422) return 'Some details need fixing before this can be saved.';
  if (status === 429) return 'Too many attempts. Wait a minute and try again.';
  if (status >= 500) return 'Ghost had a problem. Try again in a moment.';
  return 'Something went wrong. Try again.';
}

export async function parseError(res: Response): Promise<GhostError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* not JSON */
  }
  const first = (body as { errors?: Array<Record<string, string>> } | null)?.errors?.[0];
  const message = first?.message || friendly(res.status);
  return new GhostError(res.status, message, {
    code: first?.code,
    type: first?.type,
    context: first?.context ?? undefined,
  });
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  /** Don't broadcast a 401 (used by the login and session probes). */
  silent401?: boolean;
}

export async function ghost<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Version': acceptVersion,
    'App-Pragma': 'no-cache',
  };
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) {
    body = opts.body;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(apiUrl(path, opts.query), {
      method: opts.method || 'GET',
      credentials: 'include',
      headers,
      body,
      signal: opts.signal,
      cache: 'no-store',
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new GhostError(0, friendly(0));
  }
  if (!res.ok) {
    const error = await parseError(res);
    if (error.isSignedOut && !opts.silent401) unauthorizedListeners.forEach((fn) => fn());
    throw error;
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

/** Message suitable for a toast or inline error. */
export function errorMessage(err: unknown): string {
  if (err instanceof GhostError) return err.context && err.status === 422 ? `${err.message} ${err.context}` : err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Try again.';
}
