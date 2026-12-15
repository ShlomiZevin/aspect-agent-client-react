/**
 * "מידע חי" (#1058) — what a source's state is, and what kind of reader an
 * input is (for its plain icon). One rule for the agent page and "all".
 */

import type { LiveSource } from '../../../builder/types';
import type { SourceState } from './liveDataCopy';

/** The page's path under a scope (pages.ts + the links from "all"). */
export const LIVE_DATA_PATH = 'live-data';

/** A run this page started and the server hasn't shown yet (key → runId). */
export type Starting = Record<string, string>;

/** Running: the server says so, or we just started it and its run hasn't come back as the last one. */
export function isRunning(s: LiveSource, starting: Starting = {}): boolean {
  if (s.running || s.lastRun?.status === 'running') return true;
  const id = starting[s.key];
  return !!id && s.lastRun?.id !== id;
}

export function stateOf(s: LiveSource, starting: Starting = {}): SourceState {
  if (isRunning(s, starting)) return 'running';
  if (!s.enabled) return 'off';
  if (!s.lastRun) return 'never';
  if (s.lastRun.status === 'failed') return 'failed';
  if (Object.values(s.inputs || {}).some(i => i.status === 'failed')) return 'partial';
  return 'ok';
}

/** Worst first — an agent shows its worst source. */
export const STATE_ORDER: SourceState[] = ['failed', 'partial', 'running', 'never', 'off', 'ok'];

export type ReaderKind = 'feed' | 'api' | 'web' | 'sheet' | 'data' | 'other';

/** A reader kind ('rss', 'bank-of-israel', later api / scraper / sheet…) → its plain picture. */
export function readerKind(kind: string | null | undefined): ReaderKind {
  const k = String(kind || '').toLowerCase();
  if (/rss|atom|feed/.test(k)) return 'feed';
  if (/api|json|rest|graphql|webhook/.test(k)) return 'api';
  if (/sheet|csv|excel|xlsx/.test(k)) return 'sheet';
  if (/web|scrap|html|page|site|url/.test(k)) return 'web';
  if (/bank|data|rate|stat|gov|index/.test(k)) return 'data';
  return 'other';
}

export interface InputRow {
  id: string;
  name: string;
  kind: string;
  url?: string;
  status: 'ok' | 'failed' | null;
  items: number;
  error?: string;
}

/** The source's inputs from its settings, each with its last status; a type without `inputs` shows what it last read. */
export function inputRows(s: LiveSource): InputRow[] {
  const last = s.inputs || {};
  const set = Array.isArray(s.settings?.inputs) ? s.settings.inputs : null;
  if (set) {
    return set.map(i => {
      const st = last[i.id];
      return { id: i.id, name: i.name || st?.name || i.id, kind: i.kind, url: i.url, status: st?.status ?? null, items: st?.items ?? 0, error: st?.error };
    });
  }
  return Object.entries(last).map(([id, st]) => ({ id, name: st.name || id, kind: st.kind, status: st.status, items: st.items, error: st.error }));
}
