/**
 * What this page knows about the access lock (aspect-agent-server/access/) and
 * about who is signed in. Plain module state with subscribers, because the
 * calls that need it (apiFetch) live outside React.
 *
 * Where the lock is off (Aspect) the mode is 'off' or unknown, no call carries
 * a token and nothing here ever shows.
 */

import { clearToken, getToken, setToken } from './session';

export type AccessMode = 'off' | 'report' | 'on';

/** Why sign-in is being asked for. */
export type AccessNeed =
  /** Nobody is signed in here (or it is time to sign in again). */
  | 'sign-in'
  /** Signed in with an account that does not open the Builder. */
  | 'wrong-account'
  /** Signed in with an account of the management center only. */
  | 'manage-only';

export interface AccessPerson {
  email: string;
  name: string;
  picture: string | null;
  builderExpiresAt: string;
}

export interface AccessState {
  /** null = not asked yet, and this browser has not met the lock here before. */
  mode: AccessMode | null;
  clientId: string;
  /** Who may use the Builder here, once known. */
  me: AccessPerson | null;
  /** Set while calls wait for a sign-in. */
  need: AccessNeed | null;
  /** The account the server refused. */
  refusedEmail: string | null;
  /** Calls waiting: for a sign-in, or for the server to answer again. */
  heldReads: number;
  heldWrites: number;
  /** The server could not check the sign-in; calls wait and retry by themselves. */
  unavailable: boolean;
  /** Something of this page has been read: there is a page to stand over. */
  loaded: boolean;
}

// What this browser last learnt, so a page's very first calls already carry
// the token. Only ever written where there IS a lock; asked again on every load.
const MODE_KEY = 'lybi:access-mode';
function lastMode(): AccessMode | null {
  try {
    const m = localStorage.getItem(MODE_KEY);
    return m === 'on' || m === 'report' ? m : null;
  } catch { return null; }
}
function rememberMode(mode: AccessMode): void {
  try {
    if (mode !== 'off') localStorage.setItem(MODE_KEY, mode);
    else if (localStorage.getItem(MODE_KEY) !== null) localStorage.removeItem(MODE_KEY);
  } catch { /* asked again next time */ }
}

let state: AccessState = {
  mode: lastMode(), clientId: '', me: null, need: null, refusedEmail: null, heldReads: 0, heldWrites: 0, unavailable: false, loaded: false,
};
const listeners = new Set<() => void>();

export const getAccess = (): AccessState => state;

export function setAccess(patch: Partial<AccessState>): void {
  const next = { ...state, ...patch };
  if ((Object.keys(patch) as (keyof AccessState)[]).every(k => next[k] === state[k])) return;
  state = next;
  listeners.forEach(fn => fn());
}

export function subscribeAccess(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Changes on this page that the server has not taken yet. */
export const hasHeldWrites = (): boolean => state.heldWrites > 0;

/** Where the API of this build lives. */
export const API_BASE: string =
  (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL
  || 'https://aspect-agent-server-1018338671074.europe-west1.run.app';

// A call may have gone to another address than API_BASE (the dev server's
// localhost): signing in belongs to the server that asked for it.
let root = API_BASE.replace(/\/+$/, '');
export const accessRoot = (): string => root;
export function setAccessRoot(url: string): void {
  try { root = new URL(url, window.location.href).origin; } catch { /* keep */ }
}

let loading: Promise<AccessMode> | null = null;
let asked = false;

/**
 * Does this server have the lock? Asked once. A server without the route, or
 * one that cannot answer, counts as 'off': a call that turns out to be
 * refused asks again (apiFetch).
 */
export function loadAccess(force = false): Promise<AccessMode> {
  if (!force && asked && state.mode !== null) return Promise.resolve(state.mode);
  if (!loading) {
    loading = fetch(`${accessRoot()}/api/access/config`)
      .then(r => (r.ok || r.status === 404 ? r.json().catch(() => ({})) : null))
      // No answer at all says nothing about the lock: keep what is known.
      .catch(() => null)
      .then((c: { mode?: string; clientId?: string } | null) => {
        if (!c) return state.mode ?? 'off';
        asked = true;
        const mode: AccessMode = c.mode === 'on' || c.mode === 'report' ? c.mode : 'off';
        rememberMode(mode);
        setAccess({ mode, clientId: c.clientId || '' });
        return mode;
      })
      .finally(() => { loading = null; });
  }
  return loading;
}

/** The header a call of a signed-in person carries — nothing where there is no lock. */
export function authHeader(): Record<string, string> {
  const token = state.mode === 'on' || state.mode === 'report' ? getToken() : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Who is signed in to the Builder here, read from the server. */
export async function loadMe(): Promise<AccessPerson | null> {
  if (!getToken()) { setAccess({ me: null }); return null; }
  try {
    const r = await fetch(`${accessRoot()}/api/access/me`, { headers: authHeader() });
    if (r.ok) {
      const me = await r.json() as AccessPerson;
      setAccess({ me });
      return me;
    }
    if (r.status === 401 || r.status === 403) setAccess({ me: null });
  } catch { /* unknown — the next call will tell */ }
  return null;
}

export type SignInResult =
  | { ok: true }
  | { ok: false; need: AccessNeed; email: string | null }
  | { ok: false; need: null; message: string };

/**
 * A Google ID token → a Builder session. A refused account replaces nothing:
 * whoever was signed in stays, and the calls keep waiting for the right one.
 */
export async function signIn(idToken: string): Promise<SignInResult> {
  let r: Response;
  try {
    r = await fetch(`${accessRoot()}/api/access/sign-in`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }),
    });
  } catch {
    return { ok: false, need: null, message: 'The server did not answer.' };
  }
  const b = await r.json().catch(() => ({})) as {
    token?: string; email?: string; name?: string; picture?: string | null; builder?: boolean; builderExpiresAt?: string; code?: string;
  };
  if (r.status === 403 && b.code === 'no_access') {
    setAccess({ need: 'wrong-account', refusedEmail: b.email ?? null });
    return { ok: false, need: 'wrong-account', email: b.email ?? null };
  }
  if (!r.ok || !b.token) return { ok: false, need: null, message: 'Signing in did not work.' };
  if (!b.builder) {
    setAccess({ need: 'manage-only', refusedEmail: b.email ?? null });
    return { ok: false, need: 'manage-only', email: b.email ?? null };
  }
  setToken(b.token);
  setAccess({
    me: { email: b.email || '', name: b.name || b.email || '', picture: b.picture ?? null, builderExpiresAt: b.builderExpiresAt || '' },
    need: null, refusedEmail: null,
  });
  return { ok: true };
}

/** Sign out of this browser. Nothing on the page is thrown away: the next call asks to sign in. */
export function signOut(): void {
  clearToken();
  setAccess({ me: null, need: state.mode === 'on' ? 'sign-in' : null, refusedEmail: null });
}
