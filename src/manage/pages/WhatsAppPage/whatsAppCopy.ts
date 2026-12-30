/**
 * The words of the WhatsApp page (#1037) — which agent answers each of the
 * environment's WhatsApp numbers. Hebrew, gender-neutral and impersonal
 * (several people read it — never "אתה"). The warning before taking a number
 * from an agent is the SERVER's (whatsappWebhook/numbers.js warningFor) and is
 * shown as is; nothing here re-words it.
 */

import { ManageApiError } from '../../../services/manageService';
import { COPY } from '../../copy';

export const WA_MENU_LABEL = 'WhatsApp';

/** A phone number kept left to right inside a Hebrew line (LRI … PDI). */
export const ltr = (s: string) => `⁦${s}⁩`;

type Tone = 'ok' | 'warn' | 'bad' | 'neutral';

/** Meta's number status → a short word. CONNECTED is the only "active" one. */
const STATUS: Record<string, string> = {
  CONNECTED: 'פעיל',
  PENDING: 'ממתין',
  DISCONNECTED: 'לא פעיל',
  OFFLINE: 'לא פעיל',
  UNVERIFIED: 'לא מאומת',
  FLAGGED: 'מסומן',
  RESTRICTED: 'מוגבל',
  RATE_LIMITED: 'מוגבל',
  BANNED: 'חסום',
  MIGRATED: 'הועבר',
  DELETED: 'נמחק',
  UNKNOWN: 'לא ידוע',
};

/** Meta's quality rating → a small pill (UNKNOWN / none → no pill). */
const QUALITY: Record<string, { text: string; tone: Tone }> = {
  GREEN: { text: 'איכות גבוהה', tone: 'ok' },
  YELLOW: { text: 'איכות בינונית', tone: 'warn' },
  RED: { text: 'איכות נמוכה', tone: 'bad' },
};

export function statusPill(status: string | null): { text: string; tone: Tone; tip: string } | null {
  if (!status) return null;
  const word = STATUS[status];
  return {
    text: word || 'אחר',
    tone: status === 'CONNECTED' ? 'ok' : 'neutral',
    tip: `המצב ב-Meta: ${status}`,
  };
}

export function qualityPill(quality: string | null): { text: string; tone: Tone; tip: string } | null {
  const q = quality ? QUALITY[quality] : null;
  return q ? { ...q, tip: 'דירוג האיכות של המספר ב-Meta' } : null;
}

export const WA = {
  title: WA_MENU_LABEL,
  titleTip: 'איזה סוכן עונה בכל אחד ממספרי הוואטסאפ של הסביבה',
  sub: 'מי עונה בכל מספר',

  notReady: 'וואטסאפ עוד לא פעיל בסביבה הזו',
  notConfigured: 'וואטסאפ עוד לא מוגדר בסביבה הזו',
  metaError: 'לא ניתן לקרוא כרגע מ-Meta',
  noNumbers: 'אין עדיין מספרים בחשבון הוואטסאפ של הסביבה',

  // A number and who answers it
  numbersLabel: 'המספרים ומי עונה בהם',
  autoReply: 'רק מענה אוטומטי',
  autoReplyTip: 'אין סוכן במספר הזה. הודעות נענות בתשובה האוטומטית',
  change: 'החלפה',
  connect: 'חיבור',
  changeTip: 'בחירת הסוכן שעונה במספר הזה',
  archived: 'בארכיון',
  archivedTip: 'הסוכן בארכיון ולא עונה. המספר שולח את התשובה האוטומטית',
  connectedTip: (when: string, by: string | null) => `חובר ${when}${by ? ` · ${by}` : ''}`,
  wireOn: 'סוכן עונה במספר הזה',
  wireOff: 'אין סוכן. מענה אוטומטי בלבד',

  // Picking the agent
  pickTitle: 'מי עונה במספר?',
  pickLegend: 'הסוכן שעונה',
  none: 'ללא סוכן — מענה אוטומטי',
  nowTag: 'עונה עכשיו',
  save: 'שמירה',

  // Confirming (the server asked first)
  switchTitle: 'להעביר את המספר?',
  disconnectTitle: 'לנתק את המספר?',
  answersToday: (number: string, agent: string) => `המספר ${number} עונה היום דרך ${agent}.`,
  whatNow: 'מה יקרה עכשיו',
  yesSwitch: 'כן, להעביר',
  yesDisconnect: 'כן, לנתק',
  keep: 'להשאיר כמו עכשיו',

  // After a change
  savedAgent: (number: string, agent: string) => `המספר ${number} עונה עכשיו דרך ${agent}`,
  savedNone: (number: string) => `המספר ${number} עבר למענה אוטומטי`,

  // History
  historyTitle: 'היסטוריית חיבורים',
  noChanges: 'עוד אין שינויים',
  kind: {
    connected: 'חובר סוכן',
    switched: 'הוחלף סוכן',
    disconnected: 'נותק סוכן',
    agentDeleted: 'נותק (הסוכן נמחק)',
  },
  via: {
    manage: 'דרך מרכז הניהול',
    mcp: 'דרך MCP',
    'agent-deleted': 'הסוכן נמחק',
  } as Record<string, string>,
  viaOther: (via: string) => `דרך ${via}`,
  noOne: '—',

  // Our team's phones (#1077) — only they may send the reset command
  teamTitle: 'מספרי הצוות',
  teamTip: (command: string) => `רק מהמספרים האלה ההודעה ${command} פותחת שיחה חדשה עם הסוכן. מכל מספר אחר זו הודעה רגילה, והסוכן לא יודע עליה.`,
  teamNone: 'עוד אין מספרים',
  teamEdit: 'עריכה',
  teamEditTitle: 'מספרי הצוות',
  teamField: 'מספר בכל שורה',
  teamOwners: 'של מי המספר',
  teamNobody: 'לא משויך',
  teamPlaceholder: '+972 50-123-4567',
  teamBad: (p: string) => `זה לא נראה כמו מספר טלפון: ${p}`,
  teamRefused: 'אחד המספרים לא נראה כמו מספר טלפון, או שיש יותר מ-50 מספרים',
  teamSaved: 'מספרי הצוות נשמרו',
  teamChanged: (when: string, who: string | null) => `עודכן ${when}${who ? ` · ${who}` : ''}`,

  // A customer silent for over a day (#1094) — Meta allows only an approved template then
  awayTitle: 'כשהלקוח לא כתב יותר מיממה',
  awayTip: 'אחרי 24 שעות בלי הודעה מהלקוח, Meta מאפשרת לשלוח רק תבנית מאושרת. במקום הודעת הטריגר תישלח אחת התבניות שנבחרו (בסבב), פעם אחת עד שהלקוח יכתוב שוב.',
  awayNone: 'לא נבחרו תבניות. לא יישלח כלום',
  awayEdit: 'עריכה',
  awayEditTitle: 'תבניות כשהלקוח לא כתב יותר מיממה',
  awayNoTemplates: 'אין עדיין תבניות בחשבון הוואטסאפ',
  awayNeedsParams: 'יש בתבנית משתנים או מדיה, ולכן אי אפשר לבחור אותה',
  awayOnlyApproved: 'רק תבנית מאושרת נשלחת',
  awaySaved: 'התבניות נשמרו',
  awayMetaError: 'לא ניתן לקרוא את התבניות מ-Meta כרגע',
  awayRefused: 'אחת התבניות לא זמינה לבחירה. אפשר לרענן ולנסות שוב.',

  // A customer's phone answered by its own agent on a number (#1092)
  phonesTitle: 'ניתוב לפי מספר הלקוח',
  phonesTip: 'מספר לקוח שמותאם לסוכן נענה בסוכן הזה. כל מספר אחר נענה בסוכן של המספר. כשמספר עובר לסוכן אחר, ההודעה הבאה ממנו פותחת שיחה עם הסוכן החדש.',
  phonesOthers: 'כל מספר אחר',
  phonesAdd: 'הוספת התאמה',
  phonesNone: 'אין התאמות',
  phoneChange: 'החלפת סוכן',
  phoneRemove: 'הסרת ההתאמה',
  phoneArchivedTip: 'הסוכן בארכיון, ולכן הסוכן של המספר עונה',
  phoneChangedTip: (when: string, by: string | null) => `עודכן ${when}${by ? ` · ${by}` : ''}`,
  phoneAddTitle: 'התאמת מספר לסוכן',
  phoneEditTitle: 'איזה סוכן עונה למספר?',
  phoneField: 'מספר טלפון',
  phoneAgentLegend: 'איזה סוכן עונה?',
  numberAgentTag: 'הסוכן של המספר',
  phoneNext: 'ההודעה הבאה מהמספר תפתח שיחה עם הסוכן שנבחר',
  phoneBad: 'זה לא נראה כמו מספר טלפון',
  phoneTooMany: 'אפשר עד 500 התאמות במספר',
  phoneSaved: (phone: string, agent: string) => `${phone} נענה עכשיו בסוכן ${agent}`,
  phoneRemoveTitle: 'להסיר את ההתאמה?',
  phoneRemoveBody: (phone: string, agent: string | null) => (agent
    ? `${phone} יחזור לסוכן של המספר, ${agent}. ההודעה הבאה ממנו תפתח שיחה איתו.`
    : `${phone} יחזור למענה האוטומטי של המספר.`),
  phoneRemoveYes: 'כן, להסיר',
  phoneRemoved: (phone: string) => `ההתאמה של ${phone} הוסרה`,
  phonesNotReady: 'ניתוב לפי מספר הלקוח עוד לא פעיל בסביבה הזו',
};

/** "972501234567" → "+972 50-123-4567" for an Israeli mobile, else "+<digits>" (left to right in a Hebrew line). */
export function customerPhone(digits: string): string {
  const il = /^972(5\d)(\d{3})(\d{4})$/.exec(digits);
  return ltr(il ? `+972 ${il[1]}-${il[2]}-${il[3]}` : `+${digits}`);
}

/** Meta's template status → a small pill. */
const TEMPLATE_STATUS: Record<string, { text: string; tone: Tone }> = {
  APPROVED: { text: 'מאושרת', tone: 'ok' },
  PENDING: { text: 'ממתינה לאישור', tone: 'warn' },
  IN_APPEAL: { text: 'בערעור', tone: 'warn' },
  PAUSED: { text: 'מושהית', tone: 'warn' },
  REJECTED: { text: 'נדחתה', tone: 'bad' },
  DISABLED: { text: 'מושבתת', tone: 'bad' },
  MISSING: { text: 'נמחקה ב-Meta', tone: 'bad' },
};

export function templatePill(status: string | null, rejectedReason?: string | null): { text: string; tone: Tone; tip: string } | null {
  if (!status) return null;
  const s = TEMPLATE_STATUS[status] || { text: 'אחר', tone: 'neutral' as Tone };
  return { ...s, tip: `הסטטוס ב-Meta: ${status}${rejectedReason ? ` (${rejectedReason})` : ''}` };
}

/** A phone as the server keeps it (whatsappWebhook/team.js normalizePhone); null when it can't be one. */
export function phoneDigits(raw: string): string | null {
  let d = raw.replace(/\D/g, '');
  if (/^0\d{8,9}$/.test(d)) d = `972${d.slice(1)}`;
  if (d.startsWith('00')) d = d.slice(2);
  return /^\d{8,15}$/.test(d) ? d : null;
}

/** "972501234567" → "+972 501234567" (left to right in a Hebrew line). */
export const teamPhone = (digits: string) => ltr(`+${digits.slice(0, 3)} ${digits.slice(3)}`);

/** "Lybi (+972 55-988-0607)" · "+972 55-988-0607" — a number as a sentence names it. */
export function numberName(name: string | null, phone: string | null, id: string): string {
  const p = phone ? ltr(phone) : ltr(id);
  return name ? `${name} (${p})` : p;
}

/** A refused change → one Hebrew line. */
export function waErrorText(err: unknown): string {
  if (!(err instanceof ManageApiError)) return COPY.actionFailed;
  switch (err.code) {
    case 'meta_unreachable': return 'לא ניתן לבדוק את המספר מול Meta כרגע. אפשר לנסות שוב.';
    case 'number_not_found': return 'המספר הזה לא נמצא בחשבון הוואטסאפ של הסביבה.';
    case 'agent_not_found': return 'הסוכן לא נמצא.';
    case 'agent_archived': return 'הסוכן בארכיון ולא יכול לענות בוואטסאפ.';
    case 'whatsapp_numbers_missing': return WA.notReady;
    case 'whatsapp_phones_missing': return WA.phonesNotReady;
    case 'bad_phone': return WA.phoneBad;
    case 'whatsapp_not_configured': return WA.notConfigured;
    case 'template_not_found':
    case 'template_ambiguous':
    case 'template_needs_params':
    case 'too_many': return WA.awayRefused;
    default: return COPY.actionFailed;
  }
}

/** The page cannot load at all. */
export function waLoadText(err: unknown): string {
  if (err instanceof ManageApiError && err.code === 'whatsapp_numbers_missing') return WA.notReady;
  if (err instanceof ManageApiError && err.code === 'whatsapp_not_configured') return WA.notConfigured;
  return COPY.loadFailed;
}
