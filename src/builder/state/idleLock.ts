/**
 * The idle lock (board #1091) — an agent screen left open for an hour with
 * nothing done on it closes itself, so a stale tab can never save an old copy
 * of the agent over newer settings (what happened in #1084).
 *
 * "Something done" is:
 *   - using the screen: a click, a key, a scroll, a touch, typing;
 *   - work running for it: an answer streaming in the Builder chat
 *     (`useIdleHold`), or a simulation / load test of this agent running on
 *     the server (asked in the last minutes before the hour is up).
 * Mouse movement alone is not use: a tab left on a second screen must not
 * stay alive because the pointer crosses it.
 *
 * When the hour is up the lock closes BEFORE anything else can happen:
 *   - the first use after the hour is caught (window, capture phase) and never
 *     reaches the screen — so a stale click can't press Save;
 *   - every write from the page is refused at the one door (`setWriteGate` in
 *     access/apiFetch), checked at the moment of the call — so a save fired by
 *     the tab itself (auto-save on blur / close) can't go out either;
 *   - this browser's unsaved copies of the agent are thrown away, so a refresh
 *     can't bring the stale work back and save it.
 * BuilderApp then shows the closed screen; "Open the agent again" loads it
 * fresh from the server. Nothing on the server changes.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { setWriteGate } from '../../access/apiFetch';
import { listLoadTests, listSimulations } from './builderApi';
import { discardLocalCopies } from './draftStorage';

/** An hour with nothing done → the agent screen closes. */
export const IDLE_LIMIT_MS = 60 * 60 * 1000;
/** How often the screen looks at the clock (a hidden tab may be slowed to once a minute). */
const CHECK_EVERY_MS = 30 * 1000;
/** From here on the server is asked whether a simulation / load test is still running. */
const ASK_SERVER_AFTER_MS = IDLE_LIMIT_MS - 5 * 60 * 1000;

/** Using the screen. */
const USE_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'input'] as const;
/** Stopped while closed, outside the closed screen itself. */
const BLOCK_EVENTS = [...USE_EVENTS, 'mousedown', 'mouseup', 'pointerup', 'click', 'dblclick', 'submit', 'paste', 'drop'] as const;

/** Thrown by a write the lock refused. */
export class IdleLockedError extends Error {
  constructor() { super('This agent screen closed after an hour without activity.'); this.name = 'IdleLockedError'; }
}

let lastUse = Date.now();
let holds = 0;
let locked = false;
const subscribers = new Set<() => void>();
const emit = () => subscribers.forEach(fn => fn());

const overLimit = (now = Date.now()) => holds === 0 && now - lastUse >= IDLE_LIMIT_MS;

function markUse(): void {
  if (!locked) lastUse = Date.now();
}

function closeNow(): void {
  if (locked) return;
  locked = true;
  emit();
}

/** Closes now if the hour is up. True = closed. */
function closeIfIdle(): boolean {
  if (!locked && overLimit()) closeNow();
  return locked;
}

/** Inside the closed screen: its own button must work. */
const onLockScreen = (target: EventTarget | null) =>
  target instanceof Element && target.closest('[data-idle-lock]') !== null;

/**
 * Work running for this screen counts as use while `active` is true (an
 * answer streaming in the Builder chat). Its end counts as use too.
 */
export function useIdleHold(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    holds += 1;
    return () => { holds -= 1; markUse(); };
  }, [active]);
}

/** How long the server gets to say whether something is running (a read held for sign-in must not stall the clock). */
const ASK_TIMEOUT_MS = 15 * 1000;

/** A simulation or load test of this agent is running on the server. No answer = no. */
async function serverWorkRunning(agentSlug: string): Promise<boolean> {
  const ask = Promise.all([
    listSimulations({ agentSlug }).catch(() => []),
    listLoadTests({ agentSlug }).catch(() => []),
  ]).then(([sims, loads]) => sims.some(s => s.status === 'pending' || s.status === 'running')
    || loads.some(l => l.status === 'running'));
  let timer = 0;
  const late = new Promise<boolean>(resolve => { timer = window.setTimeout(() => resolve(false), ASK_TIMEOUT_MS); });
  try { return await Promise.race([ask, late]); } finally { window.clearTimeout(timer); }
}

const subscribe = (fn: () => void) => { subscribers.add(fn); return () => { subscribers.delete(fn); }; };
const snapshot = () => locked;

/**
 * Watches one agent screen while `armed` (the agent is loaded). Returns
 * whether it closed, and `reopen` — load the agent fresh from the server.
 */
export function useIdleLock(agentSlug: string, armed: boolean): { locked: boolean; reopen: () => Promise<void> } {
  const isLocked = useSyncExternalStore(subscribe, snapshot);

  useEffect(() => {
    if (!armed) return;
    locked = false;
    lastUse = Date.now();
    emit();

    const onUse = (e: Event) => {
      if (locked) {
        if (onLockScreen(e.target)) return;
        e.stopImmediatePropagation();
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (USE_EVENTS.includes(e.type as (typeof USE_EVENTS)[number])) {
        // The first touch after the hour closes the screen and goes no further.
        if (closeIfIdle()) {
          e.stopImmediatePropagation();
          if (e.cancelable) e.preventDefault();
          return;
        }
        markUse();
      }
    };
    const onBack = () => { closeIfIdle(); };

    let asking = false;
    const tick = async () => {
      if (locked || holds > 0 || asking) return;
      if (Date.now() - lastUse >= ASK_SERVER_AFTER_MS) {
        asking = true;
        try {
          if (await serverWorkRunning(agentSlug)) { markUse(); return; }
        } finally { asking = false; }
      }
      closeIfIdle();
    };

    // Scrolling and touch stay passive (they never save anything; stopping
    // their spread is enough). The rest may be cancelled.
    const optsOf = (type: string) => ({ capture: true, passive: type === 'wheel' || type === 'touchstart' });
    for (const type of BLOCK_EVENTS) window.addEventListener(type, onUse, optsOf(type));
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    const timer = window.setInterval(() => { void tick(); }, CHECK_EVERY_MS);
    setWriteGate(() => (closeIfIdle() ? new IdleLockedError() : null));

    return () => {
      for (const type of BLOCK_EVENTS) window.removeEventListener(type, onUse, { capture: true });
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
      window.clearInterval(timer);
      setWriteGate(null);
      locked = false;
    };
  }, [agentSlug, armed]);

  // Closed: this browser's unsaved copies go, so a refresh can't bring the
  // stale work back. Runs after the agent screen has left the page.
  useEffect(() => {
    if (isLocked) void discardLocalCopies(agentSlug);
  }, [isLocked, agentSlug]);

  const reopen = useCallback(async () => {
    // Again, right before: a write-through still on its way may have put the
    // folder copy back. Then a clean page — every cache and timer from scratch,
    // the agent read from the server (the same path as Reset).
    await discardLocalCopies(agentSlug);
    window.location.reload();
  }, [agentSlug]);

  return { locked: isLocked, reopen };
}
