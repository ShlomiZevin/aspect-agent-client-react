/**
 * Client API for Aspect Intelligence. Talks to /api/insights/* on the agent
 * server — a separate product from Aspect BI (/api/bi), see insightsService's
 * server counterpart at aspect-agent-server/insights/routes/insights.routes.js.
 */
import type { InsightSummary, TrackedMetric, InsightDetail, InvestigateResult, IntelligenceDatasetMeta, ActionPlan, InvestigationProgress } from '../types/insights';
import type { ChatCategory, QuickQuestion } from '../types/agent';

const PROD_BASE = 'https://aspect-agent-server-1018338671074.europe-west1.run.app';
const BASE = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_URL || PROD_BASE);

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}/api/insights${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (!res.ok) {
    let detail: string | null = null;
    try {
      const body = await res.json();
      detail = body?.error || body?.message || null;
    } catch { /* ignore */ }
    // `status` lets a caller tell "someone else saved first" (409) from a failure.
    throw Object.assign(new Error(detail || `Request failed: ${res.status}`), { status: res.status });
  }
  return res.json();
}

/** The chat welcome screen as stored for a client (task #127). */
export interface ChatWelcomeContent {
  quickQuestions: QuickQuestion[];
  /** The client's own tabs, in order; empty = tabs guessed from each tile's words. */
  chatCategories: ChatCategory[];
  /** Sent back on save so a save cannot overwrite a newer one. */
  version: number;
}

export const insightsService = {
  /**
   * The example questions this dataset's hero should offer.
   *
   * Per dataset, because the chips used to be the same three for everyone —
   * and two of them ask about stores and margins, which some clients simply do
   * not have. A suggestion the product then refuses is worse than none.
   */
  getExamplePrompts: (datasetId: string, lang?: string) =>
    request<{ examplePrompts: string[] }>(`/${encodeURIComponent(datasetId)}/prompts${lang ? `?lang=${encodeURIComponent(lang)}` : ''}`)
      .then(r => r.examplePrompts)
      .catch(() => []),

  /**
   * Data Chat quick-question tiles, admin-set per client (task #63). Empty
   * when unconfigured — ChatWelcome.tsx falls back to the agent's own
   * hardcoded quickQuestions (src/agents/<slug>.config.ts) in that case, so
   * a dataset that was never configured here is unaffected.
   */
  getQuickQuestions: (datasetId: string) =>
    request<{ quickQuestions: QuickQuestion[] }>(`/${encodeURIComponent(datasetId)}/quick-questions`)
      .then(r => r.quickQuestions)
      .catch(() => []),

  /**
   * The same tiles plus the client's own tabs and the version they were read
   * at (task #127). An unreachable server reads as "nothing configured", like
   * getQuickQuestions, so the welcome screen falls back to the built-in tiles.
   */
  getChatWelcome: (datasetId: string): Promise<ChatWelcomeContent> =>
    request<Partial<ChatWelcomeContent>>(`/${encodeURIComponent(datasetId)}/quick-questions`)
      .then(r => ({ quickQuestions: r.quickQuestions || [], chatCategories: r.chatCategories || [], version: r.version || 0 }))
      .catch(() => ({ quickQuestions: [], chatCategories: [], version: 0 })),

  /**
   * Customer-facing write side of the above (task #69, Intelligence Center
   * settings page). Hits the same /quick-questions path as the getter above,
   * but PUT — the server route only ever touches the tiles, never the rest of
   * the dataset's admin config (see insights.routes.js). `version` is the one
   * read; a newer save on the server makes this throw with status 409.
   */
  setQuickQuestions: (datasetId: string, quickQuestions: QuickQuestion[], version?: number): Promise<ChatWelcomeContent> =>
    request<ChatWelcomeContent>(`/${encodeURIComponent(datasetId)}/quick-questions`, {
      method: 'PUT',
      body: JSON.stringify({ quickQuestions, version }),
    }),

  /** `lang` follows the viewer's Intelligence UI toggle — the server localises a
   *  dataset's display name where it has one, English otherwise. */
  listDatasets: (lang?: string) =>
    request<{ datasets: IntelligenceDatasetMeta[] }>(lang ? `?lang=${encodeURIComponent(lang)}` : '').then(r => r.datasets),

  // Reports are private per anonymous browser session — every call below
  // (except classifyPrompt, which touches no storage, and bootstrap, which
  // is an admin/dataset-level seed action) requires the same userId the
  // embedded chat widget already uses, so "your reports" and "your chats"
  // are scoped to the same session (see IntelligenceShell's UserProvider).

  // Separate endpoints, not one combined "feed", so the UI loads/renders
  // each independently.
  getInsights: (datasetId: string, userId: string) =>
    request<{ insights: InsightSummary[] }>(`/${datasetId}/insights?userId=${encodeURIComponent(userId)}`).then(r => r.insights),

  /** The subset of insights currently marked `tracked` (via setTracked), as strip cards — see insights.routes.js. */
  getTracked: (datasetId: string, userId: string) =>
    request<{ tracked: TrackedMetric[] }>(`/${datasetId}/tracked?userId=${encodeURIComponent(userId)}`).then(r => r.tracked),

  getInsight: (datasetId: string, userId: string, insightId: string) =>
    request<InsightDetail>(`/${datasetId}/${insightId}?userId=${encodeURIComponent(userId)}`),

  /** `jobId` is the client-generated progress key — the server reports real pipeline stages against it (see getProgress). */
  investigate: (datasetId: string, userId: string, prompt: string, jobId?: string) =>
    request<InvestigateResult>(`/${datasetId}/investigate`, {
      method: 'POST',
      body: JSON.stringify({ userId, prompt, jobId }),
    }),

  /** "Update the report" (#124): `change` is what the user typed; same progress polling as investigate. */
  revise: (datasetId: string, userId: string, insightId: string, change: string, jobId?: string) =>
    request<InvestigateResult>(`/${datasetId}/${encodeURIComponent(insightId)}/revise`, {
      method: 'POST',
      body: JSON.stringify({ userId, prompt: change, jobId }),
    }),

  /**
   * Real pipeline stage for a running investigation. Polled while the
   * (long, 30-100s) investigate POST is still open, so the progress bar
   * reflects what the server is actually doing instead of a guessed timer.
   * Rejects with 404 once the job is unknown to this instance — callers
   * treat that as "fall back to an estimate", not as an error.
   */
  getProgress: (datasetId: string, jobId: string) =>
    request<InvestigationProgress>(`/${datasetId}/progress/${encodeURIComponent(jobId)}`),

  /** Runs the dataset's curated bootstrap prompt set (admin panel "Run bootstrap now") — dataset-level, no user scope. */
  bootstrap: (datasetId: string) =>
    request<{ created: number; insightIds: string[] }>(`/${datasetId}/bootstrap`, { method: 'POST' }),

  /** "Gentle helper" — is this typed prompt a quick lookup (suggest Data Chat) or a real investigation? Stateless, no user scope. */
  classifyPrompt: (datasetId: string, prompt: string) =>
    request<{ isSimpleQuery: boolean }>(`/${datasetId}/classify-prompt`, {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),

  /** Toggles whether an insight shows up in "Tracked by you" — the only way anything lands in that strip. */
  setTracked: (datasetId: string, userId: string, insightId: string, tracked: boolean) =>
    request<{ id: string; tracked: boolean }>(`/${datasetId}/${insightId}/track`, {
      method: 'POST',
      body: JSON.stringify({ userId, tracked }),
    }),

  /** "Manage tracking" drag-to-reorder — sends the complete new order, returns the re-sorted list. */
  reorderTracked: (datasetId: string, userId: string, insightIds: string[]) =>
    request<{ tracked: TrackedMetric[] }>(`/${datasetId}/tracked/reorder`, {
      method: 'POST',
      body: JSON.stringify({ userId, insightIds }),
    }).then(r => r.tracked),

  /** Only works for generated insights (isGenerated: true) — seed content has no delete path. */
  deleteInsight: (datasetId: string, userId: string, insightId: string) =>
    request<{ deleted: true }>(`/${datasetId}/${insightId}?userId=${encodeURIComponent(userId)}`, { method: 'DELETE' }),

  /** "Open <cta> plan" — generates (or returns the server's cached) action plan for this insight. */
  getActionPlan: (datasetId: string, userId: string, insightId: string) =>
    request<ActionPlan>(`/${datasetId}/${insightId}/plan`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),
};
