/**
 * The sign-in token of a Lybi person (or a management-center user) — what the
 * server handed back after Google sign-in (aspect-agent-server/access/session.js).
 * One token for the Builder and the management center; it proves who the
 * person is, and the server decides on every call what they may open.
 */

const KEY = 'lybi_manage_token';

// Private mode: the tab still works, for as long as it is open.
let memory: string | null = null;

export function getToken(): string | null {
  try { return localStorage.getItem(KEY) ?? memory; } catch { return memory; }
}

export function setToken(token: string): void {
  memory = token;
  try { localStorage.setItem(KEY, token); } catch { /* private mode: this tab only */ }
}

export function clearToken(): void {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
}

/** Another tab of this browser signed in or out. */
export function onTokenChange(fn: () => void): () => void {
  const listener = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    memory = null;
    fn();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
