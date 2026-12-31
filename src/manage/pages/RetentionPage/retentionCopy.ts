/** The words of "זמן שמירת מידע" (data retention, per agent). The English side: the Builder MCP's /agents/<slug>/retention. */

import type { RetentionCount, RetentionKind, RetentionPeriod, RetentionSweep } from '../../../types/manage';

export const RETENTION_MENU_LABEL = 'זמן שמירת מידע';

export const KIND: Record<RetentionKind, { label: string; sub: string }> = {
  conversations: { label: 'שיחות', sub: 'הודעות ותשובות. השיחה נמחקת כולה, עם כל מה ששייך לה' },
  fields: { label: 'שדות', sub: 'הערכים שנאספו' },
  context: { label: 'הקשר', sub: 'מה שהשלבים חשבו וכתבו' },
  runs: { label: 'תיעוד הריצות', sub: 'כל שלב, כולל הפרומפט המלא' },
};

export const periodLabel = (p: RetentionPeriod) => (p ? `${p} ימים` : 'לא נמחק');

const num = (n: number) => n.toLocaleString('he-IL');
const day = (iso: string) => new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(iso));

export const R = {
  line: 'כמה זמן נשמר כל סוג מידע מההודעה האחרונה בשיחה. אחר כך הוא נמחק אוטומטית. האנשים עצמם נשארים.',
  lineTip: 'שיחה שעדיין פעילה לא מאבדת כלום.',
  unknown: (n: number) => `${num(n)} שיחות לא מזוהות עם סוכן, ולכן הן לא נמחקות אוטומטית.`,
  allAgents: 'כל הסוכנים',
  colAgent: 'סוכן',
  open: 'פתיחת זמני השמירה של הסוכן',
  noAgents: 'אין סוכנים',
  back: 'לכל הסוכנים',
  deletedAgent: 'סוכן שנמחק',
  archivedAgent: 'בארכיון',
  testAgent: 'סוכן בדיקה',
  oldSetting: 'יש הגדרה ישנה לכל הסביבה, ולכן שום דבר לא נמחק עד שהיא תוסר.',
  colKind: 'סוג מידע',
  colPeriod: 'זמן שמירה',
  colLast: 'נמחק בפעם האחרונה',
  edit: 'עריכה',
  readOnly: 'צפייה בלבד. השינויים נעשים על ידי צוות Lybi.',
  notReady: 'המחיקה האוטומטית עוד לא פעילה בסביבה הזו (חסר עדכון של מסד הנתונים), ולכן אי אפשר להגדיר זמנים.',
  changedBy: (when: string, who: string) => `שונה ${when} על ידי ${who}`,
  sweepTitle: 'מחיקה אוטומטית',
  every: (h: number) => `רצה כל ${h} שעות`,
  autoOff: 'לא רצה מעצמה בשרת הזה',
  never: 'עוד לא רצה',
  last: 'פעם אחרונה',
  runNow: 'מחיקה עכשיו',
  runNowWhy: {
    nothing: 'כל סוגי המידע נשמרים, אין מה למחוק',
    notReady: 'קודם צריך עדכון של מסד הנתונים',
    running: 'מחיקה רצה עכשיו',
    oldSetting: 'קודם צריך להסיר את ההגדרה הישנה לכל הסביבה',
  },
  runTitle: (agent: string) => `מחיקה עכשיו: ${agent}`,
  runBody: 'כל מה שעבר את זמן השמירה אצל הסוכן הזה יימחק עכשיו, לתמיד.',
  runConfirm: 'מחיקה',
  ran: 'המחיקה הסתיימה.',
  stillRunning: 'המחיקה עדיין רצה. הדף יתעדכן כשתסתיים.',
  changesTitle: 'שינויים בזמני השמירה',
  colWho: 'מי',
  noChanges: 'עוד לא היו שינויים',
  viaMcp: 'דרך ה־MCP',
  notDeleted: (ids: number[]) => `לא נמחקו: ${ids.join(', ')}`,
  colWhen: 'מתי',
  colHow: 'איך',
  colState: 'מצב',
  auto: 'אוטומטית',
  manual: (who: string) => `ידנית · ${who}`,
  state: { done: 'הסתיימה', failed: 'נכשלה', running: 'רצה', interrupted: 'נעצרה באמצע' } as Record<RetentionSweep['state'], string>,
  // The window.
  meaningKeep: 'כמו היום',
  meaningDays: (n: number) => `נמחק ${n} ימים אחרי ההודעה האחרונה בשיחה`,
  cancel: 'ביטול',
  save: 'שמירה',
  working: 'רגע…',
  close: 'סגירה',
  saved: 'נשמר.',
  failed: 'השמירה לא הצליחה, ולא השתנה כלום.',
  notAllowed: 'אין הרשאה לשנות. לא השתנה כלום.',
  confirmTitle: (agent: string, kind: string, period: string) => `${agent} · ${kind}: ${period}`,
  grew: 'בינתיים יש יותר למחוק. המספרים עודכנו, ולא נשמר כלום.',
  confirmSave: 'שמירה',
};

/** What the last sweep deleted of one kind, in its own unit. */
export const lastCount = (kind: RetentionKind, n: number) => {
  const v = num(n);
  if (kind === 'conversations') return `${v} שיחות`;
  if (kind === 'runs') return `${v} רשומות`;
  return `מ־${v} שיחות`;
};

/** The confirm window: what goes now, what goes from now on, and what the person may not expect. */
export function confirmLines({ kind, period, count, runsPeriod, triggerWaitDays }: {
  kind: RetentionKind; period: number; count: RetentionCount; runsPeriod: RetentionPeriod; triggerWaitDays: number | null;
}): string[] {
  const out: string[] = [];
  if (count.conversations) {
    const real = count.real ? `, מהן ${num(count.real)} של לקוחות אמיתיים` : ', אף אחת מהן לא של לקוח אמיתי';
    out.push(kind === 'conversations'
      ? `במחיקה הבאה יימחקו ${num(count.conversations)} שיחות${real}, עם כל מה ששייך להן, לתמיד.`
      : `במחיקה הבאה יימחק המידע הזה מ־${num(count.conversations)} שיחות${real}, לתמיד.`);
    const messages = count.tables.messages || 0;
    const records = Object.entries(count.tables).filter(([t]) => t !== 'messages' && t !== 'conversations').reduce((n, [, x]) => n + x, 0);
    if (kind === 'conversations') out.push(`${num(messages)} הודעות ועוד ${num(records)} רשומות.`);
    else if (kind === 'runs') out.push(`${num(records)} רשומות.`);
    if (count.from && count.to) out.push(`ההודעה האחרונה בשיחות האלה: ${day(count.from)} עד ${day(count.to)}.`);
  } else {
    out.push('כרגע אין מה למחוק.');
  }
  out.push(`מעכשיו זה יקרה בכל שיחה שעוברים עליה ${period} ימים בלי הודעה.`);
  if ((kind === 'fields' || kind === 'context') && (!runsPeriod || runsPeriod > period)) {
    out.push('תיעוד הריצות כולל את הפרומפטים המלאים, ולכן המידע הזה נשאר שם עד שגם התיעוד נמחק.');
  }
  if (kind !== 'runs' && triggerWaitDays && triggerWaitDays > period) {
    const wait = num(Math.round(triggerWaitDays * 10) / 10);
    out.push(kind === 'conversations'
      ? `לסוכן יש טריגר שמחכה ${wait} ימים. השיחות יימחקו לפניו, והוא לא יופעל בהן.`
      : `לסוכן יש טריגר שמחכה ${wait} ימים. כשהוא יופעל, המידע הזה כבר לא יהיה.`);
  }
  return out;
}
