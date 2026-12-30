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

/** A teammate's identity (#1118): 'builder' = test chats + simulations they ran; 'agent' = their chats as a customer. */
export type ManageIdentitySide = 'builder' | 'agent';

/** GET /api/manage/…/team-identity — one identity, all its conversations, newest first. */
export interface ManageIdentityPage {
  /** email null = the conversations not attributed to anybody. */
  identity: { side: ManageIdentitySide; email: string | null; name: string | null };
  total: number;
  page: number;
  pageSize: number;
  checkedAt: string;
  conversations: ManageConversationListRow[];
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
  /**
   * On a WhatsApp conversation only (#1100): where the message got to —
   * null when nothing of it went out to WhatsApp (the customer's messages).
   */
  whatsapp?: WhatsAppDelivery | null;
}

/** whatsappWebhook/delivery.js — joined by wamid to Meta's statuses. */
export interface WhatsAppDelivery {
  state: 'sent' | 'delivered' | 'read' | 'failed';
  /** When it reached that state (Meta's time). */
  at: string | null;
  /** Failed: Meta's reason (English, as Meta wrote it) or why it never went out. */
  reason: string | null;
  /** Failed before reaching Meta (no WhatsApp message id). */
  notSent?: boolean;
  /** Sent in several parts (WhatsApp's length limit): as far as the least advanced one. */
  parts: number;
  /** It went as a template (a trigger outside the 24 hours, or one sent from here). */
  template: { name: string; language: string } | null;
}

/** GET /api/manage/agents/:slug/conversations/:id/whatsapp-templates (#1101) — whatsappWebhook/sendTemplate.js */
export interface WhatsAppSendOptions {
  conversationId: number;
  phone: string;
  phoneNumberId: string;
  displayPhone: string | null;
  numberName: string | null;
  /** A template can't go to this conversation now: the phone answers elsewhere, or the person has a newer conversation. */
  blocked: { code: 'phone_elsewhere' | 'newer_conversation'; message: string; agent?: { id: string; slug: string | null; name: string } | null; conversationId?: number } | null;
  /** The account's APPROVED templates that can be filled here. */
  templates: WhatsAppSendTemplate[];
  /** Approved, but with a media header or a special button — not sendable from here. */
  notFillable: { name: string; language: string }[];
  metaError: string | null;
  metaErrorCode: string | null;
}

export interface WhatsAppSendTemplate {
  name: string;
  language: string;
  category: string | null;
  header: string | null;
  text: string | null;
  variables: WhatsAppTemplateVariable[];
  parameterFormat: 'NAMED' | 'POSITIONAL';
}

/** One blank of a template: `key` is what the values are sent under. */
export interface WhatsAppTemplateVariable {
  key: string;
  where: 'header' | 'body' | 'button';
  name: string;
  buttonIndex?: number;
  example: string | null;
}

/** POST …/whatsapp-templates { name, language, values } */
export interface WhatsAppSendResult {
  messageId: number;
  wamid: string;
  text: string;
  template: { name: string; language: string };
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
