/**
 * The error center's words ("מרכז התקלות", #1046). Hebrew, gender-neutral.
 * Each kind's name and line come from the server's error registry
 * (builder/services/errorRegistry.js) — never written here.
 */

import type { AlertMinSeverity } from '../../../types/manage';

export const ERROR_CENTER_COPY = {
  menu: 'מרכז התקלות',
  title: 'מרכז התקלות',
  sub: 'כל סוגי התקלות, איפה רואים אותן ומי מקבל מייל',

  colKind: 'סוג התקלה',
  colSeverity: 'חומרה',
  colWhere: 'איפה רואים',
  colCount: (days: number) => `ב־${days} ימים`,
  colEmail: 'מייל',

  severityTitle: 'החומרה בשיחה עם לקוח, או בשרת עצמו',
  severityInTests: (name: string) => `בבילדר ובסימולציות: ${name}`,

  whereAdmin: 'Admin',
  whereAdminTitle: 'בבילדר, Admin → Errors, עם כל הפרטים הטכניים',
  whereProblems: 'תקלות בשיחות',
  whereProblemsTitle: (noAnswer: string, answered: string) => `בלי תשובה: ${noAnswer}\nעם תשובה: ${answered}`,
  whereCustomer: 'הלקוח רואה הודעה',
  whereCustomerTitle: (text: string) => `כשהתשובה נכשלת, הלקוח רואה:\n${text}`,
  whereRetry: 'ניסיון חוזר',
  whereRetryTitle: (n: number) => `המערכת מנסה שוב ${n} פעמים לפני שזו נחשבת תקלה`,

  countNone: 'לא קרה',
  countUnknown: '—',
  countTitle: (c: { customer: number; builder: number; simulation: number; other: number }) =>
    `לקוחות ${c.customer} · בילדר ${c.builder} · סימולציות ${c.simulation} · בלי שיחה ${c.other}`,
  lastSeen: (ago: string) => `לאחרונה ${ago}`,

  emailOff: 'בלי מייל',
  emailNoOne: 'אין למי לשלוח',
  andUp: 'ומעלה',
  only: 'בלבד',
  defaultTag: 'ברירת מחדל',
  changedBy: (by: string) => `שונה על ידי ${by}`,
  edit: 'עריכה',

  // The edit window
  editTitle: (name: string) => `מייל על: ${name}`,
  fRecipients: 'מי מקבל מייל',
  recipientsPlaceholder: 'name@company.com',
  recipientsTitle: 'כתובת אחת או יותר, מופרדות בפסיק או בשורה חדשה',
  fMin: 'לשלוח מייל',
  minOptions: {
    critical: 'רק על חומרה קריטית',
    high: 'מחומרה גבוהה ומעלה',
    medium: 'מחומרה בינונית ומעלה',
    low: 'על כל תקלה',
    off: 'אף פעם',
  } as Record<AlertMinSeverity, string>,
  willEmail: 'יישלח מייל',
  inCustomers: 'בשיחה עם לקוח',
  inTests: 'בבילדר ובסימולציות',
  yes: 'כן',
  no: 'לא',
  onceTitle: 'מייל אחד בכל פעם שתקלה חדשה מופיעה, או חוזרת אחרי שסומנה כמטופלת',
  reset: 'חזרה לברירת המחדל',
  save: 'שמירה',

  badEmail: (e: string) => `"${e}" אינה כתובת מייל`,
  badEmails: 'אחת הכתובות אינה כתובת מייל',
  tooMany: 'עד 10 כתובות',
  failed: 'השמירה לא הצליחה. אפשר לנסות שוב.',
};
