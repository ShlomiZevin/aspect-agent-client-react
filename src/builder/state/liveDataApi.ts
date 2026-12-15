/**
 * liveDataApi — client calls for Live data (#1058).
 *
 * An agent's live sources bring outside information in on a schedule
 * (news feeds, rates…). They are NOT in the agent document — no versions —
 * so they are read and written here, never through BuilderContext's doc.
 * Server: aspect-agent-server/liveData/route.js (`/api/live-data`).
 */

import type {
  LiveReaderKind, LiveRun, LiveSource, LiveSourceInput, LiveSourceSchedule, LiveSourceType,
} from '../types';
import { apiFetch } from '../../access/apiFetch';

const BASE_URL =
  (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ||
  'https://aspect-agent-server-1018338671074.europe-west1.run.app';

/** The server's `{ error, code }`, kept whole so a screen can tell
 *  "not set up here yet" (503 live_data_missing) from a real failure. */
export class LiveDataApiError extends Error {
  status: number;
  code: string | null;
  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.name = 'LiveDataApiError';
    this.status = status;
    this.code = code;
  }
}

export const isLiveDataMissing = (e: unknown) =>
  e instanceof LiveDataApiError && e.code === 'live_data_missing';

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${BASE_URL}/api/live-data${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let msg = text;
    let code: string | null = null;
    try {
      const j = JSON.parse(text);
      msg = j.error || text;
      code = j.code || null;
    } catch { /* keep raw */ }
    throw new LiveDataApiError(msg || `${res.status} ${res.statusText}`, res.status, code);
  }
  return res.json() as Promise<T>;
}

const enc = encodeURIComponent;

export interface LiveSourcePatch {
  name?: string;
  settings?: Record<string, unknown> & { inputs?: LiveSourceInput[] };
  schedule?: Partial<LiveSourceSchedule>;
  maxChars?: number;
  enabled?: boolean;
}

export interface LiveSourceCreate extends LiveSourcePatch {
  typeId: string;
  key?: string;
}

/** The schedule choices the server accepts (liveData/schedule.js EVERY). */
export const LIVE_EVERY_MINUTES = [15, 30, 60, 120, 180, 360, 720, 1440];
export const LIVE_MAX_CHARS = { min: 500, max: 50000 };

export function fetchLiveTypes() {
  return http<{ types: LiveSourceType[]; readers: LiveReaderKind[] }>('/types');
}

export function fetchLiveSources(agentSlug: string) {
  return http<{ agent: { id: string; slug: string; name: string }; sources: LiveSource[] }>(
    `/agents/${enc(agentSlug)}/sources`,
  );
}

export function createLiveSource(agentSlug: string, body: LiveSourceCreate) {
  return http<{ source: LiveSource }>(`/agents/${enc(agentSlug)}/sources`, {
    method: 'POST',
    body: JSON.stringify(body),
  }).then(r => r.source);
}

export function updateLiveSource(agentSlug: string, key: string, patch: LiveSourcePatch) {
  return http<{ source: LiveSource }>(`/agents/${enc(agentSlug)}/sources/${enc(key)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }).then(r => r.source);
}

export function deleteLiveSource(agentSlug: string, key: string) {
  return http<{ deleted: string }>(`/agents/${enc(agentSlug)}/sources/${enc(key)}`, { method: 'DELETE' });
}

export function runLiveSource(agentSlug: string, key: string) {
  return http<{ runId: string; alreadyRunning: boolean }>(
    `/agents/${enc(agentSlug)}/sources/${enc(key)}/run`,
    { method: 'POST' },
  );
}

export function fetchLiveRuns(agentSlug: string, opts: { source?: string; limit?: number; before?: string } = {}) {
  const q = new URLSearchParams();
  if (opts.source) q.set('source', opts.source);
  if (opts.limit) q.set('limit', String(opts.limit));
  if (opts.before) q.set('before', opts.before);
  const qs = q.toString();
  return http<{ runs: LiveRun[] }>(`/agents/${enc(agentSlug)}/runs${qs ? `?${qs}` : ''}`).then(r => r.runs);
}

export function fetchLiveRun(runId: string) {
  return http<{ run: LiveRun }>(`/runs/${enc(runId)}`).then(r => r.run);
}
