/**
 * A conversation read turn by turn — the logic behind Admin → Conversations'
 * reader (AdminDashboard/ConversationsTab.tsx) and the management center's
 * conversation page (src/manage/pages/ConversationsPage, task #1066). Pure:
 * no React, no styling. Data: builder/services/conversationReader.js.
 *
 * A turn = the user's message → the steps it set off → the reply → the
 * steps that ran after the reply. Turn 0 = the agent spoke first.
 */

import type { ConversationRunSummary } from './state/builderApi';

/** The least a message needs to be placed in a turn. */
export interface TurnMessageBase {
  id: number;
  role: string;
  content: string;
  createdAt: string;
}

export interface Turn<M extends TurnMessageBase = TurnMessageBase> {
  /** 0 = the agent spoke before the user did (an opening / proactive message). */
  n: number;
  user: M | null;
  replies: M[];
  before: ConversationRunSummary[];
  after: ConversationRunSummary[];
  failed: number;
  moved: string | null;
  /** The crew that handled this turn (the one whose talker answered). */
  crew: string | null;
  /** First step's start → last before-the-reply step's end. */
  ms: number;
}

export const isAfter = (r: ConversationRunSummary) => r.lane === 'offline' || r.lane === 'background';
export const isBad = (r: ConversationRunSummary) => r.status === 'error' || !!r.error;

export function buildTurns<M extends TurnMessageBase>(messages: M[], runs: ConversationRunSummary[]): Turn<M>[] {
  const turns: Turn<M>[] = [];
  let cur: Turn<M> | null = null;
  const blank = (user: M | null): Turn<M> => ({ n: 0, user, replies: [], before: [], after: [], failed: 0, moved: null, crew: null, ms: 0 });
  for (const m of messages) {
    if (m.role === 'user') {
      cur = blank(m);
      turns.push(cur);
    } else if (m.role === 'assistant') {
      if (!cur) { cur = blank(null); turns.push(cur); }
      cur.replies.push(m);
    }
  }
  // Number the user turns 1..N (an opening turn stays 0), as the server does.
  let k = 0;
  for (const t of turns) if (t.user) t.n = ++k;
  const byTurn = new Map(turns.map(t => [t.n, t]));
  const ends = new Map<number, number>();
  for (const r of runs) {
    const t = byTurn.get(r.turn ?? -1);
    if (!t) continue;
    (isAfter(r) ? t.after : t.before).push(r);
    if (isBad(r)) t.failed += 1;
    if (r.transitionTo) t.moved = r.transitionTo;
    if (!isAfter(r) && r.durationMs != null) {
      ends.set(t.n, Math.max(ends.get(t.n) ?? 0, new Date(r.startedAt).getTime() + r.durationMs));
    }
  }
  let prev: Turn<M> | null = null;
  for (const t of turns) {
    const first = t.before[0];
    const end = ends.get(t.n);
    t.ms = first && end ? end - new Date(first.startedAt).getTime() : 0;
    // The crew the turn started in (its first crew step; else where the last turn left off)…
    const own = t.before.find(r => r.crewName) ?? t.after.find(r => r.crewName);
    t.crew = own?.crewName ?? prev?.moved ?? prev?.crew ?? null;
    // …and, only when different, the crew it ended in.
    if (t.moved === t.crew) t.moved = null;
    prev = t;
  }
  return turns;
}

/**
 * What the agent knew and thought after a turn — replayed from every
 * step's writes up to and including that turn. `newNow` = profile fields
 * written in that very turn.
 */
export function agentViewAt(runs: ConversationRunSummary[], turn: number): {
  known: Map<string, unknown>;
  newNow: Set<string>;
  thinking: Map<string, Map<string, unknown>>;
} {
  const known = new Map<string, unknown>();
  const newNow = new Set<string>();
  const thinking = new Map<string, Map<string, unknown>>();
  for (const r of runs) {
    if ((r.turn ?? 0) > turn) continue;
    for (const w of r.writes) {
      if (w.kind === 'thinking') {
        const dom = w.domain || 'thinking';
        if (!thinking.has(dom)) thinking.set(dom, new Map());
        thinking.get(dom)!.set(w.field, w.value);
      } else if (w.value !== null && w.value !== undefined && w.value !== '') {
        known.set(w.field, w.value);
        if (r.turn === turn) newNow.add(w.field);
      }
    }
  }
  return { known, newNow, thinking };
}

/** The last turn any step ran in. */
export const lastRunTurn = (runs: ConversationRunSummary[]) => runs.reduce((mx, r) => Math.max(mx, r.turn ?? 0), 0);

/** snake_case / kebab-case → "Words like this". */
export function humanize(key: string): string {
  const t = String(key).replace(/^_+/, '').replace(/[_-]+/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : key;
}

/** Any value as one line of text. */
export function short(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v);
}

export const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
