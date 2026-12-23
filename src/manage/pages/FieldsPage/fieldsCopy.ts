/** The words of "הגדרת שדות" (#1022). The English side: builder/state/fieldHandling.ts. */

import type { FieldSetupChoices } from '../../../types/manage';

export const FIELDS_MENU_LABEL = 'הגדרת שדות';

export const F = {
  line: 'המודל קורא את ההודעה כשהיא מגיעה, כדי לאסוף את השדה. כאן קובעים מה קורה אחרי זה.',
  pickAgent: 'כדי לראות את השדות צריך לבחור סוכן בתפריט הצד.',
  colField: 'שדה',
  colSteps: 'מה הצעדים הבאים מקבלים',
  colSave: 'מה נשמר',
  colMessage: 'ההודעה',
  edit: 'עריכה',
  empty: 'לסוכן הזה אין שדות.',
  pinned: 'ערך קבוע',
  crew: (name: string) => `בשלב ${name}`,
  readOnly: 'צפייה בלבד. השינויים נעשים על ידי צוות Lybi.',
  cancel: 'ביטול',
  save: 'שמירה',
  working: 'שומרים…',
  close: 'סגירה',
  afterPublish: 'השינוי יגיע ללקוחות אחרי פרסום ב־Builder.',
  atOnce: 'הסוכן עוד לא פורסם, ולכן השינוי יחול מיד.',
  saved: (version: number, atOnce: boolean) => (atOnce ? `נשמר כגרסה ${version}, וחל מיד.` : `נשמר כגרסה ${version}. יגיע ללקוחות אחרי פרסום.`),
  conflict: 'הסוכן השתנה מאז שהדף נטען. טענו אותו מחדש, ואפשר לערוך שוב.',
  failed: 'השמירה לא הצליחה, ולא השתנה כלום.',
  notAllowed: 'אין הרשאה לשנות. לא השתנה כלום.',
  hideWhy: 'אפשר רק בשדה של טקסט או מספר שהלקוח כותב במפורש.',
};

type Option<K extends keyof FieldSetupChoices> = { value: FieldSetupChoices[K]; label: string; meaning: string };

export const STEPS: Option<'steps'>[] = [
  { value: 'value', label: 'הערך', meaning: 'כמו היום' },
  { value: 'part', label: 'חלק ממנו', meaning: 'המילה הראשונה, או 4 ספרות אחרונות' },
  { value: 'code', label: 'קוד במקום', meaning: 'קוד שמייצג את הערך' },
  { value: 'nothing', label: 'כלום', meaning: 'רק שהשדה נאסף' },
];
export const SAVE: Option<'save'>[] = [
  { value: 'value', label: 'הערך', meaning: 'כמו היום: בזיכרון השדה, במסד הנתונים שלנו' },
  { value: 'steps', label: 'רק מה שהצעדים קיבלו', meaning: 'באותו מקום' },
  { value: 'none', label: 'לא נשמר', meaning: 'רק סימון שהשדה נאסף' },
];
export const MESSAGE: Option<'message'>[] = [
  { value: 'keep', label: 'להשאיר', meaning: 'כמו היום' },
  { value: 'hide', label: 'להסתיר את הערך', meaning: 'איפה שהוא כתוב בדיוק כמו שנאסף. שאר ההודעה נשארת' },
  { value: 'remove', label: 'להסיר', meaning: 'כל הטקסט יורד. אם הערך לא נמצא, יורדת ההודעה של אותו תור' },
];

export const labelOf = (list: { value: string; label: string }[], v: string) => list.find(o => o.value === v)?.label ?? v;
