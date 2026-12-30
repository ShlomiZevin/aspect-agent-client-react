/** The words of the agents page (#1118) — Noa's. */

export const AGENTS_COPY = {
  menu: 'סוכנים',
  title: 'סוכנים',

  searchPlaceholder: 'חיפוש לפי שם הסוכן או מספר טלפון',
  published: { label: 'גרסה שפורסמה', yes: 'פורסמה', no: 'לא פורסמה' },
  whatsapp: { label: 'חיבור לוואטסאפ', yes: 'מחובר', no: 'לא מחובר' },
  demo: { label: 'שיוך משתמשי דמו', yes: 'יש משתמשי דמו', no: 'אין משתמשי דמו' },
  any: 'הכול',

  colAgent: 'סוכן',
  colPublished: 'גרסה שפורסמה',
  colWhatsApp: 'מספרי וואטסאפ',
  colDemo: 'משתמשי דמו',
  colChannels: 'ערוצים נוספים',
  colLast: 'השיחה האחרונה',

  openBuilder: 'פתיחה בבילדר',
  version: (n: number) => `גרסה ${n}`,
  dateUnknown: 'מועד הפרסום לא ידוע',
  notPublished: 'לא פורסמה',
  pending: 'יש שינויים שטרם פורסמו',
  isDefault: 'ברירת מחדל למספר',
  routed: 'ניתוב למשתמשים מסוימים',
  unread: 'לא ניתן לקרוא כרגע',
  empty: 'אין סוכנים שמתאימים לחיפוש ולסינון.',

  demoTitle: (agent: string) => `משתמשי הדמו של ${agent}`,
  demoOpen: 'לרשימה ולקישורי הכניסה',
  demoEmpty: 'אין משתמשי דמו.',
  noLink: 'אין קישור כניסה אישי',
  close: 'סגירה',
};
