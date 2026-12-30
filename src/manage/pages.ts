/**
 * The management center's page registry (task #985). The side menu and the
 * routes are both built from this list — a new page is one entry here plus
 * its component. No placeholders: an entry is a real page. Every page
 * exists in every scope (all agents / one agent). An `allOnly` page is
 * only for an every-agent grant: the side menu and the routes skip it for
 * anyone else (`pagesFor`), and its API refuses them too.
 */

import type { ComponentType } from 'react';
import { CustomerProblemsPage } from './pages/CustomerProblemsPage/CustomerProblemsPage';
import { ConversationsPage } from './pages/ConversationsPage/ConversationsPage';
import { AgentsPage } from './pages/AgentsPage/AgentsPage';
import { AGENTS_COPY } from './pages/AgentsPage/agentsCopy';
import { UsersPage } from './pages/UsersPage/UsersPage';
import { GatePage, GATE_MENU_LABEL, IconGate } from './pages/GatePage';
import { TeamPage } from './pages/TeamPage/TeamPage';
import { TEAM_COPY } from './pages/TeamPage/teamCopy';
import { ErrorCenterPage } from './pages/ErrorCenterPage/ErrorCenterPage';
import { ERROR_CENTER_COPY } from './pages/ErrorCenterPage/errorCenterCopy';
import { RetentionPage } from './pages/RetentionPage/RetentionPage';
import { RETENTION_MENU_LABEL } from './pages/RetentionPage/retentionCopy';
import { LiveDataPage } from './pages/LiveDataPage/LiveDataPage';
import { LIVE_MENU_LABEL } from './pages/LiveDataPage/liveDataCopy';
import { LIVE_DATA_PATH } from './pages/LiveDataPage/liveState';
import { WhatsAppPage } from './pages/WhatsAppPage/WhatsAppPage';
import { WA_MENU_LABEL } from './pages/WhatsAppPage/whatsAppCopy';
import { ModelUsagePage } from './pages/ModelUsagePage/ModelUsagePage';
import { USAGE_MENU_LABEL } from './pages/ModelUsagePage/modelUsageCopy';
import { BillingPage } from './pages/BillingPage/BillingPage';
import { BILLING_MENU_LABEL } from './pages/BillingPage/billingCopy';
import { IconAgent, IconAlert, IconBars, IconBell, IconReceipt, IconChat, IconHourglass, IconLive, IconTeam, IconUsers, IconWhatsApp } from './icons';
import { COPY } from './copy';
import type { ManageMe } from '../types/manage';

export interface ManagePageProps {
  /** 'agent' = /lybi/manage/<slug> · 'all' = /lybi/manage/all (every-agent grant only). */
  scope: 'agent' | 'all';
  /** The agent of a per-agent page; null on "all". */
  agentSlug: string | null;
  /** Who is signed in — `me.all` = the Lybi team (sees the Builder links). */
  me: ManageMe;
}

export interface ManagePageDef {
  /** Path under /lybi/manage/<scope>/ */
  path: string;
  label: string;
  Icon: ComponentType<{ size?: number }>;
  Component: ComponentType<ManagePageProps>;
  /** Only for an every-agent grant (me.all) — hidden from the menu and the routes otherwise. */
  allOnly?: boolean;
}

/** The page a person lands on, wherever it is in the menu (#1118: the home screen is still an open decision). */
export const LANDING_PATH = 'customer-problems';

/** Field setup ("הגדרת שדות") is not here (#1118): for now it is managed in the Builder only. */
export const MANAGE_PAGES: ManagePageDef[] = [
  { path: 'conversations', label: COPY.conversationsMenu, Icon: IconChat, Component: ConversationsPage },
  { path: LANDING_PATH, label: COPY.problemsMenu, Icon: IconAlert, Component: CustomerProblemsPage },
  { path: 'agents', label: AGENTS_COPY.menu, Icon: IconAgent, Component: AgentsPage, allOnly: true },
  { path: 'users', label: COPY.usersMenu, Icon: IconUsers, Component: UsersPage },
  { path: 'gate', label: GATE_MENU_LABEL, Icon: IconGate, Component: GatePage },
  { path: LIVE_DATA_PATH, label: LIVE_MENU_LABEL, Icon: IconLive, Component: LiveDataPage },
  { path: 'retention', label: RETENTION_MENU_LABEL, Icon: IconHourglass, Component: RetentionPage },
  { path: 'model-usage', label: USAGE_MENU_LABEL, Icon: IconBars, Component: ModelUsagePage },
  { path: 'billing', label: BILLING_MENU_LABEL, Icon: IconReceipt, Component: BillingPage, allOnly: true },
  { path: 'whatsapp', label: WA_MENU_LABEL, Icon: IconWhatsApp, Component: WhatsAppPage, allOnly: true },
  { path: 'team', label: TEAM_COPY.menu, Icon: IconTeam, Component: TeamPage, allOnly: true },
  { path: 'error-center', label: ERROR_CENTER_COPY.menu, Icon: IconBell, Component: ErrorCenterPage, allOnly: true },
];

/** The pages this person may open — the menu and the routes. */
export function pagesFor(me: ManageMe): ManagePageDef[] {
  return MANAGE_PAGES.filter(p => !p.allOnly || me.all);
}
