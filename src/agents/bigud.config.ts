import type { AgentConfig } from '../types';

const BASE_URL = import.meta.env.VITE_API_URL || 'https://aspect-agent-server-1018338671074.europe-west1.run.app';

/**
 * ביגוד — clothing retail chain, main sales model (task #118).
 *
 * The quick questions are only ones the data answers: sales, items, stores,
 * the store category (ClassTemp), margin, returns, club share and stock. The
 * club and finance models are separate agents, later.
 */
export const bigudConfig: AgentConfig = {
  agentName: 'Bigud',
  displayName: 'Bigud Intelligence',
  storagePrefix: 'bigud_',
  baseURL: BASE_URL,

  pageTitle: 'ביגוד - Business Intelligence',
  favicon: '/img/bigud-logo.svg',
  metaDescription: 'AI-powered business intelligence for ביגוד — sales, items, stores, categories and stock.',

  logo: {
    src: '/img/bigud-logo.svg',
    alt: 'Bigud Logo',
  },
  headerTitle: 'ביגוד',
  headerSubtitle: 'AI-powered business intelligence',
  welcomeIcon: '/img/bigud-logo.svg',
  welcomeTitle: 'Welcome to Bigud BI',
  welcomeMessage: 'Ask me about sales, items, stores, categories and stock.',
  inputPlaceholder: 'Ask about your business...',

  quickQuestions: [
    { icon: '💰', textKey: 'quick.bigud.revenue.text',    questionKey: 'quick.bigud.revenue.question' },
    { icon: '👕', textKey: 'quick.bigud.topItems.text',   questionKey: 'quick.bigud.topItems.question' },
    { icon: '🏪', textKey: 'quick.bigud.topStores.text',  questionKey: 'quick.bigud.topStores.question' },
    { icon: '🗂️', textKey: 'quick.bigud.categories.text', questionKey: 'quick.bigud.categories.question' },
    { icon: '📈', textKey: 'quick.bigud.monthly.text',    questionKey: 'quick.bigud.monthly.question' },
    { icon: '🛒', textKey: 'quick.bigud.basket.text',     questionKey: 'quick.bigud.basket.question' },
    { icon: '👥', textKey: 'quick.bigud.club.text',       questionKey: 'quick.bigud.club.question' },
    { icon: '↩️', textKey: 'quick.bigud.returns.text',    questionKey: 'quick.bigud.returns.question' },
  ],

  thinkingSteps: [
    [
      'Understanding your business question',
      'Accessing Bigud data',
      'Analyzing metrics and trends',
      'Preparing insights',
    ],
    [
      'Processing your query',
      'Running SQL against the Bigud database',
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

  themeClass: 'theme-bigud',

  database: {
    schema: 'bigud',
    enableQueryLogging: true,
  },
};
