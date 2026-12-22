import type { AgentConfig } from '../types';

const BASE_URL = import.meta.env.VITE_API_URL || 'https://aspect-agent-server-1018338671074.europe-west1.run.app';

/**
 * עידן 2000 (Idan 2000) — toy store chain, main sales model (task #130).
 *
 * The quick questions are only ones the data answers: sales, items, stores,
 * suppliers, margin, basket and time of day. The items file has no categories,
 * so there is no category question.
 */
export const idan2000Config: AgentConfig = {
  agentName: 'Idan2000',
  displayName: 'Idan 2000 Intelligence',
  storagePrefix: 'idan2000_',
  baseURL: BASE_URL,

  pageTitle: 'עידן 2000 - Business Intelligence',
  favicon: '/img/idan2000-logo.svg',
  metaDescription: 'AI-powered business intelligence for עידן 2000 — sales, items, stores and suppliers.',

  logo: {
    src: '/img/idan2000-logo.svg',
    alt: 'Idan 2000 Logo',
  },
  headerTitle: 'עידן 2000',
  headerSubtitle: 'AI-powered business intelligence',
  welcomeIcon: '/img/idan2000-logo.svg',
  welcomeTitle: 'Welcome to Idan 2000 BI',
  welcomeMessage: 'Ask me about sales, items, stores and suppliers.',
  inputPlaceholder: 'Ask about your business...',
  welcomeSubheading: 'שאלו אותי על מכירות, רווח, פריטים, סניפים וספקים.',

  quickQuestions: [
    { icon: '💰', textKey: 'quick.idan2000.revenue.text',   questionKey: 'quick.idan2000.revenue.question' },
    { icon: '🧸', textKey: 'quick.idan2000.topItems.text',  questionKey: 'quick.idan2000.topItems.question' },
    { icon: '🏪', textKey: 'quick.idan2000.topStores.text', questionKey: 'quick.idan2000.topStores.question' },
    { icon: '🚚', textKey: 'quick.idan2000.suppliers.text', questionKey: 'quick.idan2000.suppliers.question', world: 'sales' },
    { icon: '📈', textKey: 'quick.idan2000.monthly.text',   questionKey: 'quick.idan2000.monthly.question' },
    { icon: '🛒', textKey: 'quick.idan2000.basket.text',    questionKey: 'quick.idan2000.basket.question' },
    { icon: '🕒', textKey: 'quick.idan2000.hours.text',     questionKey: 'quick.idan2000.hours.question' },
    { icon: '↩️', textKey: 'quick.idan2000.returns.text',   questionKey: 'quick.idan2000.returns.question' },
  ],

  thinkingSteps: [
    [
      'Understanding your business question',
      'Accessing Idan 2000 data',
      'Analyzing metrics and trends',
      'Preparing insights',
    ],
    [
      'Processing your query',
      'Running SQL against the Idan 2000 database',
      'Calculating key metrics',
      'Crafting your report',
    ],
    [
      'Evaluating your request',
      'Gathering sales and store data',
      'Formulating recommendations',
      'Preparing actionable insights',
    ],
  ],

  features: {
    hasLogoUpload: false,
    hasFileUpload: false,
    hasChatHistory: true,
    showDataStatus: true,
    hideQuickQuestionsInUI: true,
  },

  themeClass: 'theme-idan2000',

  database: {
    schema: 'idan2000',
    enableQueryLogging: true,
  },
};
