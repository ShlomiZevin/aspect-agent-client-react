/**
 * SSE consumer for the builder runtime endpoint.
 *
 * Posts a user message to `/api/agents/:slug/conversations/:convId/messages`
 * and reads the streamed events, dispatching each parsed event to
 * the supplied handler.
 */

import { renewCustomer } from '../../access/apiFetch';
import { PublicLimitError, publicLimitOf } from '../../access/publicLimits';
import { ConversationGoneError, runtimeMessageStream, type LiveBrainPanelData, type ProfilerPanelData, type ProviderRefusalNote } from './builderApi';
import type { GuardrailVerdict } from '../types';
import type { FieldHandlingResult } from './fieldHandling';

/** One source a web search returned (task #967). */
/**
 * One {{dc:FIELD[:SECTION|*]}} lookup an add-on's prompt resolved (task
 * #947) — kept on the run (`addon.output` / `addon_runs.run_data`) so the
 * run card shows which values were selected and what was injected.
 *   values   — the field's value(s) at that moment
 *   injected — the values whose content went into the prompt
 */
export interface TargetedKbLookup {
  fieldName: string;
  section: string | null;
  values: string[];
  injected: string[];
  text: string;
  multiple?: true;
  /** Field setup (#1022): the steps do not get this field whole, so nothing was injected. */
  withheld?: true;
}

export interface WebSearchSource { url: string; title: string | null }

/**
 * What a Talker / Thinker with the "Web search" switch did this run (task
 * #967) — on `addon.output` / `addon.error` and the persisted run. Absent when
 * the model did not search. `kind` is 'search' (a query) or, on GPT models,
 * 'open_page' / 'find' (query = the page URL / the pattern).
 */
export interface WebSearchRun {
  count: number;
  searches: Array<{
    id: string;
    query: string | null;
    kind: string;
    status: 'searching' | 'done' | 'error';
    sources: WebSearchSource[];
    error?: string;
  }>;
  citations?: WebSearchSource[];
  allowedDomains?: string[];
  maxSearches?: number;
  /** Sites Anthropic cannot reach — dropped from this run's search. */
  blockedDomains?: string[];
}

export type RuntimeEvent =
  /**
   * Live web search (task #967): one event when a search starts (GPT models
   * only name the query once it is done → `query: null` until then) and one
   * when it is done. Shown as "Searching the web: '…'" lines in the chat.
   */
  | { type: 'addon.websearch'; instanceId: string; id: string;
      status: 'searching' | 'done' | 'error'; query: string | null; kind?: string;
      sources?: WebSearchSource[] }
  | { type: 'conversation'; conversationId: number; messageId: number; currentCrewId?: string | null }
  /**
   * Live Brain update — emitted PER PANEL the moment its value is ready
   * (not one batched snapshot), so the client can pop/animate panels one
   * by one. `panel: null` clears/hides that panel; `index` is its stable
   * position for ordering.
   */
  | { type: 'brain.panel'; panelId: string; index: number; panel: LiveBrainPanelData | null }
  /**
   * Profiler update — the SECOND surface. Same per-panel semantics as
   * `brain.panel` but for the Profiler; `panel` carries a `placement`
   * (header indicators vs body section). `panel: null` hides it.
   */
  | { type: 'profiler.panel'; panelId: string; index: number; panel: ProfilerPanelData | null }
  | { type: 'addon.start'; instanceId: string; pluginId: string; lane: string; label?: string;
      model?: unknown;
      modelLabel?: { providerName: string; modelName: string } | null }
  | { type: 'addon.prompt';
      instanceId: string;
      prompt: string;
      historyCount: number;
      /** Resolution record from `historyService.loadHistory`. Tells
       *  the client which mode was requested vs. what actually
       *  applied (e.g. `since_summarizer` fell back to `all` because
       *  the watermark didn't exist yet). Surfaced in the card's
       *  expanded body. Optional on the wire for compat — older
       *  servers omit it. */
      historyMode?: {
        requestedMode: string;
        effectiveMode: string;
        fallbackReason?: string;
        count: number;
      };
    }
  | { type: 'addon.token'; instanceId: string; token: string }
  | { type: 'addon.output';
      instanceId: string;
      label?: string;
      modelLabel?: { providerName: string; modelName: string } | null;
      rawOutput: string;
      parsedOutput?: unknown;
      memoryWrites?: Array<
        | {
            /** Brain section the write goes into. `'memory'` (default),
             *  `'thinking'`, or `'summary'`. Field/Vibe Extractor leave
             *  it undefined which is treated as `'memory'`. */
            kind?: 'memory' | 'thinking';
            domain: string | null;
            field: string;
            value: unknown;
          }
        | {
            /** Domain-replace marker — wipes the `(section, domain)`
             *  bucket before subsequent value writes land. Thinker /
             *  Field Interviewer emit this first so rolling-replace
             *  semantics work on the optimistic client cache just
             *  like they do on the server's `applyWrites`. */
            kind: 'memory' | 'thinking';
            domain: string | null;
            replace: true;
          }
        | {
            /** Summarizer writes — flat slot per summarizer name, no
             *  domain layer. The slot carries the synthesis text, the
             *  highest message id consumed (`watermark`), and the
             *  completion timestamp. */
            kind: 'summary';
            name: string;
            entry: { text: string; watermark: number; ranAt: number };
          }
      >;
      tokens: { input: number; output: number; total: number };
      durationMs: number;
      /** Time-to-first-token (Talker only). Perceived latency. */
      firstTokenMs?: number;
      /** Web search switch (#967) — present when the model searched. */
      webSearch?: WebSearchRun;
      /** Guardrail (#963): the verdict and what was applied. */
      guardrail?: GuardrailVerdict;
      /** The model provider refused this Talker's call; the fixed reply went out. */
      refusal?: ProviderRefusalNote;
      parseError?: string;
      /** Field writes the enum guard dropped (#805; per member on a
       *  multi-value field, #947). */
      rejectedWrites?: Array<{ field: string; value: unknown; allowed: string[] }>;
      /** Every {{dc:…}} lookup this run's prompt resolved (#947). */
      targetedKb?: TargetedKbLookup[];
      transition?: { to: string; reason?: string };
      broke?: boolean;
      /** Which lane this addon ran in. Surfaced on addon.output so a
       *  reloaded conversation can colour offline runs without
       *  replaying the earlier addon.start event. */
      lane?: string;
      /** Mirrors what addon.prompt carried — present here too so a
       *  reloaded conversation can show the history info without
       *  replaying the per-event stream. */
      historyMode?: {
        requestedMode: string;
        effectiveMode: string;
        fallbackReason?: string;
        count: number;
      };
      historyCount?: number;
    }
  | { type: 'addon.skipped';
      instanceId: string;
      label?: string;
      modelLabel?: { providerName: string; modelName: string } | null;
      lane?: string;
      filter:
        | { kind: 'cap'; cap: number; seen: number }
        /** Agent-cortex addon switched off for this crew (#857). */
        | { kind: 'crew'; crewId: string; crewName?: string }
        | {
            kind?: 'conditions';
            mode: 'include' | 'exclude';
            evaluations: Array<{ type: string; ok: boolean; why: string }>;
          };
      /** Single-line summary suitable for a card tooltip or chip. */
      reason: string;
      durationMs?: number;
    }
  | {
      type: 'addon.error'; instanceId: string | null; error: { code: string; message: string };
      /** Set when the model answered but the run still failed — cut off at
       *  the output limit, empty, or not JSON (#920). */
      label?: string;
      modelLabel?: { providerName: string; modelName: string } | null;
      rawOutput?: string;
      durationMs?: number;
      webSearch?: WebSearchRun;
    }
  | { type: 'assistant.message'; messageId: number; text: string }
  /**
   * Enum aggregate resolution surfaced for the live chat trail.
   * Emitted once per `{{enum:NAME[:SECTION]}}` token resolved this turn
   * (whether or not any value had content for the requested slot).
   *
   *   - `section === null` → `{{enum:NAME}}`        (all values' umbrellas)
   *   - `section === '<n>'` → `{{enum:NAME:<n>}}`   (single section across all values)
   *
   * `count` is the number of value blocks that actually emitted body
   * (values with empty content for the requested slot are omitted).
   */
  | { type: 'enum.resolved';
      instanceId: string;
      enumName: string;
      section: string | null;
      count: number;
      text: string;
    }
  /**
   * Live-value (DC) resolution. Emitted once per `{{dc:FIELD[:SECTION|*]}}`
   * token the assembler resolved this turn, including the no-match case
   * (where `matched` is `null` and `text` is empty).
   *
   *   - `section === null` → `{{dc:FIELD}}`       (umbrella of matched value)
   *   - section name        → `{{dc:FIELD:NAME}}` (matched value's section body)
   *   - `'*'`              → `{{dc:FIELD:*}}`    (all sections under matched value)
   */
  | { type: 'dc.resolved';
      instanceId: string;
      fieldName: string;
      section: string | null;
      /** A multi-value field (#947): the values whose blocks rendered. */
      matched: string | string[] | null;
      text: string;
      /** Multi-value field only: the whole selection at that moment. */
      values?: string[];
      multiple?: true;
    }
  /** Task #816: the turn was stopped by the user — no reply persisted. */
  | { type: 'turn.stopped' }
  /** Task #986: data protection stopped the message on the server — it was
   *  NOT saved and no add-on ran. `message` is the agent's fixed text in the
   *  request's language; `blockId` is null when the record failed. */
  | { type: 'protection.blocked'; conversationId: number; blockId: number | null; detectors: string[]; message: string }
  /** Field setup (#1022): what was done with the customer's message, when the turn was over. */
  | { type: 'message.handled'; results: FieldHandlingResult[] }
  | { type: 'done'; totalMs: number };

export interface SendArgs {
  agentSlug: string;
  conversationId: number;
  ownerUserId: string;
  userMessage: string;
  version?: 'viewing' | 'active' | 'published';
  /** Optional crew override (e.g. picked by the user in the chat header
   *  dropdown). When set, the server routes this turn to that crew and
   *  persists it as the new conversation pointer. */
  overrideCrewId?: string | null;
  /** Working-copy agent body. Sent so the runtime can execute against
   *  unsaved edits — the in-builder chat reflects dirty state. */
  overrideAgentBody?: unknown;
  /** Working-copy crew body (matched with overrideAgentBody). Backwards
   *  compat — covers only the CURRENT crew. Cascading transitions need
   *  every crew's body, hence `overrideCrewBodies` below. */
  overrideCrewBody?: unknown;
  /** Working-copy crew bodies keyed by crewId. The runtime consults
   *  this map when a Transition Router cascades into a target crew —
   *  without it the cascade falls back to the saved DB body and ignores
   *  unsaved edits to the target. Include EVERY crew you might land on
   *  during the turn (cheapest is "all of them"). */
  overrideCrewBodies?: Record<string, unknown>;
  /** The chat's language ('he' | 'en') — picks the data protection message (#986). */
  lang?: string;
  /** 'go' = the login-gated customer chat (#1011): the server trims every
   *  event to what that chat renders (builder/runtime/streamSurface.js) —
   *  no addon.prompt, and addon.output without prompt/rawOutput/parsedOutput. */
  surface?: 'go';
  onEvent: (event: RuntimeEvent) => void;
  signal?: AbortSignal;
}

/**
 * Send a message and stream events back. Resolves when the
 * server closes the stream (after `done`) or when the signal aborts.
 */
export async function sendRuntimeMessage(args: SendArgs, renewed = false): Promise<void> {
  const res = await runtimeMessageStream(args);
  if (!res.ok || !res.body) {
    const body = res.status === 404 ? await res.json().catch(() => null) as { code?: string } | null : null;
    if (body?.code === 'conversation_not_found') throw new ConversationGoneError();
    const limit = publicLimitOf(res); // the public chat limits (#1039)
    if (limit) throw new PublicLimitError(limit, `runtime stream failed: ${res.status}`);
    throw new Error(`runtime stream failed: ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    if (args.signal?.aborted) break;
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE frames are delimited by a blank line. Each frame may
    // span multiple lines; lines starting with `data:` carry the
    // payload. We accept JSON-only payloads (what the server sends).
    let sep: number;
    while ((sep = buffer.indexOf('\n\n')) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const lines = frame.split('\n');
      const dataLines = lines
        .filter(l => l.startsWith('data:'))
        .map(l => l.slice(5).trimStart());
      if (dataLines.length === 0) continue; // comments like `:ok`
      try {
        const parsed = JSON.parse(dataLines.join('\n')) as RuntimeEvent;
        // The server took this page for one from before customers had tokens
        // (it has been open since then). It is not: get the token, send again.
        if (!renewed && parsed.type === 'addon.error' && parsed.error.code === 'refresh_page' && await renewCustomer()) {
          void reader.cancel().catch(() => {});
          return sendRuntimeMessage(args, true);
        }
        args.onEvent(parsed);
      } catch (err) {
        console.warn('[builder] failed to parse SSE frame:', err, dataLines);
      }
    }
  }
}
