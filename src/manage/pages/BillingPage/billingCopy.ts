/** The words of "חיוב בפועל" (#1068 / #964). */

export const BILLING_MENU_LABEL = 'חיוב בפועל';

export const B = {
  title: 'חיוב בפועל',
  scope: 'OpenAI ו-Anthropic',
  thisMonth: 'החודש',
  // Tiles
  actual: 'חיוב בפועל',
  actualTip: 'ממערכות החיוב של OpenAI ו-Anthropic: כל החשבון של Lybi, כל המפתחות והסביבות',
  actualNote: (n: number) => (n === 2 ? 'משני הספקים' : n === 1 ? 'מספק אחד' : 'אין חיבור לספקים'),
  estimate: 'ההערכה שלנו',
  estimateTip: 'כל קריאה למודל בסביבה הזו × מחיר המחירון. בלי הנחות מטמון',
  estimateNote: 'לפי ספירת הקריאות',
  gap: 'פער',
  gapTip: 'חיוב בפועל פחות ההערכה שלנו, רק אצל ספקים שהחיוב שלהם התקבל',
  utcTip: 'ימים לפי שעון UTC, כמו בחשבון של הספקים',
  // Providers
  byProvider: 'לפי ספק',
  colProvider: 'ספק',
  colActual: 'חיוב בפועל',
  colEstimate: 'ההערכה שלנו',
  colGap: 'פער',
  colStatus: 'חיבור',
  statusOk: 'מחובר',
  statusNotConfigured: 'אין מפתח ניהול',
  statusRefused: 'הספק סירב למפתח',
  statusError: 'הספק לא ענה',
  notConfiguredTip: (env: string) => `חסר מפתח הניהול של הארגון (${env}) בהגדרות השרת`,
  vertexTip: (usd: string, n: number) => `לא כולל ${n.toLocaleString('he-IL')} קריאות דרך Google Vertex (${usd}) — Google מחייבת עליהן`,
  unpricedTip: (n: number) => (n === 1 ? 'קריאה אחת בלי מחיר ידוע, לא בהערכה' : `${n.toLocaleString('he-IL')} קריאות בלי מחיר ידוע, לא בהערכה`),
  // Days
  byDay: 'לפי יום',
  showChart: 'גרף',
  showTable: 'טבלה',
  colDay: 'יום',
  // Models
  byModel: 'לפי מודל',
  colModel: 'מודל',
  // Keys
  byKey: 'לפי מפתח',
  colKey: 'מפתח',
  colProviderTokens: 'טוקנים אצל הספק',
  colOurTokens: 'טוקנים אצלנו',
  thisEnvironment: 'הסביבה הזו',
  thisEnvironmentTip: 'המפתח שהשרת הזה שולח איתו את הקריאות',
  unnamedKey: 'מפתח בלי שם',
  noKeyCost: 'Anthropic לא מפרטת עלות לפי מפתח',
  tokensTip: (i: number, o: number, c: number) =>
    `${i.toLocaleString('he-IL')} קלט (מתוכם ${c.toLocaleString('he-IL')} מהמטמון) · ${o.toLocaleString('he-IL')} פלט`,
  ourTokensTip: (i: number, o: number) => `${i.toLocaleString('he-IL')} קלט · ${o.toLocaleString('he-IL')} פלט`,
  empty: 'אין נתונים לתקופה הזו.',
  emptyKeys: 'אין שימוש במפתחות בתקופה הזו.',
  failed: 'לא הצלחנו לטעון את החיוב. אפשר לנסות שוב בעוד רגע.',
  loading: 'קוראים מהספקים…',
};
