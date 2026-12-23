/**
 * The words of "מידע חי" (#1058) — a general mechanism that collects
 * information for an agent by itself: sources, their inputs, runs. Nothing
 * here may name a kind of content (news and the like): a source can be a
 * feed, an API, a website or a sheet.
 */

import type { LiveRun, LiveRunStatus, LiveSourceSchedule } from '../../../builder/types';
import type { LiveRunDetailText } from '../../../builder/components/LiveDataScreen/liveFormat';
import { shortWhen } from '../../when';

export const LIVE_MENU_LABEL = 'מידע חי';

/** What a source shows: its run state, or off / not yet. */
export type SourceState = 'ok' | 'partial' | 'failed' | 'running' | 'off' | 'never';

const n1 = (n: number, one: string, many: (v: string) => string) => (n === 1 ? one : many(n.toLocaleString('he-IL')));

export const L = {
  title: LIVE_MENU_LABEL,
  titleTip: 'מידע שהסוכן אוסף בעצמו לפי לוח זמנים ומשתמש בו בשיחות',
  emptyAgent: 'אין עדיין מקורות מידע חי לסוכן הזה',
  emptyAll: 'אין עדיין מקורות מידע חי',
  emptyTip: 'מקורות מוסיפים ב־Builder',
  notReady: 'מידע חי עוד לא פעיל בסביבה הזו',

  // A source
  state: {
    ok: 'תקין',
    partial: 'תקין חלקית',
    failed: 'נכשל',
    running: 'מתעדכן',
    off: 'כבוי',
    never: 'עוד לא רץ',
  } as Record<SourceState, string>,
  stateTip: {
    ok: 'העדכון האחרון עבר',
    partial: 'העדכון האחרון עבר, אבל חלק מהקלטים לא נקראו',
    failed: 'העדכון האחרון נכשל. הסוכן ממשיך עם המידע הקודם',
    running: 'קורא את הקלטים עכשיו',
    off: 'לא מתעדכן מעצמו',
    never: 'עוד לא היה עדכון',
  } as Record<SourceState, string>,
  updatedAt: (ago: string) => `עודכן ${ago}`,
  noUpdateYet: 'עוד אין מידע',
  next: (when: string) => `הבא ${when}`,
  runNow: 'עדכון עכשיו',
  runNowTip: 'לקרוא את הקלטים ולעדכן את המידע עכשיו',
  running: 'מתעדכן…',
  runStarted: (name: string) => `${name}: העדכון התחיל`,
  runAlready: (name: string) => `${name}: כבר מתעדכן`,
  runEnded: (name: string) => `${name}: העדכון הסתיים`,
  runEndedFailed: (name: string) => `${name}: העדכון נכשל. הסוכן ממשיך עם המידע הקודם`,
  runFailed: 'לא הצלחנו להתחיל את העדכון. אפשר לנסות שוב.',

  knows: 'מה הסוכן יודע עכשיו',
  chars: (n: number) => `${n.toLocaleString('he-IL')} תווים`,
  cut: 'קוצר',
  cutTip: (from: number, to: number) => `הטקסט קוצר מ־${from.toLocaleString('he-IL')} ל־${to.toLocaleString('he-IL')} תווים, לפי המגבלה של המקור`,
  keptOld: 'העדכון האחרון נכשל, זה המידע הקודם',
  noText: 'עוד אין מידע. הוא יופיע אחרי העדכון הראשון.',

  inputs: 'קורא מתוך',
  inputItems: (n: number) => n1(n, 'פריט אחד', v => `${v} פריטים`),
  inputFailed: 'נכשל',
  inputNotYet: 'עוד לא נקרא',
  inputsNone: 'אין קלטים',
  inputKind: {
    feed: 'פיד',
    api: 'API',
    web: 'אתר',
    sheet: 'גיליון',
    data: 'שירות נתונים',
    other: 'קלט',
  } as Record<string, string>,

  // Runs
  runsTitle: 'הרצות',
  colWhen: 'מתי',
  colSource: 'מקור',
  colAgent: 'סוכן',
  colHow: 'איך',
  colStatus: 'מצב',
  colItems: 'נקראו',
  colCost: 'עלות',
  colTook: 'משך',
  view: 'צפייה',
  noRuns: 'עוד לא היו הרצות',
  trigger: { schedule: 'אוטומטית', manual: 'ידנית', mcp: 'דרך MCP' } as Record<LiveRun['trigger'], string>,
  runStatus: { running: 'רצה עכשיו', updated: 'עודכן', unchanged: 'ללא שינוי', failed: 'נכשלה' } as Record<LiveRunStatus, string>,
  runStatusTip: {
    running: 'קוראת את הקלטים עכשיו',
    updated: 'היה משהו חדש, והמידע נכתב מחדש',
    unchanged: 'לא היה משהו חדש. המידע נשאר, בלי קריאה למודל',
    failed: 'ההרצה נכשלה. הסוכן ממשיך עם המידע הקודם',
  } as Record<LiveRunStatus, string>,
  seconds: (s: number) => `${s.toLocaleString('he-IL', { maximumFractionDigits: 1 })} שנ׳`,

  // Every agent
  verdictAllOk: (n: number) => n1(n, 'המקור תקין', v => `כל ${v} המקורות תקינים`),
  verdictPart: {
    ok: (n: number) => n1(n, 'מקור אחד תקין', v => `${v} מקורות תקינים`),
    failed: (n: number) => n1(n, 'אחד נכשל', v => `${v} נכשלו`),
    partial: (n: number) => n1(n, 'אחד תקין חלקית', v => `${v} תקינים חלקית`),
    running: (n: number) => n1(n, 'אחד מתעדכן', v => `${v} מתעדכנים`),
    off: (n: number) => n1(n, 'אחד כבוי', v => `${v} כבויים`),
    never: (n: number) => n1(n, 'אחד עוד לא רץ', v => `${v} עוד לא רצו`),
  } as Record<SourceState, (n: number) => string>,
  agentsTitle: 'סוכנים',
  colSources: 'מקורות',
  colUpdated: 'עדכון אחרון',
  agentOk: 'תקין',
  agentNeeds: (n: number) => n1(n, 'מקור נכשל', v => `${v} מקורות נכשלו`),
  agentPartial: 'תקין חלקית',
  agentOff: 'כבוי',
  open: 'פתיחה',
  openTip: 'למידע החי של הסוכן',
  dotTip: (name: string, state: string) => `${name} · ${state}`,
  recentRuns: 'הרצות אחרונות',
};

/** "כל שעה" · "כל 15 דקות" · "פעם ביום", and the hours it works in. */
export function scheduleText(s: LiveSourceSchedule | null | undefined, enabled: boolean): string {
  if (!enabled) return 'לא מתעדכן מעצמו';
  if (!s || !s.everyMinutes) return 'בלי לוח זמנים';
  const m = s.everyMinutes;
  const every = m % 1440 === 0 ? (m === 1440 ? 'פעם ביום' : `כל ${m / 1440} ימים`)
    : m % 60 === 0 ? (m === 60 ? 'כל שעה' : m === 120 ? 'כל שעתיים' : `כל ${m / 60} שעות`)
      : `כל ${m} דקות`;
  // FSI…PDI: the hours keep their order inside the Hebrew line.
  return s.activeFrom && s.activeTo ? `${every}, \u2068${s.activeFrom}–${s.activeTo}\u2069` : every;
}

/** The shared run detail (the Builder's LiveRunDetail), in the center's words. */
export const RUN_TEXT_HE: LiveRunDetailText = {
  loading: 'טוענים את ההרצה…',
  status: 'מצב',
  started: 'התחילה',
  took: 'משך',
  stillRunning: 'עדיין רצה',
  by: 'איך',
  itemsRead: 'נקראו',
  model: 'מודל',
  notCalled: 'לא נקרא מודל',
  tokens: 'טוקנים',
  tokensValue: (i, o) => `${i} נכנסו · ${o} יצאו`,
  cost: 'עלות',
  error: 'שגיאה',
  log: 'יומן ההרצה',
  noLog: 'אין שורות ביומן.',
  wrote: 'המידע שנכתב',
  cut: 'קוצר',
  cutTip: 'הטקסט קוצר לפי המגבלה של המקור',
  unchanged: 'לא היה משהו חדש. המידע נשאר כמו שהיה.',
  noText: 'אין טקסט.',
  statusLabel: L.runStatus,
  statusTip: L.runStatusTip,
  trigger: L.trigger,
  when: iso => shortWhen(iso ?? null),
  duration: ms => (ms == null ? '—' : L.seconds(ms / 1000)),
};
