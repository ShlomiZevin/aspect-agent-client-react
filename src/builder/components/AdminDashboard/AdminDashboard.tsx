/**
 * AdminDashboard — the V1 agent admin/dashboard, ported into the V2
 * builder as a full-screen view at `/:agent/builder/admin`.
 *
 * UX: the admin is a sibling of the builder shell (not nested in its
 * three-panel layout), so it gets the full viewport — the builder's
 * left rail effectively *swaps* to the admin menu, and "← Back to
 * builder" swaps it back. The preview-chat panel is intentionally gone
 * here: admin pages (user tables, billing, usage) want the width.
 *
 * The V1 dashboard pages are already fully prop-driven — they take
 * `(agentName, baseURL)` with no static `AgentConfig`/`AgentProvider`
 * dependency. Porting is just wiring: feed them the builder agent's
 * slug (== the runtime `agents.urlSlug`, how V2 runtime data is keyed)
 * and the shared `getBaseURL()`. No static registry — works for any
 * agent built in the V2 builder. See docs/guides/ADMIN_V2.md.
 *
 *   URL routing (nested under the `admin/*` splat in BuilderApp)
 *     /<agent>/builder/admin                 → redirect to feedback
 *     /<agent>/builder/admin/feedback
 *     /<agent>/builder/admin/users           (+ /:userId drill-down)
 *     /<agent>/builder/admin/conversations
 *     /<agent>/builder/admin/load-tests      (task #902)
 *     /<agent>/builder/admin/errors          (task #903)
 *     /<agent>/builder/admin/usage          (task #953, UsageTab)
 *     /<agent>/builder/admin/billing        → the management center's "חיוב בפועל" (#1068)
 *     /<agent>/builder/admin/settings
 */

import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useBuilder } from '../../state/BuilderContext';
import { countNewErrors, deleteAgentUser, ERRORS_CHANGED_EVENT } from '../../state/builderApi';
import { getBaseURL } from '../../../services/api';
import { scopePath } from '../../../manage/links';
import { FeedbackPage } from '../../../components/dashboard/FeedbackPage';
import { UsersPage } from '../../../components/dashboard/UsersPage';
import { SettingsPage } from '../../../components/dashboard/SettingsPage';
import { TestRunnerPage } from '../../../components/dashboard/TestRunnerPage';
import { ConversationsTab } from './ConversationsTab';
import { SimulationsTab } from './SimulationsTab';
import { ErrorsTab } from './ErrorsTab';
import { ProtectionTab } from './ProtectionTab';
import { LoadTestsTab } from './LoadTestsTab';
import { TriggersTab } from './TriggersTab';
import { LiveDataTab } from './LiveDataTab';
import { KBWorkbench } from './KBWorkbench';
import { UsageTab } from './UsageTab';
import styles from './AdminDashboard.module.css';

/**
 * Users → "view conversations" drill-down, V2-native. The V1
 * UserConversationsPage keys off `conversation.externalId` (a string),
 * which V2 builder conversations don't have (they're numeric `id`) — so
 * it crashed. This reuses the V2 ConversationsTab scoped to one owner.
 */
function UserConversationsDrilldown({ agentSlug, basePath }: { agentSlug: string; basePath: string }) {
  const { userId } = useParams<{ userId: string }>();
  const idNum = userId ? Number(userId) : undefined;
  return (
    <ConversationsTab
      agentSlug={agentSlug}
      userId={idNum}
      backHref={`${basePath}/users`}
    />
  );
}

interface NavItem {
  /** Relative path under the admin splat (e.g. 'feedback'). */
  to: string;
  icon: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: 'feedback',      icon: '💬', label: 'Feedback' },
  { to: 'users',         icon: '👥', label: 'Users' },
  { to: 'conversations', icon: '🗨️', label: 'Conversations' },
  { to: 'simulations',   icon: '🎭', label: 'Simulations' },
  { to: 'load-tests',    icon: '⏱️', label: 'Load tests' },
  { to: 'errors',        icon: '⚠️', label: 'Errors' },
  { to: 'data-protection', icon: '🛡', label: 'Data protection' },
  { to: 'triggers',      icon: '🌙', label: 'Triggers' },
  { to: 'live-data',     icon: '📡', label: 'Live data' },
  { to: 'knowledge-base', icon: '📚', label: 'Knowledge Base' },
  { to: 'usage',         icon: '📊', label: 'LLM Usage' },
  { to: 'billing',       icon: '💳', label: 'Billing' },
  { to: 'test-runner',   icon: '🧪', label: 'Test Runner' },
  { to: 'settings',      icon: '⚙',  label: 'Settings' },
];

const ERRORS_POLL_MS = 60_000;

/**
 * How many of the agent's error groups are new (task #903) — the small
 * count on the Errors menu item. Re-read every minute, on every page
 * change inside Admin, and right after a status is set.
 */
function useNewErrorCount(slug: string | undefined): number {
  const [count, setCount] = useState(0);
  const { pathname } = useLocation();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), ERRORS_POLL_MS);
    const onChanged = () => setTick(n => n + 1);
    window.addEventListener(ERRORS_CHANGED_EVENT, onChanged);
    return () => { clearInterval(t); window.removeEventListener(ERRORS_CHANGED_EVENT, onChanged); };
  }, []);
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    countNewErrors({ agentSlug: slug })
      .then(n => { if (!cancelled) setCount(n); })
      .catch(() => { /* the count is a nicety; the tab itself shows errors */ });
    return () => { cancelled = true; };
  }, [slug, pathname, tick]);
  return count;
}

export function AdminDashboard() {
  const { doc, selection } = useBuilder();
  // Mirror the Sidebar's agent resolution — selection-aware, with a
  // fallback to the first agent for the very first render.
  const agent = doc.agents.find(a => a.id === selection.agentId) ?? doc.agents[0];
  const newErrors = useNewErrorCount(agent?.slug);

  if (!agent) {
    return <div className={styles.bootEmpty}>No agent loaded.</div>;
  }

  // The builder slug IS the runtime agent key (agents.urlSlug). V2
  // runtime data (conversations, feedback, usage) is keyed off it.
  const slug = agent.slug;
  const baseURL = getBaseURL();
  const basePath = `/${slug}/builder/admin`;

  return (
    <div className={styles.root}>
      {/* ── Left rail: the swapped-in admin menu ─────────────── */}
      <aside className={styles.rail}>
        <div className={styles.railHeader}>
          <div className={styles.railTitle}>📊 Admin</div>
          <div className={styles.railAgent}>{agent.name}</div>
        </div>

        <nav className={styles.nav}>
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `${styles.navItem} ${isActive ? styles.navItemActive : ''}`
              }
            >
              <span className={styles.navIcon} aria-hidden>{item.icon}</span>
              <span>{item.label}</span>
              {item.to === 'errors' && newErrors > 0 && (
                <span className={styles.navCount} title={`${newErrors} new error${newErrors === 1 ? '' : 's'}`}>
                  {newErrors > 99 ? '99+' : newErrors}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className={styles.railFooter}>
          <NavLink to={`/${slug}/builder`} className={styles.backLink}>
            ← Back to builder
          </NavLink>
        </div>
      </aside>

      {/* ── Main: the routed admin page (full width) ─────────── */}
      <main className={styles.main}>
        <Routes>
          <Route index element={<Navigate to="feedback" replace />} />
          <Route
            path="feedback"
            element={<FeedbackPage agentName={slug} baseURL={baseURL} />}
          />
          <Route
            path="users"
            element={
              // defaultTenant = slug so "Add user" creates users under
              // THIS agent's tenant — that's what /api/auth/login matches
              // when a customer signs into /:agent/chat. List scoping
              // still comes from agentName (it takes precedence).
              <UsersPage
                baseURL={baseURL}
                agentName={slug}
                defaultTenant={slug}
                basePath={basePath}
                removeUser={userId => deleteAgentUser({ agentSlug: slug, userId })}
              />
            }
          />
          <Route
            path="users/:userId"
            element={<UserConversationsDrilldown agentSlug={slug} basePath={basePath} />}
          />
          <Route
            path="conversations"
            element={<ConversationsTab agentSlug={slug} />}
          />
          <Route
            path="simulations"
            element={<SimulationsTab agentSlug={slug} />}
          />
          <Route
            path="load-tests"
            element={<LoadTestsTab agentSlug={slug} />}
          />
          <Route
            path="errors"
            element={<ErrorsTab agentSlug={slug} />}
          />
          <Route
            path="data-protection"
            /* Blocks + "blocked by mistake" reports (task #986 P3). */
            element={<ProtectionTab agent={agent} />}
          />
          <Route
            path="triggers"
            element={<TriggersTab agentSlug={slug} />}
          />
          <Route
            path="live-data"
            /* Live data runs (#1058): log + the text each wrote. */
            element={<LiveDataTab agentSlug={slug} />}
          />
          <Route
            path="knowledge-base"
            element={<KBWorkbench agentSlug={slug} agentId={agent.id} />}
          />
          <Route
            path="usage"
            /* Builder-only screen (task #953): every model call by crew,
               add-on, interaction and conversation. The Aspect BI
               dashboard keeps the shared LLMUsagePage. */
            element={<UsageTab agentSlug={slug} agentName={agent.name} />}
          />
          <Route
            path="billing"
            /* Real spend moved to the management center (#1068): the
               providers' own bills next to our estimate, for all of Lybi.
               The old screen read the organization with the model key
               and never worked; the Aspect dashboard keeps its own. */
            element={<Navigate to={scopePath('all', 'billing')} replace />}
          />
          <Route
            path="test-runner"
            element={<TestRunnerPage baseURL={baseURL} agentName={slug} />}
          />
          <Route
            path="settings"
            element={<SettingsPage baseURL={baseURL} agentName={slug} />}
          />
          {/* Unknown sub-path → back to feedback. */}
          <Route path="*" element={<Navigate to="feedback" replace />} />
        </Routes>
      </main>
    </div>
  );
}
