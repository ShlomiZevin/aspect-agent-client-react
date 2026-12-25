/**
 * The conversations page's own words (task #1066) — the list and the
 * conversation page. Shared words (period, times, real / test, the problem
 * chips) stay in ../../copy.ts.
 */

import type { ConversationChannel } from '../../../types/manageConversations';

export const CONV_COPY = {
  // The list
  searchPlaceholder: 'מספר שיחה, שם או טלפון',
  searchLabel: 'חיפוש לפי מספר שיחה, שם או טלפון',
  allChannels: 'הכול',
  channelFilterLabel: 'ערוץ',
  colConversation: 'שיחה',
  colCustomer: 'עם מי',
  colChannel: 'ערוץ',
  colStarted: 'התחילה',
  colLast: 'פעילות אחרונה',
  colMessages: 'הודעות',
  colStatus: 'מצב',
  open: 'פתיחה',
  statusNone: '—',
  statusNoneTitle: 'מצב מחושב רק לשיחות עם לקוחות',
  empty: 'אין שיחות בתקופה הזו.',
  emptyToday: 'אין שיחות היום.',
  emptySearch: 'לא נמצאו שיחות.',
  showing: (from: number, to: number, total: number) => `מוצגות ${from}–${to} מתוך ${total.toLocaleString('he-IL')}`,
  prevPage: 'הקודם',
  nextPage: 'הבא',
  simulatedBy: (who: string) => `סימולציה של ${who}`,
  builderBy: (who: string) => `בדיקה של ${who}`,

  // The conversation page
  back: 'חזרה לשיחות',
  started: 'התחילה',
  lastActivity: 'פעילות אחרונה',
  turns: 'תורות',
  phaseNow: 'שלב עכשיו',
  agent: 'סוכן',
  openInBuilder: 'פתיחה ב־Builder',
  openInBuilderTitle: 'פתיחת השיחה ב־Builder, בלשונית חדשה',
  convTitle: 'השיחה',
  opening: 'פתיחה',
  turnNo: (n: number) => `תור ${n}`,
  customer: 'לקוח',
  agentRole: 'סוכן',
  waited: 'זמן תגובה',
  waitedTitle: 'מההודעה של הלקוח עד שהתשובה נשמרה',
  stepsTime: 'זמן השלבים',
  stepsTimeTitle: 'מהשלב הראשון עד סוף השלבים שלפני התשובה (לתשובות ישנות, בלי מדידה)',
  firstWord: (t: string) => `מילה ראשונה אחרי ${t}`,
  stepsFailed: (n: number) => (n === 1 ? 'שלב אחד נכשל' : `${n} שלבים נכשלו`),
  movedTo: (crew: string) => `עבר לשלב ${crew}`,
  pickTurn: 'בוחרים תור בשיחה כדי לראות מה הסוכן עשה',
  noMessages: 'אין הודעות בשיחה.',
  loading: 'טוענים את השיחה…',
  failed: 'לא הצלחנו לטעון את השיחה.',
  notFound: 'השיחה לא נמצאה.',

  // The selected turn: what the agent did
  didTitle: (label: string) => `מה הסוכן עשה · ${label}`,
  prevTurn: 'התור הקודם',
  nextTurn: 'התור הבא',
  trigger: 'ההודעה שהתחילה את התור',
  noStepsBefore: 'לא רצו שלבים לפני התשובה.',
  parallel: 'רצו במקביל',
  reply: 'התשובה',
  afterTitle: 'אחרי התשובה',
  afterSub: 'שלבים ברקע שמעדכנים את הפרופיל',
  stDone: 'הצליח',
  stFailed: 'נכשל',
  stCut: 'נקטע',
  stSkipped: 'לא רץ',
  stRunning: 'רץ',
  conclusion: 'מה הוא הסיק',
  filled: 'שדות שמולאו',
  savedThinking: 'נשמר לחשיבה',
  movedLine: (crew: string) => `העביר את השיחה לשלב ${crew}`,
  model: 'מודל',
  skippedWhy: (why: string) => `השלב לא רץ: ${why}`,
  refused: 'ספק המודל סירב להודעה הזו. הלקוח קיבל את התשובה הקבועה.',
  output: 'התוצאה',
  outputSub: 'מה השלב הסיק',
  saved: 'מה נשמר',
  savedSub: 'מה השלבים הבאים יכולים לקרוא',
  savedProfile: 'שדה בפרופיל',
  savedThink: (area: string) => `חשיבה · ${area}`,
  input: 'מה השלב קיבל',
  inputSub: 'ההנחיה המלאה',
  raw: 'התשובה הגולמית',
  rawSub: 'בדיוק מה שהמודל החזיר',
  show: 'הצגה',
  hide: 'הסתרה',
  copy: 'העתקה',
  copied: 'הועתק',
  notRecorded: '(לא נשמר)',
  nothingNew: 'לא נמצא משהו חדש.',
  none: 'אין',
  showMore: (n: number) => `עוד ${n}`,
  showLess: 'פחות',
  more: 'עוד',
  less: 'פחות',
  stepLoading: 'טוענים…',

  // What the agent knew after the turn
  viewTitle: (label: string) => `מה הסוכן ידע · אחרי ${label}`,
  known: (n: number, of: number) => `${n} מתוך ${of} שדות ידועים`,
  newThisTurn: (n: number) => (n === 1 ? 'שדה חדש בתור הזה' : `${n} חדשים בתור הזה`),
  newTag: 'חדש',
  notYet: 'עוד לא',
  yes: 'כן',
  no: 'לא',
  general: 'כללי',
  thinking: 'חשיבה',
  areas: (n: number) => (n === 1 ? 'תחום אחד' : `${n} תחומים`),
  profiler: 'פרופיילר',
  problemsHere: 'תקלה בתור הזה',
};

/** Each channel's name and its short mark. */
export const CHANNEL_NAME: Record<ConversationChannel, string> = {
  whatsapp: 'וואטסאפ',
  web: 'צ׳אט באתר',
  voice: 'שיחה קולית',
  builder: 'Builder',
  simulation: 'סימולציה',
};

/** The filter's order. */
export const CHANNEL_ORDER: ConversationChannel[] = ['whatsapp', 'web', 'voice', 'builder', 'simulation'];

/** Each add-on type by its Hebrew name (builder/addons/*.addon.json). */
export const STEP_TYPE: Record<string, string> = {
  talker: 'כתיבת התשובה',
  thinker: 'חשיבה',
  'field-extractor': 'חילוץ שדות',
  'field-interviewer': 'ראיון שדות',
  'field-reasoner': 'הסקת שדות',
  'vibe-extractor': 'זיהוי אווירה',
  rules: 'כללים',
  'kb-retriever': 'חיפוש בידע',
  'transition-router': 'מעבר שלב',
  summarizer: 'סיכום',
  guardrail: 'הגנה',
  'live-brain-panel': 'מוח חי',
  'profiler-panel': 'פרופיילר',
};

/** The server's fixed one-liners (conversationReader.oneLineOf) in Hebrew; anything else is the step's own data. */
export function summaryLine(summary: string, transitionTo: string | null): string {
  if (summary === 'wrote the reply') return 'כתב את התשובה';
  if (summary === 'found nothing new') return 'לא מצא משהו חדש';
  if (summary === 'skipped') return 'לא רץ';
  if (transitionTo && summary.startsWith('moved the conversation to ')) return `העביר את השיחה לשלב ${transitionTo}`;
  return summary;
}
