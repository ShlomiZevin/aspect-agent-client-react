/**
 * The management center (task #985) — server: builder/routes/manageRoute.js.
 *
 * Signed in with Google: the server's session token rides on every call as
 * `Authorization: Bearer …` (src/manage/session.ts keeps it). A 401 means
 * the session is gone — the token is dropped and the app shows the sign-in
 * screen again (`onSignedOut`).
 */

import { getBaseURL } from './api';
import { clearToken, getToken } from '../manage/session';
import type {
  CustomerProblemsResponse, ManageConversation, ManageErrorCode, ManageMe, ManageSignIn, ProblemPeriod,
  ManageUser, ManageUserDetail, ManageUsersResponse, ManageConversationsResponse,
  FieldSetupChange, FieldSetupResponse, TeamResponse, ErrorCenterResponse, ErrorCasesResponse, AlertMinSeverity,
  RetentionAgentRef, RetentionChange, RetentionCount, RetentionKind, RetentionOverview, RetentionStatus, ManageLiveDataResponse, ManageLiveRunStart,
  WhatsAppResponse, WhatsAppChangeResult, WhatsAppTeam, WhatsAppTemplateChoice, WhatsAppPhoneResult,
  ManageAgentsResponse, ManageModelUsageResponse, ManageModelUsageOverview, ManageBillingResponse,
} from '../types/manage';
import type { UsageInteraction } from '../builder/state/builderApi';
import type { LiveRun } from '../builder/types';
import type {
  ConversationChannel, ConversationTileFilter, ManageConversationListResponse, ManageConversationReader, ManageIdentityPage, ManageIdentitySide, ManageRun,
  WhatsAppSendOptions, WhatsAppSendResult,
} from '../types/manageConversations';

/** The conversations page's list query (#1066). */
export interface ConversationListQuery {
  period: ProblemPeriod;
  q?: string;
  channel?: ConversationChannel | null;
  filter?: ConversationTileFilter | null;
  page?: number;
}

const listQuery = (a: ConversationListQuery) => {
  const p = new URLSearchParams(periodQuery(a.period));
  if (a.q) p.set('q', a.q);
  if (a.channel) p.set('channel', a.channel);
  if (a.filter) p.set('filter', a.filter);
  if (a.page && a.page > 1) p.set('page', String(a.page));
  return p.toString();
};

/** ?range=today|week, or ?from=&to= (#1001). */
const periodQuery = (p: ProblemPeriod) => (p.range === 'custom'
  ? `from=${encodeURIComponent(p.from)}&to=${encodeURIComponent(p.to)}`
  : `range=${p.range}`);

/** Which row's cases: a kind (or 'no_reply'), an agent's add-on, an agent's trigger at one stage (#1118). */
export type ErrorCasesOf =
  | { kind: string }
  | { agentSlug: string | null; addon: string }
  | { agentSlug: string | null; trigger: string | null; stage: string };

/** The usage report's filters + view (#1068) — empty ones left out. */
export interface ModelUsageQuery {
  crew?: string;
  addon?: string;
  model?: string;
  view?: 'runs' | 'conversations';
  offset?: number;
  limit?: number;
}

const usageQuery = (p: ProblemPeriod, q: ModelUsageQuery & { id?: string } = {}) => {
  const sp = new URLSearchParams(periodQuery(p));
  for (const [k, v] of Object.entries(q)) if (v != null && v !== '') sp.set(k, String(v));
  return sp.toString();
};

const ROOT = () => `${import.meta.env.DEV && !import.meta.env.VITE_API_URL ? 'http://localhost:3000' : getBaseURL()}/api/manage`;

/** A refused call: HTTP status + the server's code (+ the address on no_access, + the whole body). */
export class ManageApiError extends Error {
  readonly status: number;
  readonly code: ManageErrorCode | null;
  readonly email: string | null;
  /** The refusal's whole JSON body — e.g. a 409 confirm_needed's warning (WhatsApp, #1037). */
  readonly body: Record<string, unknown> | null;

  constructor(message: string, status: number, code: ManageErrorCode | null, email: string | null, body: Record<string, unknown> | null = null) {
    super(message);
    this.name = 'ManageApiError';
    this.status = status;
    this.code = code;
    this.email = email;
    this.body = body;
  }
}

type Listener = () => void;
const signedOutListeners = new Set<Listener>();

/** Called when any call finds the session gone (401). */
export function onSignedOut(fn: Listener): () => void {
  signedOutListeners.add(fn);
  return () => { signedOutListeners.delete(fn); };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${ROOT()}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null) as { error?: string; code?: ManageErrorCode; email?: string } | null;
    const err = new ManageApiError(body?.error || `${res.status} ${res.statusText}`, res.status, body?.code ?? null, body?.email ?? null,
      body as Record<string, unknown> | null);
    if (res.status === 401 && token && path !== '/auth/google') {
      clearToken();
      signedOutListeners.forEach(fn => fn());
    }
    throw err;
  }
  return res.json() as Promise<T>;
}

export const manageService = {
  /** The Google OAuth web client id ('' = Google sign-in not configured on this server). */
  getAuthConfig: () => request<{ clientId: string }>('/auth/config'),

  /** Trade a Google ID token for a session. 403 code 'no_access' carries the address. */
  signInWithGoogle: (idToken: string) =>
    request<ManageSignIn>('/auth/google', { method: 'POST', body: JSON.stringify({ idToken }) }),

  /** Who is signed in, and what they may open. */
  getMe: () => request<ManageMe>('/me'),

  /** One agent's customer conversations of the period + their problems. */
  getAgentProblems: (agentSlug: string, period: ProblemPeriod) =>
    request<CustomerProblemsResponse>(`/agents/${encodeURIComponent(agentSlug)}/customer-problems?${periodQuery(period)}`),

  /** Every agent (every-agent grant only). */
  getAllProblems: (period: ProblemPeriod) =>
    request<CustomerProblemsResponse>(`/customer-problems?${periodQuery(period)}`),

  /** One agent's customer conversations of the period (#1001). */
  getAgentConversations: (agentSlug: string, period: ProblemPeriod) =>
    request<ManageConversationsResponse>(`/agents/${encodeURIComponent(agentSlug)}/conversations?${periodQuery(period)}`),

  /** Every agent's customer conversations of the period (every-agent grant only). */
  getAllConversations: (period: ProblemPeriod) =>
    request<ManageConversationsResponse>(`/conversations?${periodQuery(period)}`),

  /** One customer conversation's basic facts — the "צפייה" window. */
  getConversation: (agentSlug: string, conversationId: number) =>
    request<ManageConversation>(`/agents/${encodeURIComponent(agentSlug)}/conversations/${conversationId}`),

  /** The conversations page (#1066): one agent's conversations — Admin's list, with each customer conversation's status. */
  getAgentConversationList: (agentSlug: string, q: ConversationListQuery) =>
    request<ManageConversationListResponse>(`/agents/${encodeURIComponent(agentSlug)}/conversation-list?${listQuery(q)}`),

  /** Every agent's (every-agent grant only). */
  getAllConversationList: (q: ConversationListQuery) =>
    request<ManageConversationListResponse>(`/conversation-list?${listQuery(q)}`),

  /** One conversation turn by turn — messages, steps, profile, problems. */
  getConversationReader: (agentSlug: string, conversationId: number) =>
    request<ManageConversationReader>(`/agents/${encodeURIComponent(agentSlug)}/conversations/${conversationId}/reader`),

  /** One step (add-on run) in full. */
  getConversationRun: (agentSlug: string, runId: string) =>
    request<{ run: ManageRun }>(`/agents/${encodeURIComponent(agentSlug)}/runs/${encodeURIComponent(runId)}`).then(r => r.run),

  /** One agent's customer-chat users (real + test). */
  getAgentUsers: (agentSlug: string) =>
    request<ManageUsersResponse>(`/agents/${encodeURIComponent(agentSlug)}/users`),

  /** Every agent's users (every-agent grant only). */
  getAllUsers: () => request<ManageUsersResponse>('/users'),

  /** One identity of our team and all its conversations (#1118); no agent = every agent, no email = not attributed. */
  getTeamIdentity: (agentSlug: string | null, side: ManageIdentitySide, email: string | null, page: number) =>
    request<ManageIdentityPage>(`${agentSlug ? `/agents/${encodeURIComponent(agentSlug)}` : ''}/team-identity?${new URLSearchParams({ side, ...(email ? { email } : {}), page: String(page) })}`),

  /** One user + their customer conversations on that agent. */
  getUser: (agentSlug: string, userId: number) =>
    request<ManageUserDetail>(`/agents/${encodeURIComponent(agentSlug)}/users/${userId}`),

  /** Suspend (true) / reactivate (false) — the same operation as Admin → Users. */
  setUserSuspended: (agentSlug: string, userId: number, suspended: boolean) =>
    request<{ user: ManageUser }>(`/agents/${encodeURIComponent(agentSlug)}/users/${userId}/suspend`, { method: 'POST', body: JSON.stringify({ suspended }) }),

  /** Add a user for one agent (#1002) — the same operation as Admin → Users → Add user. */
  createUser: (agentSlug: string, body: { name: string; phone: string; autoSuspendHours: 24 | 48 | null }) =>
    request<{ user: ManageUser }>(`/agents/${encodeURIComponent(agentSlug)}/users`, { method: 'POST', body: JSON.stringify(body) }),

  /** Turn the user's auto-suspend off (#1002). */
  clearAutoSuspend: (agentSlug: string, userId: number) =>
    request<{ user: ManageUser }>(`/agents/${encodeURIComponent(agentSlug)}/users/${userId}/auto-suspend`, { method: 'DELETE' }),

  /** One agent's field setup (#1022). */
  getFieldSetup: (agentSlug: string) =>
    request<FieldSetupResponse>(`/agents/${encodeURIComponent(agentSlug)}/field-setup`),

  /** Change it (every-agent grant only): a new version. 409 code 'changed' when the agent changed since `token` was read. */
  changeFieldSetup: (agentSlug: string, body: { token: string; changes: FieldSetupChange[] }) =>
    request<FieldSetupResponse & { saved: boolean }>(`/agents/${encodeURIComponent(agentSlug)}/field-setup`, { method: 'POST', body: JSON.stringify(body) }),

  /** The agents page (every-agent grant only): every agent, one row (#1118). */
  getAgents: () => request<ManageAgentsResponse>('/agents-overview'),

  /** The error center (every-agent grant only): every kind of error, where it shows, who gets the email, and what failed in the period (#1118). */
  getErrorCenter: (period: ProblemPeriod) => request<ErrorCenterResponse>(`/error-center?${periodQuery(period)}`),

  /** One kind's alert setting — only what is sent changes. Answers with the whole overview. */
  setErrorAlert: (kind: string, body: { recipients?: string[]; minSeverity?: AlertMinSeverity }, period: ProblemPeriod) =>
    request<ErrorCenterResponse>(`/error-center/kinds/${encodeURIComponent(kind)}?${periodQuery(period)}`, { method: 'PUT', body: JSON.stringify(body) }),

  /** The cases behind one row's count (#1065, #1118): every time it happened in the period, newest first. */
  getErrorCases: (of: ErrorCasesOf, period: ProblemPeriod) => {
    const p = periodQuery(period);
    if ('kind' in of) return request<ErrorCasesResponse>(`/error-center/kinds/${encodeURIComponent(of.kind)}/cases?${p}`);
    const q = new URLSearchParams({ agent: of.agentSlug || '' });
    if ('addon' in of) { q.set('addon', of.addon); return request<ErrorCasesResponse>(`/error-center/addon-cases?${q}&${p}`); }
    q.set('trigger', of.trigger || '');
    q.set('stage', of.stage);
    return request<ErrorCasesResponse>(`/error-center/trigger-cases?${q}&${p}`);
  },

  /** One kind back to the default setting. */
  resetErrorAlert: (kind: string, period: ProblemPeriod) =>
    request<ErrorCenterResponse>(`/error-center/kinds/${encodeURIComponent(kind)}?${periodQuery(period)}`, { method: 'DELETE' }),

  /** The team page (every-agent grant only): who opens the Builder, who manages every agent. */
  getTeam: () => request<TeamResponse>('/team'),

  /** Add a person with the switches asked for. Answers with the whole list. */
  addTeamPerson: (body: { email: string; builder: boolean; manage: boolean }) =>
    request<TeamResponse>('/team', { method: 'POST', body: JSON.stringify(body) }),

  /** One switch of one person. Answers with the whole list. */
  setTeamSwitch: (email: string, change: { builder: boolean } | { manage: boolean }) =>
    request<TeamResponse>(`/team/${encodeURIComponent(email)}`, { method: 'PATCH', body: JSON.stringify(change) }),

  /** Both switches off (per-agent grants stay). Answers with the whole list. */
  removeTeamPerson: (email: string) =>
    request<TeamResponse>(`/team/${encodeURIComponent(email)}`, { method: 'DELETE' }),

  /** Data retention: every agent's periods (every-agent grant only). */
  getRetentionOverview: () => request<RetentionOverview>('/retention'),

  /** One agent's periods, last deletions and changes. */
  getRetention: (agent: RetentionAgentRef) => request<RetentionStatus>(`/retention/agent?${new URLSearchParams(agent)}`),

  /** What the next deletion would take with these periods (Lybi team only; nothing changes). */
  previewRetention: (agent: RetentionAgentRef, change: RetentionChange) =>
    request<{ counts: Record<RetentionKind, RetentionCount> }>(`/retention/agent/preview?${new URLSearchParams(agent)}`, { method: 'POST', body: JSON.stringify(change) }),

  /**
   * Change some of its periods (Lybi team only). `expected` = the conversations the person saw and agreed to.
   * More than that now: 409 confirm_needed, with the new counts in `body.counts`, nothing saved.
   */
  setRetention: (agent: RetentionAgentRef, periods: RetentionChange, expected: Partial<Record<RetentionKind, number>>) =>
    request<RetentionStatus>(`/retention/agent?${new URLSearchParams(agent)}`, { method: 'PUT', body: JSON.stringify({ periods, expected }) }),

  /** Delete now, this agent only (Lybi team only). 409 running | nothing_set | not_ready | old_setting. */
  runRetention: (agent: RetentionAgentRef) =>
    request<RetentionStatus>(`/retention/agent/run?${new URLSearchParams(agent)}`, { method: 'POST', body: '{}' }),

  /** One agent's live sources (with their latest text) + its runs (#1058). */
  getAgentLiveData: (agentSlug: string) =>
    request<ManageLiveDataResponse>(`/agents/${encodeURIComponent(agentSlug)}/live-data`),

  /** Every agent's live sources (no text) + the latest runs (every-agent grant only). */
  getAllLiveData: () => request<ManageLiveDataResponse>('/live-data'),

  /** Run one source now. A source that is already running answers with that run. */
  runLiveSource: (agentSlug: string, key: string) =>
    request<ManageLiveRunStart>(`/agents/${encodeURIComponent(agentSlug)}/live-data/${encodeURIComponent(key)}/run`, { method: 'POST', body: '{}' }),

  /** One run in full — its log and the text it wrote. */
  getLiveRun: (runId: string) =>
    request<{ run: LiveRun }>(`/live-data/runs/${encodeURIComponent(runId)}`).then(r => r.run),

  /** The environment's WhatsApp numbers, who answers each, the latest changes (#1037, every-agent grant only). */
  getWhatsApp: () => request<WhatsAppResponse>('/whatsapp'),

  /**
   * Point a number at an agent. Taking it from another agent without `confirm`
   * → 409 code 'confirm_needed' (the body's `warning` — WhatsAppConfirmNeeded).
   */
  connectWhatsAppNumber: (phoneNumberId: string, agentId: string, confirm = false) =>
    request<WhatsAppChangeResult>(`/whatsapp/numbers/${encodeURIComponent(phoneNumberId)}/connect`,
      { method: 'POST', body: JSON.stringify({ agentId, ...(confirm ? { confirm: true } : {}) }) }),

  /** Replace our team's phones (#1077). A phone that can't be one → 400 bad_phone. */
  setWhatsAppTeam: (phones: string[], owners: Record<string, string | null>) =>
    request<WhatsAppTeam>('/whatsapp/team', { method: 'PUT', body: JSON.stringify({ phones, owners }) }),

  /** The templates a number sends when the customer hasn't written for over a day (#1094) — the whole list. */
  setWhatsAppTemplates: (phoneNumberId: string, templates: { name: string; language: string }[]) =>
    request<WhatsAppTemplateChoice>(`/whatsapp/numbers/${encodeURIComponent(phoneNumberId)}/templates`,
      { method: 'PUT', body: JSON.stringify({ templates }) }),

  /** A customer's phone → an agent on a number, or move it to another (#1092). One agent per phone per number. */
  setWhatsAppPhone: (phoneNumberId: string, phone: string, agentId: string) =>
    request<WhatsAppPhoneResult>(`/whatsapp/numbers/${encodeURIComponent(phoneNumberId)}/phones`,
      { method: 'PUT', body: JSON.stringify({ phone, agentId }) }),

  /** Remove a phone's match: it goes to the number's own agent again. */
  removeWhatsAppPhone: (phoneNumberId: string, phone: string) =>
    request<{ removed: boolean; phoneNumberId: string; phone: string }>(
      `/whatsapp/numbers/${encodeURIComponent(phoneNumberId)}/phones/${encodeURIComponent(phone)}`, { method: 'DELETE' }),

  /** A WhatsApp conversation: the number's approved templates, and whether one can go now (#1101, every-agent grant only). */
  getConversationTemplates: (agentSlug: string, conversationId: number) =>
    request<WhatsAppSendOptions>(`/agents/${encodeURIComponent(agentSlug)}/conversations/${conversationId}/whatsapp-templates`),

  /** Send one on its own to the conversation's phone; it becomes the agent's message in the conversation. */
  sendConversationTemplate: (agentSlug: string, conversationId: number, t: { name: string; language: string }, values: Record<string, string>) =>
    request<WhatsAppSendResult>(`/agents/${encodeURIComponent(agentSlug)}/conversations/${conversationId}/whatsapp-templates`,
      { method: 'POST', body: JSON.stringify({ name: t.name, language: t.language, values }) }),

  /** Back to the default reply (no agent). Same 409 as connect. */
  disconnectWhatsAppNumber: (phoneNumberId: string, confirm = false) =>
    request<WhatsAppChangeResult>(`/whatsapp/numbers/${encodeURIComponent(phoneNumberId)}/disconnect`,
      { method: 'POST', body: JSON.stringify(confirm ? { confirm: true } : {}) }),

  /** "שימוש במודלים" (#1068): one agent's model calls — Admin's LLM Usage report on this period. */
  getAgentModelUsage: (agentSlug: string, period: ProblemPeriod, q: ModelUsageQuery = {}) =>
    request<ManageModelUsageResponse>(`/agents/${encodeURIComponent(agentSlug)}/model-usage?${usageQuery(period, q)}`),

  /** One conversation's calls (or 'unlinked'), split by interaction. */
  getAgentModelUsageConversation: (agentSlug: string, period: ProblemPeriod, id: string, q: ModelUsageQuery = {}) =>
    request<{ conversationId: string | null; interactions: UsageInteraction[] }>(
      `/agents/${encodeURIComponent(agentSlug)}/model-usage/conversation?${usageQuery(period, { ...q, view: undefined, offset: undefined, limit: undefined, id })}`),

  /** Every agent's calls, tokens and estimated cost (every-agent grant only). */
  getAllModelUsage: (period: ProblemPeriod) => request<ManageModelUsageOverview>(`/model-usage?${periodQuery(period)}`),

  /** "חיוב בפועל" (#1068 / #964): what OpenAI and Anthropic charged, next to our estimate (every-agent grant only). */
  getBilling: (period: ProblemPeriod) => request<ManageBillingResponse>(`/billing?${periodQuery(period)}`),

  /** Delete the user and their conversations. */
  deleteUser: (agentSlug: string, userId: number) =>
    request<{ deleted: true; userId: number; conversations: number }>(`/agents/${encodeURIComponent(agentSlug)}/users/${userId}`, { method: 'DELETE' }),
};
