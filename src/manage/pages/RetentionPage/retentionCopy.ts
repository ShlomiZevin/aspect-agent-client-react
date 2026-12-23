/** The words of "זמן שמירת מידע" (data retention). The English side: the Builder MCP's /retention. */

import type { RetentionKind, RetentionPeriod, RetentionSweep } from '../../../types/manage';

export const RETENTION_MENU_LABEL = 'זמן שמירת מידע';

export const KIND: Record<RetentionKind, { label: string; sub: string }> = {
  conversations: { label: 'שיחות', sub: 'הודעות ותשובות. השיחה נמחקת כולה, עם כל מה ששייך לה' },
  fields: { label: 'שדות', sub: 'הערכים שנאספו' },
  context: { label: 'הקשר', sub: 'מה שהשלבים חשבו וכתבו' },
  runs: { label: 'תיעוד הריצות', sub: 'כל שלב, כולל הפרומפט המלא' },
};

export const periodLabel = (p: RetentionPeriod) => (p ? `${p} ימים` : 'לא נמחק');

export const R = {
  line: 'כמה זמן נשמר כל סוג מידע מההודעה האחרונה בשיחה. אחר כך הוא נמחק אוטומטית.',
  lineTip: 'שיחה שעדיין פעילה לא מאבדת כלום. רק לקוחות ושיחות של Lybi, לא האנשים עצמם.',
  wholeEnv: 'הגדרה אחת לכל הסביבה',
  colKind: 'סוג מידע',
  colPeriod: 'זמן שמירה',
  colLast: 'נמחק בפעם האחרונה',
  edit: 'עריכה',
  readOnly: 'צפייה בלבד. השינויים נעשים על ידי צוות Lybi.',
  notReady: 'המחיקה האוטומטית עוד לא פעילה בסביבה הזו (חסר עדכון של מסד הנתונים). ההגדרות נשמרות.',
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
  },
  runTitle: 'מחיקה עכשיו',
  runBody: 'כל מה שעבר את זמן השמירה יימחק עכשיו, לתמיד.',
  runConfirm: 'מחיקה',
  ran: 'המחיקה הסתיימה.',
  stillRunning: 'המחיקה עדיין רצה. הדף יתעדכן כשתסתיים.',
  historyTitle: 'מחיקות אחרונות',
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
  confirmTitle: (kind: string, period: string) => `${kind}: ${period}`,
  confirmBody: (kind: RetentionKind, n: number) => (kind === 'conversations'
    ? `במחיקה הבאה יימחקו ${n} שיחות, עם כל מה ששייך להן, לתמיד.`
    : `במחיקה הבאה יימחק המידע הזה מ־${n} שיחות, לתמיד.`),
  confirmSave: 'שמירה',
};

/** What the last sweep deleted of one kind, in its own unit. */
export const lastCount = (kind: RetentionKind, n: number) => {
  const v = n.toLocaleString('he-IL');
  if (kind === 'conversations') return `${v} שיחות`;
  if (kind === 'runs') return `${v} רשומות`;
  return `מ־${v} שיחות`;
};

/** One sweep's counts, short. */
export const totalsLine = (t: Record<RetentionKind, number>) =>
  (['conversations', 'fields', 'context', 'runs'] as RetentionKind[]).map(k => `${KIND[k].label} ${t[k].toLocaleString('he-IL')}`).join(' · ');
