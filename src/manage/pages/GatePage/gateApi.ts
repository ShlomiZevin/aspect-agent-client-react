/**
 * Lybi Gate (beta) — the client of /api/gate (server: aspect-agent-server/gate/).
 * The management center's session token rides on every call, like
 * manageService; a 401 hands over to the center's own sign-out (it re-checks
 * /me, which drops the session and shows the sign-in screen).
 */

import { getBaseURL } from '../../../services/api';
import { manageService } from '../../../services/manageService';
import { getToken } from '../../session';

export interface GateKey { id: string; name: string; prefix: string; createdBy: string | null; createdAt: string; lastUsedAt: string | null; revokedAt: string | null; active: boolean; key?: string }
export interface GateConnection {
  id: string; kind: 'lookup' | 'handoff'; name: string; method: 'GET' | 'POST'; url: string; sendFields: string[];
  authHeader: string | null; hasSecret: boolean; enabled: boolean; lastCalledAt: string | null; lastStatus: string | null;
}
/** A value as Gate's own field rules left it, before #1035. Read only. */
export interface GateStoredValue { a: 'pass' | 'hide' | 'token' | 'enc' | 'conv'; v?: string; t?: string; sealed?: boolean; empty?: boolean }
export type GateData = Record<string, GateStoredValue>;
export interface GateRecord {
  id: string; source: 'api' | 'file' | 'bank'; externalRef: string | null;
  data: GateData; createdAt: string; answers?: GateRecord[];
}
export interface GateLogRow {
  id: number; at: string; kind: string; direction: 'in' | 'out' | 'admin'; status: 'ok' | 'rejected' | 'error';
  httpStatus: number | null; actor: string | null; connectionId: string | null; recordId: string | null;
  policyVersion: number | null; summary: Record<string, unknown>; durationMs: number | null;
}
export interface GateOverview {
  configured: boolean;
  keys: { active: number; total: number };
  connections: { id: string; kind: string; name: string; enabled: boolean; lastStatus: string | null; lastCalledAt: string | null }[];
  today: { kind: string; status: string; n: number }[];
}
/** What came in was checked and counted; none of it is saved. */
export interface GateIntakeResult { accepted: number; fields: number; saved: false }

export class GateApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(message: string, status: number, code: string | null) {
    super(message); this.name = 'GateApiError'; this.status = status; this.code = code;
  }
}

/** The server root (the same rule as manageService). */
export const gateRoot = () => `${import.meta.env.DEV && !import.meta.env.VITE_API_URL ? 'http://localhost:3000' : getBaseURL()}/api/gate`;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${gateRoot()}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null) as { error?: string; code?: string } | null;
    if (res.status === 401) manageService.getMe().catch(() => { /* the center signs out */ });
    throw new GateApiError(body?.error || `${res.status} ${res.statusText}`, res.status, body?.code ?? null);
  }
  return res.json() as Promise<T>;
}

const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) });

export const gateApi = {
  overview: () => request<GateOverview>('/overview'),
  keys: () => request<{ keys: GateKey[] }>('/keys'),
  createKey: (name: string) => post<{ key: GateKey }>('/keys', { name }),
  revokeKey: (id: string) => request<{ key: GateKey }>(`/keys/${id}`, { method: 'DELETE' }),

  connections: () => request<{ connections: GateConnection[] }>('/connections'),
  createConnection: (c: Partial<GateConnection> & { authSecret?: string }) => post<{ connection: GateConnection }>('/connections', c),
  updateConnection: (id: string, c: Partial<GateConnection> & { authSecret?: string }) =>
    request<{ connection: GateConnection }>(`/connections/${id}`, { method: 'PUT', body: JSON.stringify(c) }),
  deleteConnection: (id: string) => request<{ ok: true }>(`/connections/${id}`, { method: 'DELETE' }),
  testConnection: (id: string) => post<{ ok: boolean; httpStatus: number; ms: number; error?: string }>(`/connections/${id}/test`),
  setupMockBank: () => post<{ connections: GateConnection[] }>('/setup/mock-bank'),

  upload: (records: Record<string, unknown>[]) => post<GateIntakeResult>('/upload', { records }),
  records: () => request<{ records: GateRecord[] }>('/records?limit=30'),
  record: (id: string) => request<{ record: GateRecord }>(`/records/${id}`),
  log: () => request<{ log: GateLogRow[] }>('/log?limit=60'),
};
