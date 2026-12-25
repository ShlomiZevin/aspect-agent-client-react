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

  // The cases behind a kind's count (#1065) — a click on the kind or its count
  casesOpenTitle: 'לכל המקרים',
  casesCount: (total: number, days: number) => (total === 1 ? `מקרה אחד ב־${days} ימים` : `${total} מקרים ב־${days} ימים`),
  casesShown: (n: number, total: number) => `מוצגים ${n} המקרים האחרונים מתוך ${total}`,
  casesEmpty: (days: number) => `לא קרה ב־${days} הימים האחרונים.`,
  casesLoading: 'טוענים את המקרים…',
  casesFailed: 'לא הצלחנו לטעון את המקרים.',
  colWhen: 'מתי',
  colAgent: 'סוכן',
  colCaseWhere: 'איפה',
  colWhy: 'מה נכשל ולמה',
  colHandling: 'סטטוס טיפול',
  srcReal: 'לקוח אמיתי',
  srcTest: 'שיחת בדיקה',
  srcBuilder: 'בילדר',
  srcSimulation: 'סימולציה',
  srcNone: 'בלי שיחה',
  noAgent: 'השרת',
  view: 'צפייה',
  investigate: 'ב־Builder',
  investigateTitle: 'פתיחת השיחה ב־Builder (בלשונית חדשה)',
  close: 'סגירה',

  badEmail: (e: string) => `"${e}" אינה כתובת מייל`,
  badEmails: 'אחת הכתובות אינה כתובת מייל',
  tooMany: 'עד 10 כתובות',
  failed: 'השמירה לא הצליחה. אפשר לנסות שוב.',
};
