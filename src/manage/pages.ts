/**
 * The management center's page registry (task #985). The side menu and the
 * routes are both built from this list — a new page is one entry here plus
 * its component. No placeholders: an entry is a real page. Every page
 * exists in every scope (all agents / one agent).
 */

import type { ComponentType } from 'react';
import { CustomerProblemsPage } from './pages/CustomerProblemsPage/CustomerProblemsPage';
import { ConversationsPage } from './pages/ConversationsPage/ConversationsPage';
import { UsersPage } from './pages/UsersPage/UsersPage';
import { GatePage, GATE_MENU_LABEL, IconGate } from './pages/GatePage';
import { FieldsPage } from './pages/FieldsPage/FieldsPage';
import { FIELDS_MENU_LABEL } from './pages/FieldsPage/fieldsCopy';
import { IconAlert, IconChat, IconFields, IconUsers } from './icons';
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
}

export const MANAGE_PAGES: ManagePageDef[] = [
  { path: 'customer-problems', label: COPY.problemsMenu, Icon: IconAlert, Component: CustomerProblemsPage },
  { path: 'conversations', label: COPY.conversationsMenu, Icon: IconChat, Component: ConversationsPage },
  { path: 'users', label: COPY.usersMenu, Icon: IconUsers, Component: UsersPage },
  { path: 'fields', label: FIELDS_MENU_LABEL, Icon: IconFields, Component: FieldsPage },
  { path: 'gate', label: GATE_MENU_LABEL, Icon: IconGate, Component: GatePage },
];
