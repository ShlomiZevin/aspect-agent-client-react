/**
 * apiFetch — `fetch` for our API. The one path every Builder / Admin / HQ /
 * customer-chat call takes.
 *
 * Where the server has no access lock it is `fetch`, unchanged. Where it has:
 *   - a signed-in person's token rides on the call;
 *   - a call the server refused because nobody (or the wrong person) is signed
 *     in is HELD, not failed: sign-in opens over the page, and the call is sent
 *     again when it is done. The caller only ever sees the final answer, so a
 *     save is never reported as done when it was not, and nothing on screen is
 *     lost. The server refuses before it does anything, so sending again is safe;
 *   - 503 `access_unavailable` (the server could not check) is held the same
 *     way and retried by itself;
 *   - held writes go out one by one, in the order they were made — two saves of
 *     the same thing must never swap.
 *
 * Only staff pages (AccessShell) hold: anywhere else — the customer chat, the
 * site — the refusal goes back to the caller and sign-in never shows. /go proves who the customer is with their
 * own token instead (`setCustomerAuth`).
 */

import { getToken, onTokenChange } from './session';
import {
  accessRoot, authHeader, getAccess, loadAccess, loadMe, setAccess, setAccessRoot, subscribeAccess, type AccessNeed,
} from './store';

/** How a customer page proves who the customer is (live-chat/customerAuth.ts). */
export interface CustomerAuth {
  getToken(): string | null;
  /** Ask for a new token; false = the customer must sign in again. */
  refresh(): Promise<boolean>;
  /** The customer's account is gone, or their details no longer open it. */
  onLost(why: 'account_not_found' | 'sign_in'): void;
}

let customer: CustomerAuth | null = null;
export function setCustomerAuth(auth: CustomerAuth | null): void { customer = auth; }

/** On /go: get the customer a token now. False when there is none to get (or this is not /go). */
export const renewCustomer = async (): Promise<boolean> => (customer ? customer.refresh() : false);

const STAFF_PAGE = /^\/(?:builder|hq|lybi\/hq)(?:\/|$)|^\/[^/]+\/(?:builder|dashboard)(?:\/|$)/;
// Read by every page whoever looks at it (the board, its notices): not a sign that THIS page has loaded.
const SHARED = /^\/api\/(?:access|models|tasks|assignees|notifications|comments|board|agenda-comments|doc-comments|page-comments)(?:\/|$)/;
function markLoaded(url: string): void {
  if (getAccess().loaded) return;
  try { if (!SHARED.test(new URL(url, window.location.href).pathname)) setAccess({ loaded: true }); } catch { /* not an address */ }
}

/** A page with AccessShell around it: the only ones where sign-in can open, so the only ones where a call may wait for it. */
export const onStaffPage = (): boolean => STAFF_PAGE.test(window.location.pathname);

const READS = ['GET', 'HEAD', 'OPTIONS'];
const methodOf = (init?: RequestInit) => (init?.method || 'GET').toUpperCase();

type Refusal = { kind: 'sign-in'; need: AccessNeed; email: string | null } | { kind: 'wait' };
/** Not refused: a change that only waits for the ones before it. */
type Turn = { kind: 'turn' };

/** The server's lock refused the call — or null: an answer like any other. */
async function refusalOf(res: Response): Promise<Refusal | null> {
  if (![401, 403, 503].includes(res.status)) return null;
  if (!(res.headers.get('content-type') || '').includes('json')) return null;
  const body = await res.clone().json().catch(() => null) as { code?: string; email?: string } | null;
  switch (body?.code) {
    case 'sign_in_required': return { kind: 'sign-in', need: 'sign-in', email: null };
    case 'no_builder_access': return { kind: 'sign-in', need: 'wrong-account', email: body.email ?? null };
    case 'access_unavailable': return { kind: 'wait' };
    default: return null;
  }
}

// ── Waiting ────────────────────────────────────────────────────────

const aborted = () => new DOMException('The call was cancelled.', 'AbortError');

/** Resolves when the page is signed in (here or in another tab). */
function signedIn(signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => { off(); signal?.removeEventListener('abort', onAbort); };
    const onAbort = () => { stop(); reject(aborted()); };
    const off = subscribeAccess(() => { if (getAccess().need === null) { stop(); resolve(); } });
    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort);
    if (getAccess().need === null) { stop(); resolve(); }
  });
}

const pause = (ms: number, signal?: AbortSignal | null): Promise<void> => new Promise((resolve, reject) => {
  if (signal?.aborted) { reject(aborted()); return; }
  const onAbort = () => { window.clearTimeout(t); reject(aborted()); };
  const t = window.setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
  signal?.addEventListener('abort', onAbort);
});

// Another tab signed in: the calls held here can go.
let watching = false;
export function watchOtherTabs(): void {
  if (watching) return;
  watching = true;
  onTokenChange(() => {
    if (getAccess().need === null) { void loadMe(); return; }
    if (!getToken()) return;
    void loadMe().then(me => { if (me) setAccess({ need: null, refusedEmail: null }); });
  });
}

// Closing the page now would lose the held changes.
function onBeforeUnload(e: BeforeUnloadEvent): void {
  e.preventDefault();
  e.returnValue = '';
}
function count(write: boolean, by: 1 | -1): void {
  const s = getAccess();
  if (!write) { setAccess({ heldReads: s.heldReads + by }); return; }
  const n = s.heldWrites + by;
  setAccess({ heldWrites: n });
  if (n > 0) window.addEventListener('beforeunload', onBeforeUnload);
  else window.removeEventListener('beforeunload', onBeforeUnload);
}

// Held writes, in the order they were MADE: each waits for the one before it to
// be answered. Two that were on their way together may be refused in the other
// order, so a refused write first waits for every earlier one to be decided.
let lastWrite: Promise<unknown> = Promise.resolve();
let queued = 0;
let made = 0;
const undecided = new Map<number, Promise<void>>();

/** A write is on its way; call the returned function once it is answered or waiting in line. */
function track(): { no: number; decided: () => void } {
  const no = ++made;
  let decided = () => {};
  undecided.set(no, new Promise<void>(resolve => {
    decided = () => { undecided.delete(no); resolve(); };
  }));
  return { no, decided };
}

/** Ask for a sign-in. What is already being asked is not softened: "this account doesn't open it" stays until another one is picked. */
function askSignIn(need: AccessNeed, email: string | null): void {
  if (getAccess().need !== null && need === 'sign-in') return;
  setAccess({ need, refusedEmail: email });
}

/** Send, holding through refusals. `first` = what the server already answered. */
async function sendHeld(url: string, init: RequestInit | undefined, first: Refusal | Turn): Promise<Response> {
  const write = !READS.includes(methodOf(init));
  const signal = init?.signal;
  let held: Refusal | Turn = first;
  let wait = 2000;
  for (;;) {
    if (held.kind === 'wait') {
      setAccess({ unavailable: true });
      await pause(wait, signal);
      wait = Math.min(wait * 1.6, 30000);
    } else if (held.kind === 'sign-in') {
      // The refusal it came with was asked about in hold(); by the time its turn
      // comes someone may have signed in, and then it just goes.
      if (held !== first) askSignIn(held.need, held.email);
      await signedIn(signal);
      wait = 2000;
    }
    let res: Response;
    try {
      res = await fetch(url, withAuth(init));
    } catch (err) {
      // A held change waits out a dropped network too: it has nowhere else to go.
      if (!write || signal?.aborted) throw err;
      held = { kind: 'wait' };
      continue;
    }
    const refusal = await refusalOf(res);
    if (!refusal) {
      setAccess({ unavailable: false });
      if (res.ok) markLoaded(url);
      return res;
    }
    held = refusal;
  }
}

function withAuth(init?: RequestInit): RequestInit | undefined {
  const auth = authHeader();
  return auth.Authorization ? { ...init, headers: { ...(init?.headers as Record<string, string>), ...auth } } : init;
}

const reads = new Map<string, Promise<Response>>();

async function heldRead(send: () => Promise<Response>): Promise<Response> {
  count(false, 1);
  try { return await send(); } finally { count(false, -1); }
}

async function hold(url: string, init: RequestInit | undefined, refusal: Refusal | Turn, call?: { no: number; decided: () => void }): Promise<Response> {
  const write = !READS.includes(methodOf(init));
  // Asked for at once, even when this one waits its turn behind another.
  if (refusal.kind === 'sign-in') askSignIn(refusal.need, refusal.email);
  if (!write) {
    // The same read waiting twice (a poller) is one call, answered once.
    if (init?.signal) return heldRead(() => sendHeld(url, init, refusal));
    let one = reads.get(url);
    if (!one) {
      one = heldRead(() => sendHeld(url, init, refusal)).finally(() => reads.delete(url));
      reads.set(url, one);
    }
    return (await one).clone();
  }
  count(write, 1);
  try {
    queued += 1;
    try {
      if (call) await Promise.all([...undecided].filter(([no]) => no < call.no).map(([, p]) => p));
      const turn = lastWrite.then(() => sendHeld(url, init, refusal));
      lastWrite = turn.catch(() => undefined);
      call?.decided();
      return await turn;
    } finally { queued -= 1; }
  } finally {
    count(write, -1);
  }
}

// ── Customers ──────────────────────────────────────────────────────

async function codeOf(res: Response): Promise<string | null> {
  if (res.ok || !(res.headers.get('content-type') || '').includes('json')) return null;
  const b = await res.clone().json().catch(() => null) as { code?: string } | null;
  return b?.code ?? null;
}

async function customerFetch(auth: CustomerAuth, url: string, init?: RequestInit): Promise<Response> {
  const send = () => {
    const token = auth.getToken();
    return fetch(url, token ? { ...init, headers: { ...(init?.headers as Record<string, string>), Authorization: `Bearer ${token}` } } : init);
  };
  let res = await send();
  if (res.ok) return res;
  let code = await codeOf(res);
  if (code === 'customer_sign_in') {
    if (await auth.refresh()) { res = await send(); code = await codeOf(res); }
    if (code === 'customer_sign_in') auth.onLost('sign_in');
  }
  if (code === 'account_not_found') auth.onLost('account_not_found');
  return res;
}

// ── A page that may refuse its own changes ─────────────────────────

/**
 * A page can stop its own changes before they leave: the Builder's idle lock
 * (#1091) refuses every write from an agent screen that sat unused for an
 * hour, so a stale screen can never save over newer settings. The gate
 * answers with the error to throw, or null to let the call go. Reads are
 * never asked.
 */
export type WriteGate = (url: string) => Error | null;
let writeGate: WriteGate | null = null;
export function setWriteGate(gate: WriteGate | null): void { writeGate = gate; }

// ── The call ───────────────────────────────────────────────────────

export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  if (writeGate && !READS.includes(methodOf(init))) {
    const refused = writeGate(url);
    if (refused) throw refused;
  }
  if (customer) return customerFetch(customer, url, init);

  const elsewhere = !onStaffPage();
  // A person of ours on a customer page: say who they are, so they see the
  // full one. A customer has no such token and asks nothing more.
  if (elsewhere && getToken() && getAccess().mode === null) await loadAccess();

  // Changes already waiting go first; this one joins the line behind them.
  const write = !READS.includes(methodOf(init));
  const call = write && !elsewhere ? track() : undefined;
  if (!elsewhere && queued > 0 && write) return hold(url, init, { kind: 'turn' }, call).finally(() => call?.decided());

  // Sign-in is already open: a read waits for it instead of asking to be refused again.
  const asked = getAccess();
  if (!elsewhere && asked.need !== null && !write) return hold(url, init, { kind: 'sign-in', need: asked.need, email: asked.refusedEmail });

  try {
    return await answer(url, init, elsewhere, call);
  } finally {
    call?.decided();
  }
}

async function answer(url: string, init: RequestInit | undefined, elsewhere: boolean, call?: { no: number; decided: () => void }): Promise<Response> {
  const res = await fetch(url, withAuth(init));
  const refusal = await refusalOf(res);
  if (!refusal && res.ok && !elsewhere) markLoaded(url);
  if (!refusal || elsewhere) return res;

  setAccessRoot(url);
  watchOtherTabs();
  if (getAccess().mode !== 'on' && await loadAccess(true) === 'off') return res;
  // The page may have had a token all along and not known it was wanted.
  if (refusal.kind === 'sign-in' && refusal.need === 'sign-in' && getToken() && !headerOf(init)) {
    const again = await fetch(url, withAuth(init));
    const still = await refusalOf(again);
    return still ? hold(url, init, still, call) : again;
  }
  return hold(url, init, refusal, call);
}

const headerOf = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;

/**
 * A file the browser opens by itself (a link, an image) cannot carry a
 * header: it gets a short-lived ticket in its address instead, good for files
 * only. Cached and renewed before it ends.
 */
let ticket: { value: string; until: number } | null = null;
let asking: Promise<string | null> | null = null;

export function ticketNow(): string | null {
  return ticket && ticket.until > Date.now() ? ticket.value : null;
}

export async function getTicket(): Promise<string | null> {
  if (!authHeader().Authorization) return null;
  if (ticket && ticket.until - Date.now() > 5 * 60 * 1000) return ticket.value;
  if (!asking) {
    asking = fetch(`${accessRoot()}/api/access/ticket`, { method: 'POST', headers: authHeader() })
      .then(r => (r.ok ? r.json() : null))
      .then((t: { ticket: string; expiresAt: string } | null) => {
        ticket = t ? { value: t.ticket, until: new Date(t.expiresAt).getTime() } : null;
        return ticket ? ticket.value : null;
      })
      .catch(() => null)
      .finally(() => { asking = null; });
  }
  return asking;
}

export const withTicket = (url: string, t: string | null): string =>
  (t ? `${url}${url.includes('?') ? '&' : '?'}ticket=${encodeURIComponent(t)}` : url);
