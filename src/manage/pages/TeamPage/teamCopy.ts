/**
 * The team page's words ("צוות"). Hebrew, gender-neutral. The server's
 * refusals (own switch, the last one, a domain, ...) come with their own
 * Hebrew sentence (builder/services/manageTeam.js) and are shown as is.
 */

/** "@lybi.ai" kept left to right inside a Hebrew line (LRI … PDI). */
const at = (domain: string) => `\u2066@${domain}\u2069`;

export const TEAM_COPY = {
  menu: 'צוות',
  title: 'צוות',
  sub: 'גישה לבילדר ולמרכז הניהול',
  add: 'הוספת אדם',

  colPerson: 'אדם',
  colBuilder: 'בילדר',
  colManage: 'מרכז הניהול',
  colLast: 'כניסה אחרונה',

  domainLine: (domain: string) => `כל מי שבכתובת ${at(domain)} נכנס/ת לבילדר`,
  noLock: 'בסביבה הזו הבילדר פתוח בלי כניסה',
  youTag: 'את/ה',
  managerOf: (names: string) => `מנהל/ת של: ${names}`,
  neverSignedIn: 'עוד לא נכנס/ה',
  signInUnknownTitle: 'כניסה למרכז הניהול בלבד לא נרשמת',
  empty: 'אין עדיין אנשים ברשימה.',

  builderLabel: 'גישה לבילדר',
  manageLabel: 'מרכז הניהול, כל הסוכנים',
  viaDomainTitle: (domain: string) => `נכנס/ת לבילדר דרך ${at(domain)}`,
  ownTitle: 'אי אפשר לכבות הרשאה של עצמך',
  remove: 'הסרה מהצוות',

  // Confirming
  confirmBuilderTitle: (who: string) => `לכבות את הגישה לבילדר של ${who}?`,
  confirmBuilderBody: 'הכניסה לבילדר תיסגר תוך חצי דקה.',
  confirmBuilderBodyVia: (domain: string) => `הכתובת עדיין תוכל להיכנס לבילדר דרך ${at(domain)}.`,
  confirmManageTitle: (who: string) => `לכבות את מרכז הניהול של ${who}?`,
  confirmManageBody: 'הגישה לכל הסוכנים במרכז הניהול תיסגר מיד.',
  confirmRemoveTitle: (who: string) => `להסיר את ${who} מהצוות?`,
  confirmRemoveBody: 'הגישה לבילדר ולכל הסוכנים במרכז הניהול תיסגר.',
  keepsAgents: 'ההרשאות לסוכנים מסוימים נשארות.',
  turnOff: 'כיבוי',
  removeConfirm: 'הסרה',

  // Adding
  fEmail: 'מייל',
  emailPlaceholder: 'name@company.com',
  emailTitle: 'כתובת של אדם אחד: ארגונית או Gmail',
  emailMissing: 'צריך למלא כתובת מייל',
  nothingChosen: 'צריך לבחור לפחות הרשאה אחת',
  addConfirm: 'הוספה',
};
