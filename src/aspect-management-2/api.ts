/**
 * Fetch wrapper for /api/management-2 on the platform server (same base as the first
 * management tool). The session token comes from POST /auth/platform after the platform's
 * own sign-in (see auth.tsx) and is kept in sessionStorage.
 */
import { getBaseURL } from '../services/api';
import { BASE } from './router';

const KEY = 'aspect.management2.token';
export const API_URL = `${import.meta.env.DEV ? 'http://localhost:3000' : getBaseURL()}/api/management-2`;
export { BASE };
export const getToken = () => sessionStorage.getItem(KEY);
export const setToken = (t: string | null) => (t ? sessionStorage.setItem(KEY, t) : sessionStorage.removeItem(KEY));

const authHeader = (): Record<string, string> => { const t = getToken(); return t ? { authorization: `Bearer ${t}` } : {}; };

export class ApiError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(API_URL + path, { method: opts.method || 'GET', headers: { 'content-type': 'application/json', ...authHeader() }, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  // An expired session: drop it and start over — the platform sign-in is still there, so auth.tsx gets a fresh token.
  if (r.status === 401 && !path.startsWith('/auth/')) { setToken(null); location.assign(BASE); }
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
  if (!r.ok) throw new ApiError(r.status, (data && data.error) || r.statusText);
  return data as T;
}

/** Download a CSV endpoint with the auth header. */
export async function download(path: string, filename: string) {
  const r = await fetch(API_URL + path, { headers: authHeader() });
  if (!r.ok) throw new ApiError(r.status, 'ההורדה נכשלה');
  const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
