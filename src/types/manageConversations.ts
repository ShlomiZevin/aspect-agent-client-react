/**
 * The management center's conversations page (task #1066) — mirrors
 * aspect-agent-server/builder/services/manageConversations.js and
 * conversationReader.js (Admin's engine).
 */

import type { ConversationRunSummary, PersistedAddonRun, ProfileField, ProfilePanel } from '../builder/state/builderApi';
import type { CustomerProblem } from './manage';

/** Where the conversation happened (builder/services/conversationChannel.js). */
export type ConversationChannel = 'whatsapp' | 'web' | 'voice' | 'builder' | 'simulation';

/** A problems-page tile that opened the list (#1001). */
export type ConversationTileFilter = 'act' | 'ok' | 'problems' | 'slow' | 'test';

export interface ManageConversationListRow {
  id: number;
  name: string | null;
  channel: ConversationChannel | null;
  audience: 'real' | 'test';
  agentSlug: string;
  agentName: string;
  createdAt: string | null;
  lastActivityAt: string | null;
  /** Customer + agent messages with text. */
  messageCount: number;
  ownerName: string | null;
  ownerUserId: string | null;
  ownerPhone: string | null;
  simulatedBy: string | null;
  /** A customer conversation's status in the period: 'act' | 'info' | 'ok'; null otherwise. */
  status: 'act' | 'info' | 'ok' | null;
  /** Its problems, the leading one first (only the leading one is in `problems`). */
  problemIds: string[];
}

/** GET /api/manage/…/conversation-list */
export interface ManageConversationListResponse {
  scope: 'agent' | 'all';
  agentSlug: string | null;
  range: 'today' | 'week' | 'custom';
  from: string;
  to: string;
  fromDay: string | null;
  toDay: string | null;
  maxRangeDays: number;
  checkedAt: string;
  /** Rows matching every filter (all pages). */
  total: number;
  page: number;
  pageSize: number;
  /** Per channel, over every filter but the channel. */
  channelCounts: Record<'all' | ConversationChannel, number>;
  filter: ConversationTileFilter | null;
  conversations: ManageConversationListRow[];
  /** The leading problem of each row that has one. */
  problems: CustomerProblem[];
}

/** One message with text; a reply carries how long the person waited for it. */
export interface ReaderMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  turn: number;
  /** The person's message received → this reply saved (builder/runtime/replyTiming.js); null on older replies. */
  replyMs: number | null;
  firstTextMs: number | null;
}

/** GET /api/manage/agents/:slug/conversations/:id/reader */
export interface ManageConversationReader {
  conversation: {
    id: number;
    name: string | null;
    source: 'live' | 'builder' | 'simulation' | null;
    channel: ConversationChannel | null;
    audience: 'real' | 'test';
    agentSlug: string;
    agentName: string;
    createdAt: string;
    updatedAt: string;
    lastActivityAt: string | null;
    messageCount: number;
    ownerUserId: string | null;
    ownerName: string | null;
    ownerPhone: string | null;
    simulatedBy: string | null;
    /** The crew it is in now. */
    crewName: string | null;
  };
  profile: { fields: ProfileField[]; panels: ProfilePanel[] };
  runs: ConversationRunSummary[];
  messages: ReaderMessage[];
  /** A customer conversation's problems, each under the message it happened on. */
  problems: Array<CustomerProblem & { anchorMessageId: number | null }>;
}

export type ManageRun = PersistedAddonRun;
