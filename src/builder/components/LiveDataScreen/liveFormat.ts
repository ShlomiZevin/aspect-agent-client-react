/**
 * Small formatters shared by the Live data screen, its run modal and
 * Admin → Live data. One wording for a status everywhere.
 */

import type { LiveRun, LiveRunStatus, LiveSource } from '../../types';

export function relative(iso: string | null | undefined): string {
  if (!iso) return 'never';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return '—';
  if (ms < 0) {
    // A future time (next run).
    const m = Math.round(-ms / 60000);
    if (m < 1) return 'in a moment';
    if (m < 60) return `in ${m}m`;
    const h = Math.round(m / 60);
    return h < 48 ? `in ${h}h` : `in ${Math.round(h / 24)}d`;
  }
  const s = Math.round(ms / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function when(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-GB', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
  } catch { return iso; }
}

export function clock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  } catch { return iso; }
}

export function duration(ms: number | null | undefined): string {
  if (ms == null) return '—';
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function cost(usd: number | null | undefined): string {
  if (usd == null) return '—';
  if (usd === 0) return '$0';
  return usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(3)}`;
}

export const num = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('en-US'));

export const STATUS_LABEL: Record<LiveRunStatus, string> = {
  running: 'Running',
  updated: 'Updated',
  unchanged: 'Unchanged',
  failed: 'Failed',
};

export const STATUS_TIP: Record<LiveRunStatus, string> = {
  running: 'Reading its inputs now',
  updated: 'Something changed — the text was rewritten',
  unchanged: 'Nothing new came in — the text stayed, no model call',
  failed: 'The run failed — the previous text stays',
};

/** Pill tone per status — the class names of TriggersScreen.module.css. */
export const STATUS_TONE: Record<LiveRunStatus, 'pillRun' | 'pillOk' | 'pillMuted' | 'pillBad'> = {
  running: 'pillRun',
  updated: 'pillOk',
  unchanged: 'pillMuted',
  failed: 'pillBad',
};

/** The status a source shows: running beats its last run. */
export function sourceStatus(s: LiveSource): LiveRunStatus | null {
  if (s.running) return 'running';
  return s.lastRun?.status ?? null;
}

export function failedInputs(s: LiveSource) {
  return Object.values(s.inputs || {}).filter(i => i.status === 'failed');
}

export const TRIGGER_LABEL: Record<LiveRun['trigger'], string> = {
  schedule: 'Schedule',
  manual: 'Run now',
  mcp: 'MCP',
};

export function everyLabel(min: number): string {
  if (min % 1440 === 0) return min === 1440 ? 'Once a day' : `Every ${min / 1440} days`;
  if (min % 60 === 0) return min === 60 ? 'Every hour' : `Every ${min / 60} hours`;
  return `Every ${min} minutes`;
}

/** Every word the run detail shows — English by default (the Builder). */
export interface LiveRunDetailText {
  loading: string;
  status: string;
  started: string;
  took: string;
  stillRunning: string;
  by: string;
  itemsRead: string;
  model: string;
  notCalled: string;
  tokens: string;
  tokensValue: (inTokens: string, outTokens: string) => string;
  cost: string;
  error: string;
  log: string;
  noLog: string;
  wrote: string;
  cut: string;
  cutTip: string;
  unchanged: string;
  noText: string;
  statusLabel: Record<LiveRunStatus, string>;
  statusTip: Record<LiveRunStatus, string>;
  trigger: Record<LiveRun['trigger'], string>;
  when: (iso: string | null | undefined) => string;
  duration: (ms: number | null | undefined) => string;
}

export const LIVE_RUN_TEXT_EN: LiveRunDetailText = {
  loading: 'Loading…',
  status: 'Status',
  started: 'Started',
  took: 'Took',
  stillRunning: 'still running',
  by: 'By',
  itemsRead: 'Items read',
  model: 'Model',
  notCalled: 'not called',
  tokens: 'Tokens',
  tokensValue: (i, o) => `${i} in · ${o} out`,
  cost: 'Cost',
  error: 'Error',
  log: 'Log',
  noLog: 'No log lines.',
  wrote: 'Text it wrote',
  cut: 'cut',
  cutTip: "Cut to the source's character cap",
  unchanged: 'Nothing new — the text stayed as it was.',
  noText: 'No text.',
  statusLabel: STATUS_LABEL,
  statusTip: STATUS_TIP,
  trigger: TRIGGER_LABEL,
  when,
  duration,
};
