import type { Language } from './language';

export type QuickQuestionWorld = 'sales' | 'inventory' | 'customers' | 'general';

export interface QuickQuestion {
  icon: string;
  /** Admin/customer-set tiles: the English base. */
  text?: string;
  question?: string;
  /**
   * The topic this tile belongs to ("Sales", "Inventory"). Tiles that carry
   * one are shown under that heading; a list where nobody has a group renders
   * exactly as it always did (task #112 — a live demo needs the subjects
   * named, not twelve lookalike tiles).
   */
  group?: string;
  /**
   * The Intelligence Center's content world for this tile (task #121). Only
   * needed where the tile's own words would put it in the wrong one — without
   * it the world is read from the label and question (see ChatWelcome).
   */
  world?: QuickQuestionWorld;
  /** Stable id of a DB-set tile (task #127) — what the editors address it by. */
  id?: string;
  /** The ChatCategory (tab) this DB-set tile sits under, when the client has its own tabs (task #127). */
  category?: string;
  /** Per-language version of text/question/group, shown when the UI is in that language (e.g. `he`). */
  i18n?: Partial<Record<string, { text: string; question: string; group?: string }>>;
  textKey?: string;
  questionKey?: string;
}

/**
 * A client's own welcome-screen tab (task #127). When a client has any, they
 * replace the guessed "worlds": their order is the tab order and each tile
 * names its tab in `category`. `title` is the English base.
 */
export interface ChatCategory {
  id: string;
  title: string;
  i18n?: Partial<Record<string, { title: string }>>;
}

/** A DB-set tile's label, question and topic in the viewer's language, falling back to the base. */
export function localizedQuickQuestion(q: QuickQuestion, language: string): { text: string; question: string; group: string } {
  const loc = q.i18n?.[language];
  return {
    text: loc?.text || q.text || '',
    question: loc?.question || q.question || '',
    group: loc?.group || q.group || '',
  };
}

/** A tab's title in the viewer's language, falling back to the English base. */
export function localizedCategoryTitle(c: ChatCategory, language: string): string {
  return c.i18n?.[language]?.title || c.title;
}

export interface AgentTheme {
  id: string;
  name: string;
  logo: string;
  colors: {
    primary: string;
    secondary: string;
  };
}

export interface AgentConfig {
  // Identity
  agentName: string;
  displayName: string;
  storagePrefix: string;

  // Languages the language toggle should offer. Defaults to ['en', 'he'] when omitted.
  supportedLanguages?: Language[];

  // Server
  baseURL: string;

  // Page meta
  pageTitle: string;
  favicon: string;
  metaDescription: string;

  // UI
  logo: {
    src: string;
    alt: string;
  };
  headerTitle: string;
  headerSubtitle: string;
  welcomeIcon: string;
  welcomeTitle: string;
  welcomeMessage: string;
  /**
   * The name on the Intelligence Center welcome screen, when it should differ
   * from `headerTitle` + the shared "BI" suffix — the Aspect demo is called
   * just "Aspect" there. Every other client keeps the suffix.
   */
  welcomeHeading?: string;
  /**
   * The line under it, when the shared retail one ("sales, profit, products,
   * stores and inventory") is wrong for this business — the real-estate demo.
   */
  welcomeSubheading?: string;

  quickQuestions: QuickQuestion[];
  inputPlaceholder: string;

  // Thinking
  thinkingSteps: string[][];

  // Features
  features: {
    hasLogoUpload: boolean;
    hasFileUpload: boolean;
    hasChatHistory: boolean;
    /** Show full crew journey (all upcoming crews) instead of just current + next */
    showFullJourney?: boolean;
    /** Show data freshness bar (last sync run + last data date) — requires database.schema */
    showDataStatus?: boolean;
    /** Hide quick-question clicks from the chat UI (still sent to server). For BI agents where the question buttons act as shortcuts rather than user utterances. */
    hideQuickQuestionsInUI?: boolean;
    /** Hide per-message actions (delete / delete-from-here). For agents whose backend has no message deletion. */
    hideMessageActions?: boolean;
    /** Hide conversation delete actions (delete chat / delete all) in the history sidebar. */
    hideHistoryManagement?: boolean;
    /** Hide the debug-mode toggle button in the header (customer-facing surfaces). */
    hideDebugToggle?: boolean;
    /** Hide the composer's attach and microphone buttons — a demo where they are noise. */
    hideComposerExtras?: boolean;
  };

  // Theming
  themeClass: string;

  // Themes (optional — agents without themes work as before)
  themes?: AgentTheme[];
  defaultTheme?: string;

  // Database connection (enables Query Optimizer in dashboard)
  database?: {
    schema: string;           // e.g. 'zer4u'
    enableQueryLogging?: boolean;
  };

  // Profile panel schema — when set, shows a user profile builder panel alongside the chat
  profileSchema?: import('./profile').ProfileSchema;
}
