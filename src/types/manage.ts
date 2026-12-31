/**
 * The management center for non-technical users (task #985).
 * Mirrors aspect-agent-server/builder/routes/manageRoute.js +
 * builder/services/customerProblems.js — the server writes every sentence.
 */

import type { LiveRun, LiveSource } from '../builder/types';
import type { UsageReport } from '../builder/state/builderApi';

/** 'custom' = a from–to period of Israel days (#1001). */
export type ProblemRange = 'today' | 'week' | 'month' | 'custom';

/** What the page asks for: today, this week, or a from–to period ("YYYY-MM-DD", inclusive). */
export type ProblemPeriod =
  /** 'month' = this calendar month: the error center only (#1118). */
  | { range: 'today' | 'week' | 'month' }
  | { range: 'custom'; from: string; to: string };

/** The row's picture — chosen by the server from the kind of problem. */
export type ProblemIcon = 'message' | 'clock' | 'busy' | 'alert' | 'bell' | 'sparkle';

export interface ProblemAction {
  /** Which chip — picks its little icon. */
  id: 'customer' | 'shlomi' | 'auto' | 'answered' | 'unnoticed';
  /** e.g. "כדאי לפנות ללקוח", "תוקן אוטומטית" */
  text: string;
  /** 'act' = someone should act (pink) · 'ok' = nothing to do (green) */
  tone: 'act' | 'ok';
}

/** A problem's explanation (#1065) — the kind's name and one plain line on what it means. */
export interface ProblemExplanation {
  name: string;
  about: string;
}

/** The handling status of a problem / an error case (#1065) — errorCenter.handlingOf. */
export type HandlingStatus = 'new' | 'back' | 'looking' | 'handled' | 'ignored';
export interface ProblemHandling {
  status: HandlingStatus;
  /** Hebrew, from the error registry: "לא טופל", "בטיפול", "טופל", "חזר אחרי טיפול", "לא מטפלים". */
  name: string;
  /** The decision's note, who and when (Admin → Errors); null when nobody decided yet. */
  note: string | null;
  by: string | null;
  at: string | null;
}

export interface CustomerProblem {
  id: string;
  type: 'error' | 'no_reply' | 'slow_reply';
  at: string;
  agentSlug: string;
  agentName: string;
  conversationId: number | null;
  customerName: string | null;
  lastCustomerMessage: string | null;
  answered: boolean;
  /** 'real' = a customer marked "Real customer" (#968); 'test' = a teammate trying the chat. Null without a conversation. */
  audience: 'real' | 'test' | null;
  /** Slow reply: how long the reply took (ms); null otherwise. */
  replyMs: number | null;
  /** What happened, one plain sentence. */
  title: string;
  /** Which part failed and why, one plain line (#1001) — a slow reply: when the answer started and ended; a "no reply": that nothing failed (#1065). */
  detail: string | null;
  /** What this kind of problem is (#1065): an error's kind from the error registry (the error center's words), else the page's own. */
  explanation: ProblemExplanation;
  /** How far handling it got, as decided in Admin → Errors (#1065); null for "no reply" / "slow reply" — nobody tracks those. */
  handling: ProblemHandling | null;
  /** The message it happened on (the turn's reply, or the unanswered customer message); null when unknown. */
  messageId?: number | null;
  action: ProblemAction;
  /** How it ended, one line under the customer's message. */
  outcome: string;
  icon: ProblemIcon;
  /** In the last 24 hours. */
  isNew: boolean;
}

export interface ManageAgentSummary {
  slug: string;
  name: string;
  archived: boolean;
  /** In a test domain (#1064) — left out of the agents list. */
  test: boolean;
  /** Customer conversations with customer activity in the range. */
  conversations: number;
  problems: number;
  /** Rows whose chip says someone should act. */
  needsAction: number;
}

/**
 * One conversation of the period (#1001) — every customer conversation, plus
 * any conversation-less problem as its own row (conversationId null).
 */
export interface ManageConversationRow {
  /** "c<conversation id>" or "p<problem id>". */
  id: string;
  conversationId: number | null;
  agentSlug: string;
  agentName: string;
  customerName: string | null;
  audience: 'real' | 'test' | null;
  /** The latest of: its last customer message in the period, its newest problem. */
  at: string | null;
  lastCustomerMessage: string | null;
  /** 'act' = a problem someone should act on · 'info' = a problem, nothing to do · 'ok' = no problem. */
  status: 'act' | 'info' | 'ok';
  /** Its problems (ids into `problems`), the one that speaks for it first. */
  problemIds: string[];
}

/** The tiles, in conversations — each number = the rows that tile opens on the conversations page. */
export interface ConversationCounts {
  all: number;
  act: number;
  ok: number;
  problems: number;
  slow: number;
  test: number;
}

/** GET /api/manage/me — who is signed in and what they may open. */
export interface ManageMe {
  email: string;
  name: string;
  picture: string | null;
  /** An every-agent grant (the Lybi team): "כל הסוכנים" + every agent. */
  all: boolean;
  /** Every agent (all) or the person's own, by display name. */
  agents: Array<{ slug: string; name: string; archived: boolean; test?: boolean }>;
}

/** POST /api/manage/auth/google */
export interface ManageSignIn {
  token: string;
  expiresAt: string;
  me: ManageMe;
}

/** GET /api/manage/agents/:slug/conversations/:id — the "צפייה" window. */
export interface ManageConversation {
  id: number;
  agentSlug: string;
  agentName: string;
  customerName: string | null;
  audience: 'real' | 'test';
  channel: string | null;
  status: string | null;
  startedAt: string | null;
  lastActivityAt: string | null;
  lastCustomerAt: string | null;
  /** Customer + agent messages with text. */
  messageCount: number;
  customerMessages: number;
  /** The crew the conversation is in now, by name. */
  phase: string | null;
  /** The whole conversation, oldest first (#1001 follow-up; the newest 1,000 when longer). */
  messages: Array<{ id: number; role: 'customer' | 'agent'; text: string; at: string | null }>;
  shownMessages: number;
  /** More messages than shown. */
  truncated: boolean;
  /** Its customer-chat problems, oldest first — each shown under `anchorMessageId` (null = before the first message). */
  problems: Array<CustomerProblem & { anchorMessageId: number | null }>;
}

/** The `code` of a refused /api/manage call. */
export type ManageErrorCode =
  | 'signed_out' | 'no_access' | 'no_agent_access' | 'no_agent' | 'not_all'
  | 'no_conversation' | 'google_failed' | 'no_user' | 'no_identity' | 'user_shared' | 'bad_range'
  | 'bad_user' | 'user_exists' | 'already_suspended'
  | 'changed' | 'read_only' | 'bad_change' | 'no_version'
  // The team page — each comes with a Hebrew `error` the page shows as is.
  | 'bad_email' | 'domain_not_email' | 'nothing_chosen' | 'own_switch' | 'not_in_team'
  | 'last_builder' | 'last_manager' | 'person_exists' | 'builder_lock_off'
  // Data retention.
  | 'bad_retention' | 'running' | 'nothing_set' | 'not_ready' | 'old_setting'
  // The error center (#1046).
  | 'unknown_kind' | 'bad_severity' | 'bad_recipients' | 'empty_setting' | 'no_cases'
  // Live data (#1058) — liveData/service.js LiveDataError codes.
  | 'live_data_missing' | 'agent_not_found' | 'source_not_found' | 'run_not_found'
  // WhatsApp numbers (#1037) — whatsappWebhook/numbers.js NumbersError codes.
  | 'whatsapp_numbers_missing' | 'whatsapp_not_configured' | 'meta_unreachable' | 'number_not_found'
  | 'agent_archived' | 'agent_required' | 'agent_ambiguous' | 'confirm_needed'
  // WhatsApp team phones (#1077) — whatsappWebhook/team.js TeamError codes.
  | 'bad_phone' | 'phones_required' | 'too_many'
  // WhatsApp templates outside the 24 hours (#1094) — whatsappWebhook/templates.js TemplatesError codes.
  | 'templates_required' | 'template_not_found' | 'template_ambiguous' | 'template_needs_params'
  // A customer's phone matched to an agent on a number (#1092) — whatsappWebhook/phones.js.
  | 'whatsapp_phones_missing'
  // A template sent from a conversation (#1101) — whatsappWebhook/sendTemplate.js SendError codes.
  | 'not_found' | 'not_whatsapp' | 'phone_elsewhere' | 'newer_conversation' | 'template_required' | 'template_not_approved'
  | 'template_not_fillable' | 'template_value_missing' | 'template_value_bad' | 'meta_refused' | 'meta_failed' | 'sent_not_recorded';

// ─── The error center (#1046) — builder/services/errorCenterOverview.js ──

export type ErrorSeverity = 'critical' | 'high' | 'medium' | 'low';
/** "Email from this severity up"; 'off' = never. */
export type AlertMinSeverity = ErrorSeverity | 'off';

export interface ErrorAlertSetting {
  recipients: string[];
  minSeverity: AlertMinSeverity;
  /** False = the default (nobody changed it). */
  custom: boolean;
  by: string | null;
  at: string | null;
}

export interface ErrorCenterKind {
  id: string;
  /** English name + line (Admin's words). */
  label: string;
  title: string;
  /** Hebrew name + line — this page's words. */
  name: string;
  about: string;
  /** In a customer conversation or the server itself. */
  severity: ErrorSeverity;
  /** In the Builder's test chat and simulations. */
  severityInTests: ErrorSeverity;
  where: {
    admin: boolean;
    customerProblems: {
      noAnswer: { says: string; ask: 'customer' | 'shlomi' };
      answered: { says: string; fixedByItself: boolean };
    };
    /** What a customer sees when a turn fails with this kind (English, as the chat sends it). */
    customerSees: string;
    simulations: boolean;
    /** Model calls retried this many times first (0 = never). */
    retried: number;
  };
  alert: ErrorAlertSetting;
  /** The last `days` days, the whole environment; null when the count could not be read. */
  counts: { total: number; customer: number; builder: number; simulation: number; other: number; lastSeen: string | null } | null;
}

/** Where an error case happened (#1065): the conversation's source, or null = no conversation (the server). */
export type ErrorCaseSource = 'customer' | 'builder' | 'simulation' | null;

/** One case behind a kind's count (#1065) — GET /api/manage/error-center/kinds/:kind/cases. */
export interface ErrorCase {
  id: string;
  at: string;
  agentSlug: string | null;
  agentName: string | null;
  source: ErrorCaseSource;
  /** In a customer conversation only. */
  audience: 'real' | 'test' | null;
  conversationId: number | null;
  /** Which part failed and why — the same line as the problems page. */
  detail: string;
  /** null = nobody tracks it ("no reply"). */
  handling: ProblemHandling | null;
}

/** The cases behind a row: a kind (or no_reply), an add-on, a trigger at one stage (#1118). */
export interface ErrorCasesResponse {
  kind: { id: string; name: string; about: string; label: string };
  /** Every case in the period — `cases` holds the newest (at most 100). */
  total: number;
  cases: ErrorCase[];
}

/** One agent on the agents page (#1118). A null part could not be read. */
export interface ManageAgentRow {
  id: string;
  slug: string;
  name: string;
  /** What customers get; null = not published. at null = published before dates were kept. */
  published: { version: number; at: string | null } | null;
  /** The active version is newer than the published one. */
  unpublishedChanges: boolean;
  /** One per number: its default agent, and / or the people routed to this agent on it. */
  whatsapp: { phoneNumberId: string; phone: string | null; name: string | null; isDefault: boolean; routedPhones: string[] }[] | null;
  demoUsers: number | null;
  /** Connected in practice, besides WhatsApp. */
  channels: ('web' | 'voice')[] | null;
  lastConversation: { at: string; channel: 'web' | 'whatsapp' | 'voice' } | null;
}

/** GET /api/manage/agents-overview */
export interface ManageAgentsResponse {
  checkedAt: string;
  agents: ManageAgentRow[];
}

/** One agent's add-on that failed in the period (#1118). */
export interface ErrorCenterAddon {
  instanceId: string;
  name: string;
  agentSlug: string | null;
  agentName: string | null;
  /** Why it failed, most frequent first. */
  reasons: { text: string; count: number }[];
  total: number;
  lastSeen: string;
}

/** One agent's trigger that failed in the period, at one stage (#1118). */
export interface ErrorCenterTrigger {
  triggerId: string | null;
  /** null = it has no name, or the error does not say which trigger. */
  name: string | null;
  agentSlug: string | null;
  agentName: string | null;
  stage: { id: 'find' | 'fire' | 'send'; name: string };
  total: number;
  lastSeen: string;
}

export interface ErrorCenterResponse {
  range: ProblemRange;
  checkedAt: string;
  /** A customer left without an answer, with no error recorded (#1118). total null = could not be read. */
  noReply: { id: 'no_reply'; name: string; about: string; total: number | null; lastSeen: string | null };
  /** null = could not be read. */
  addons: ErrorCenterAddon[] | null;
  triggers: ErrorCenterTrigger[] | null;
  severities: { id: ErrorSeverity; label: string; name: string }[];
  minSeverities: AlertMinSeverity[];
  defaultSetting: { recipients: string[]; minSeverity: AlertMinSeverity };
  countsAvailable: boolean;
  kinds: ErrorCenterKind[];
}

// ─── Data retention — builder/services/dataRetention.js ──────────

export type RetentionKind = 'conversations' | 'fields' | 'context' | 'runs';
/** Days, or null = keep (never deleted). */
export type RetentionPeriod = number | null;

/** One automatic deletion of one agent (a customer_deletions row, what = 'retention'). */
export interface RetentionSweep {
  id: number;
  agentId: string | null;
  agentSlug: string | null;
  at: string;
  finishedAt: string | null;
  durationMs: number | null;
  state: 'running' | 'done' | 'failed' | 'interrupted';
  trigger: 'auto' | 'manual';
  actor: string;
  periods: Record<RetentionKind, RetentionPeriod>;
  /** Conversations deleted whole · conversations whose fields / context went · run records. */
  totals: Record<RetentionKind, number>;
  kinds: Partial<Record<RetentionKind, Record<string, number>>>;
  error: string | null;
  /** Conversations that could not be deleted and stayed whole. */
  notDeleted: number[];
}

/** One agent's periods, who set them and when. */
export interface RetentionSettings {
  periods: Record<RetentionKind, RetentionPeriod>;
  changedAt: string | null;
  changedBy: string | null;
}

/** What is true of the whole environment. */
export interface RetentionShared {
  kinds: RetentionKind[];
  choices: number[];
  /** Migrations 079 and 092 ran — without them nothing can be set and no sweep runs. */
  ready: boolean;
  /** The environment-wide setting of before still holds periods: nothing is deleted until it is removed. */
  oldSetting: boolean;
  /** This server sweeps by itself (Cloud Run). */
  auto: boolean;
  everyHours: number;
  running: boolean;
}

/** One agent. */
export interface RetentionStatus extends RetentionShared, RetentionSettings {
  agent: { id: string; slug: string | null; name: string; deleted: boolean };
  lastSweep: RetentionSweep | null;
  sweeps: RetentionSweep[];
  history: Array<RetentionSettings & { id: number; via: 'manage' | 'mcp' }>;
  /** Conversations at its address that don't say which agent they belong to: never deleted. */
  unknown: number;
  /** The longest quiet time one of its published triggers waits for, in days. */
  triggerWaitDays: number | null;
  canEdit: boolean;
}

/** Every agent. */
export interface RetentionOverview extends RetentionShared {
  agents: Array<RetentionSettings & {
    id: string; slug: string | null; name: string; archived: boolean; test: boolean; deleted: boolean;
    lastSweep: RetentionSweep | null;
  }>;
}

/** What the next deletion would take of one kind. */
export interface RetentionCount {
  conversations: number;
  /** Of them, of real customers. */
  real: number;
  /** The last activity of the oldest and of the newest one. */
  from: string | null;
  to: string | null;
  tables: Record<string, number>;
}
export type RetentionCounts = Partial<Record<RetentionKind, RetentionCount>>;
export type RetentionChange = Partial<Record<RetentionKind, RetentionPeriod | 'keep'>>;
/** An agent by its address; a deleted one only by its id. */
export type RetentionAgentRef = { slug: string } | { id: string };

// ─── The team ("צוות") — builder/services/manageTeam.js ──────────

/** One person who works on the platform: one row per address. */
export interface TeamPerson {
  email: string;
  /** Their Google name when they signed in; null = show the address. */
  name: string | null;
  lastSignedInAt: string | null;
  /** False = their sign-ins are not written down (management only, or no lock here): never "not signed in yet". */
  signInKnown: boolean;
  /** The Builder switch: a named-address rule. */
  builder: boolean;
  /** In through a whole-domain rule (e.g. "lybi.ai") without a named rule; null otherwise. */
  builderVia: string | null;
  /** The management-center switch: every agent. */
  manageAll: boolean;
  /** Per-agent grants (a customer's manager) — shown, never changed here. */
  agents: Array<{ slug: string; name: string }>;
}

/** GET /api/manage/team, and the answer of every write. */
export interface TeamResponse {
  /** False = the Builder needs no sign-in on this environment (no Builder switch). */
  builderLock: boolean;
  /** Whole-domain rules — read only. */
  domains: Array<{ value: string; note: string | null }>;
  people: TeamPerson[];
  counts: { builder: number; manageAll: number };
  checkedAt: string;
}

/**
 * Which people a user is (#1067) — read from what is known, never marked:
 * real = came to the agent by themselves · demo = added by us (Admin / Add
 * user), e.g. for a bank · internal = us and simulations.
 */
export type ManageUserKind = 'real' | 'demo' | 'internal';

/**
 * One person of an agent (tasks #999, #982, #1067) — mirrors
 * builder/services/manageUsers.js. On "all" a person on two agents is two rows.
 */
export interface ManageUser {
  id: number;
  name: string | null;
  phone: string | null;
  email: string | null;
  externalId: string | null;
  kind: ManageUserKind;
  /** Added by Add user: signs in at the agent's /<slug>/go with this name and phone — their personal link. */
  signsInAtGo: boolean;
  /** Suspended right now — by hand, or by the auto-suspend time passing (#1002). */
  suspended: boolean;
  suspendedAt: string | null;
  /** An auto-suspend still ahead (#1002); null when off or already passed. */
  autoSuspendAt: string | null;
  /** Suspended by the auto-suspend time, not by hand. */
  autoSuspended: boolean;
  agentSlug: string;
  agentName: string;
  /** Customer-chat (and simulated) conversations on this agent. */
  conversations: number;
  createdAt: string | null;
  lastActiveAt: string | null;
  /** Also belongs to another agent — the actions refuse (they act on the person). */
  shared: boolean;
}

/** One line of "אנחנו וסימולציות" (#1118): a teammate has up to two — builder/services/teamIdentities.js. */
export interface ManageTeamIdentity {
  side: 'builder' | 'agent';
  /** null = the conversations not attributed to anybody. */
  email: string | null;
  name: string | null;
  conversations: number;
  lastActiveAt: string | null;
}

/** GET /api/manage/agents/:slug/users · GET /api/manage/users */
export interface ManageUsersResponse {
  scope: 'agent' | 'all';
  agentSlug: string | null;
  filter?: string | null;
  /** The real and demo users. */
  users: ManageUser[];
  /** Our team. */
  identities: ManageTeamIdentity[];
  /** Each kind's full number (a kind lists its `limit` most recently active). */
  counts: Record<ManageUserKind, number>;
  truncated: boolean;
  limit: number;
  checkedAt: string;
}

/** One of a user's customer conversations (the user window's list). */
export interface ManageUserConversation {
  id: number;
  startedAt: string | null;
  lastActivityAt: string | null;
  audience: 'real' | 'test';
  /** A simulation (a simulated person's conversation), not the customer chat. */
  simulation: boolean;
  phase: string | null;
  messageCount: number;
}

/** GET /api/manage/agents/:slug/users/:id */
export interface ManageUserDetail {
  user: ManageUser;
  conversations: ManageUserConversation[];
  shownConversations: number;
}

export interface CustomerProblemsResponse {
  scope: 'agent' | 'all';
  agent: ManageAgentSummary | null;
  /** The agent filter on the "all" view, when set. */
  filter?: string | null;
  range: ProblemRange;
  from: string;
  /** The period's end (exclusive). */
  to: string;
  /** A custom period's days ("YYYY-MM-DD"); null otherwise. */
  fromDay: string | null;
  toDay: string | null;
  maxRangeDays: number;
  checkedAt: string;
  newCount: number;
  noReplyMinutes: number;
  slowReplySeconds: number;
  problems: CustomerProblem[];
  /** The tiles (#1001) — the same numbers the conversations page gives. */
  conversationCounts: ConversationCounts;
  agents: ManageAgentSummary[];
}

/** A filter of the conversations page — one per tile of the problems page (#1001). */
export type ConversationFilter = 'all' | 'act' | 'ok' | 'problems' | 'slow' | 'test';

/** GET /api/manage/agents/:slug/conversations · GET /api/manage/conversations (#1001). */
export interface ManageConversationsResponse {
  scope: 'agent' | 'all';
  agentSlug: string | null;
  filter?: string | null;
  range: ProblemRange;
  from: string;
  to: string;
  fromDay: string | null;
  toDay: string | null;
  maxRangeDays: number;
  checkedAt: string;
  /** Every conversation of the period, newest first. */
  conversations: ManageConversationRow[];
  /** Over ALL conversations of the period (also those past the cut). */
  conversationCounts: ConversationCounts;
  /** More conversations than shown — the ones with a problem are always shown. */
  truncated: boolean;
  /** The problems the rows point at. */
  problems: CustomerProblem[];
}

// ─── Field setup (#1022) ─────────────────────────────────────────

export interface FieldSetupChoices {
  steps: 'value' | 'part' | 'code' | 'nothing';
  save: 'value' | 'steps' | 'none';
  message: 'keep' | 'hide' | 'remove';
}

export interface FieldSetupField {
  field: string;
  /** The crew that declares it; null = the agent. */
  crewId: string | null;
  crewName: string | null;
  type: string;
  source: string;
  /** What really applies, defaults filled in. */
  handling: FieldSetupChoices;
  set: boolean;
  /** False = a pinned field: nothing to set up. */
  canHandle: boolean;
  canHide: boolean;
  /** When a change reaches customers. */
  live: 'after_publish' | 'at_once';
}

export interface FieldSetupResponse {
  agent: { slug: string; name: string };
  version: number;
  /** What was read: a change on anything else is refused. */
  token: string;
  fields: FieldSetupField[];
  canEdit: boolean;
}

export interface FieldSetupChange { field: string; crewId: string | null; handling: FieldSetupChoices | null }

/**
 * "מידע חי" (#1058) — GET /api/manage/agents/:slug/live-data (one agent:
 * sources with their text + its runs) and GET /api/manage/live-data (every
 * agent: sources without their text + the runs). Shapes: liveData/service.js
 * sourceOut / runOut, the same as the Builder's (builder/types).
 */
export interface ManageLiveDataResponse {
  scope: 'agent' | 'all';
  /** The agent ("agent" scope only). */
  agent?: { id: string; slug: string; name: string };
  sources: LiveSource[];
  runs: LiveRun[];
}

/** POST …/live-data/:key/run — a running source answers with its current run. */
export interface ManageLiveRunStart { runId: string; alreadyRunning: boolean }

// ─── WhatsApp (#1037) — whatsappWebhook/numbers.js, every-agent only ──

export interface WhatsAppAgentRef { id: string; slug: string | null; name: string }

/** One of the environment's numbers, as Meta has it, + who answers it. */
export interface WhatsAppNumber {
  phoneNumberId: string;
  displayPhone: string | null;
  /** Meta's verified name. */
  name: string | null;
  /** GREEN | YELLOW | RED | UNKNOWN (Meta). */
  quality: string | null;
  limit: string | null;
  /** CONNECTED | … (Meta). */
  status: string | null;
  nameStatus: string | null;
  agent: (WhatsAppAgentRef & { archived: boolean }) | null;
  answeredBy: 'agent' | 'default-reply';
  connectedBy: string | null;
  connectedAt: string | null;
}

/** One change of who answers a number (newest first). */
export interface WhatsAppChange {
  id: string;
  phoneNumberId: string;
  displayPhone: string | null;
  from: WhatsAppAgentRef | null;
  to: WhatsAppAgentRef | null;
  changedBy: string | null;
  /** 'manage' | 'mcp' | 'agent-deleted' | … */
  via: string | null;
  changedAt: string;
}

/** GET /api/manage/whatsapp */
export interface WhatsAppResponse {
  numbers: WhatsAppNumber[];
  changes: WhatsAppChange[];
  /** Meta could not be read: the numbers are what we know from our own table. */
  metaError: string | null;
  /** Why Meta could not be read: 'whatsapp_not_configured' = no WhatsApp token / account on this server. */
  metaErrorCode: 'whatsapp_not_configured' | 'meta_refused' | 'meta_failed' | null;
  /** The agents a number can be connected to. */
  agents: { id: string; slug: string; name: string }[];
  /** Our team's phones — only they may send the reset command (#1077). */
  team: WhatsAppTeam | null;
  /** Everyone who has signed in to the Builder — whose a team phone can be (#1118). */
  people: { email: string; name: string }[];
  /** The WABA's templates + each number's picks for a customer silent over a day (#1094). null = could not be read. */
  templates: WhatsAppTemplates | null;
  /** Customers' phones matched to another agent, by phoneNumberId (#1092). A number with no entry has none. */
  phones: Record<string, WhatsAppPhoneMatch[]>;
}

/** A customer's phone answered by its own agent on a number (#1092) — whatsappWebhook/phones.js. */
export interface WhatsAppPhoneMatch {
  /** Digits with the country code (972501234567). */
  phone: string;
  agent: WhatsAppAgentRef & { archived: boolean };
  /** The name we know for the person (their WhatsApp name), if they ever wrote. */
  contactName: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
}

/** PUT /api/manage/whatsapp/numbers/:id/phones { phone, agentId } */
export interface WhatsAppPhoneResult {
  changed: boolean;
  number: { phoneNumberId: string; displayPhone: string | null; name: string | null };
  phone: string;
  from: WhatsAppAgentRef | null;
  to: WhatsAppAgentRef;
}

/** One message template in the WhatsApp account, live from Meta (#1094). */
export interface WhatsAppTemplate {
  id: string;
  name: string;
  language: string | null;
  /** APPROVED | PENDING | REJECTED | PAUSED | DISABLED | … (Meta). */
  status: string | null;
  category: string | null;
  /** The body text. */
  text: string | null;
  rejectedReason: string | null;
  /** Has variables / media / a dynamic button — can't be picked (we send templates as they are). */
  needsParams: boolean;
}

/** A template picked for a number, with its status at Meta now ('MISSING' = deleted there; null = Meta unread). */
export interface WhatsAppTemplatePick { name: string; language: string; status: string | null; text: string | null }

export interface WhatsAppTemplateChoice { templates: WhatsAppTemplatePick[]; updatedBy: string | null; updatedAt: string | null }

/** GET (inside /whatsapp) — whatsappWebhook/templates.js view() */
export interface WhatsAppTemplates {
  list: WhatsAppTemplate[];
  /** By phoneNumberId. A number with no entry has nothing picked. */
  choices: Record<string, WhatsAppTemplateChoice>;
  metaError: string | null;
  metaErrorCode: string | null;
}

/** GET (inside /whatsapp) · PUT /api/manage/whatsapp/team { phones } — whatsappWebhook/team.js */
export interface WhatsAppTeam {
  /** Digits with the country code, as Meta writes them (972501234567). */
  phones: string[];
  /** Whose phone it is, by phone — a Builder sign-in address (#1118). */
  owners: Record<string, string>;
  updatedBy: string | null;
  updatedAt: string | null;
  /** The hidden command ("#reset"). */
  command: string;
}

/** POST …/connect | …/disconnect */
export interface WhatsAppChangeResult {
  changed: boolean;
  number: { phoneNumberId: string; displayPhone: string | null; name: string | null };
  from: WhatsAppAgentRef | null;
  to: WhatsAppAgentRef | null;
}

/** The 409 `confirm_needed` body: the server's warning — shown as is. */
export interface WhatsAppConfirmNeeded {
  warning: { he: string; en: string };
  current: WhatsAppAgentRef | null;
  next: WhatsAppAgentRef | null;
}

// ─── Model usage + billing (#1068 / #964) ───────────────────────────

/** GET /api/manage/agents/:slug/model-usage — Admin's LLM Usage report (#953) on the page's period. */
export type ManageModelUsageResponse = UsageReport & { scope: 'agent'; checkedAt: string };

export interface ModelUsageTotals {
  calls: number;
  input: number;
  output: number;
  cost: number;
  unpriced: number;
  searches: number;
  conversations: number;
}

/** GET /api/manage/model-usage — every agent (every-agent grant only). */
export interface ManageModelUsageOverview {
  scope: 'all';
  checkedAt: string;
  period: string;
  timezone: string;
  summary: ModelUsageTotals;
  agents: (ModelUsageTotals & { slug: string; name: string })[];
  /** Calls under any other name (Alfred, scripts, removed agents). */
  other: (ModelUsageTotals & { names: string[] }) | null;
}

export type SpendStatus = 'ok' | 'not_configured' | 'refused' | 'error';

export interface SpendModelRow {
  model: string;
  label: string;
  /** null = the provider's bill did not come back. */
  actual: number | null;
  estimate: number;
  gap: number | null;
  gapPct: number | null;
  providerInput: number;
  providerOutput: number;
  ourInput: number;
  ourOutput: number;
  calls: number;
}

export interface SpendKeyRow {
  id: string | null;
  name: string | null;
  /** The key this environment's calls go out with. */
  thisEnvironment: boolean;
  /** null = the provider does not split cost by key (Anthropic). */
  usd: number | null;
  input: number;
  output: number;
  cachedInput: number;
  requests: number | null;
  /** This environment's key only: our side. */
  ourInput?: number;
  ourOutput?: number;
  estimate?: number;
  gap?: number | null;
  gapPct?: number | null;
}

export interface SpendProvider {
  provider: 'openai' | 'anthropic';
  name: string;
  status: SpendStatus;
  error?: string;
  /** The env variable of the Admin key. */
  envName: string;
  keySource: 'db' | 'env' | null;
  actual: number | null;
  estimate: number;
  gap: number | null;
  gapPct: number | null;
  unpriced: number;
  calls: number;
  input: number;
  output: number;
  /** Calls through Google Vertex — billed by Google, not in the comparison. */
  vertexEstimate: number;
  vertexCalls: number;
  byDay: { day: string; actual: number | null; estimate: number }[];
  byModel: SpendModelRow[];
  byKey: SpendKeyRow[];
  projects: { id: string | null; name: string | null; usd: number }[];
  keyCostKnown: boolean;
}

/** GET /api/manage/billing — UTC days, inclusive. */
export interface ManageBillingResponse {
  fromDay: string;
  toDay: string;
  timezone: 'UTC';
  maxDays: number;
  checkedAt: string;
  totals: { actual: number | null; estimate: number; gap: number | null; gapPct: number | null; providersWithActual: number };
  providers: SpendProvider[];
}
