/**
 * Which tabs the Data Chat welcome screen shows, and under which tab each tile
 * sits — one place, used by the screen itself (ChatWelcome) and by the admin
 * page that turns today's screen into editable tabs, so the two can never
 * disagree about where a tile is.
 *
 * Two modes:
 * - A client with its own tabs (`chatCategories`, task #127): those tabs, in
 *   their order; each tile names its tab.
 * - Otherwise the four built-in "worlds" (task #121) — sales & profitability,
 *   inventory, customers & clubs, general — with each tile's world read from
 *   its own words unless it names one.
 */
import { translations } from '../../i18n/translations';
import {
  localizedCategoryTitle,
  type ChatCategory,
  type QuickQuestion,
  type QuickQuestionWorld,
} from '../../types/agent';

export const WORLDS: QuickQuestionWorld[] = ['sales', 'inventory', 'customers', 'general'];

// Checked in this order; the first match wins. Financial statements come
// first because "profit and loss" would otherwise read as a sales question,
// and stock before sales because "sales vs stock" is an inventory question.
const WORLD_WORDS: [QuickQuestionWorld, RegExp][] = [
  ['general', /רווח והפסד|מאזן|תזרים|הוצאות תפעול|profit (&|and) loss|p&l|balance sheet|cash ?flow|operating cost/],
  ['customers', /לקוח|מועדון|נטיש|customer|club|member|churn|loyal/],
  ['inventory', /מלאי(?![םת])|הזמנות דחופות|הזמנות רכש|העבר|רכש|חוסר|איטי|ספק|stock|inventor|reorder|transfer|purchas|slow|supplier|shortage/],
  ['sales', /מכיר|נמכר|רווח|הכנס|סל |מבצע|קופון|סניפ|השוואה|sales|sell|revenue|profit|margin|basket|promotion|coupon|branch|store|year over year|ytd|top products/],
];

/** Every wording the tile has — English and Hebrew alike — so the world does not depend on the UI language. */
function tileWords(q: QuickQuestion): string {
  const parts = [q.text, q.question];
  for (const loc of Object.values(q.i18n ?? {})) parts.push(loc?.text, loc?.question);
  for (const key of [q.textKey, q.questionKey]) {
    if (key) parts.push(translations.en[key], translations.he[key]);
  }
  return parts.filter(Boolean).join(' ').toLowerCase();
}

export function worldOf(q: QuickQuestion): QuickQuestionWorld {
  if (q.world) return q.world;
  const words = tileWords(q);
  return WORLD_WORDS.find(([, re]) => re.test(words))?.[0] ?? 'general';
}

export interface WelcomeTab {
  id: string;
  label: string;
}

/**
 * The tabs that have at least one tile, in order, and the tab of every tile
 * (same index as `questions`). A tile naming a tab the client no longer has
 * goes to the first tab rather than vanishing (the server prevents this; the
 * screen does not rely on it).
 */
export function welcomeTabs(
  questions: QuickQuestion[],
  categories: ChatCategory[],
  language: string,
  t: (key: string) => string,
): { tabs: WelcomeTab[]; tabOf: string[] } {
  if (categories.length) {
    const ids = new Set(categories.map(c => c.id));
    const tabOf = questions.map(q => (q.category && ids.has(q.category) ? q.category : categories[0].id));
    const tabs = categories
      .filter(c => tabOf.includes(c.id))
      .map(c => ({ id: c.id, label: localizedCategoryTitle(c, language) }));
    return { tabs, tabOf };
  }
  const tabOf: string[] = questions.map(worldOf);
  const tabs = WORLDS.filter(w => tabOf.includes(w)).map(w => ({ id: w, label: t(`intel.world.${w}`) }));
  return { tabs, tabOf };
}

/**
 * Today's screen as editable tabs (task #127): the worlds it shows now become
 * the client's own tabs, in the same order, with the same English and Hebrew
 * titles, and every tile goes under the tab it shows under now. Built-in
 * tiles (translation keys) become plain English + Hebrew text, so they can be
 * edited like any other. Nothing on the screen moves.
 */
export function startTabsFromScreen(questions: QuickQuestion[]): { quickQuestions: QuickQuestion[]; chatCategories: ChatCategory[] } {
  const worlds = questions.map(worldOf);
  const chatCategories: ChatCategory[] = WORLDS.filter(w => worlds.includes(w)).map(w => ({
    id: w,
    title: translations.en[`intel.world.${w}`],
    i18n: { he: { title: translations.he[`intel.world.${w}`] } },
  }));
  const quickQuestions = questions.map((q, i) => {
    const { textKey, questionKey } = q;
    // The keys and the world pin are replaced by plain text and the tab.
    const rest: QuickQuestion = { ...q };
    delete rest.textKey;
    delete rest.questionKey;
    delete rest.world;
    const en = {
      text: q.text || (textKey ? translations.en[textKey] : '') || '',
      question: q.question || (questionKey ? translations.en[questionKey] : '') || '',
    };
    const heText = q.i18n?.he?.text || (textKey ? translations.he[textKey] : '');
    const heQuestion = q.i18n?.he?.question || (questionKey ? translations.he[questionKey] : '');
    return {
      ...rest,
      ...en,
      category: worlds[i],
      ...(heText && heQuestion ? { i18n: { ...q.i18n, he: { ...q.i18n?.he, text: heText, question: heQuestion } } } : {}),
    };
  });
  return { quickQuestions, chatCategories };
}
