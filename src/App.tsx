import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { PageLoader } from './components/common/PageLoader';
import { lazy, Suspense } from 'react';
import { AspectManagementConceptPage, AboutShlomiPage, AgentChatPage, AgentLoginPage, AICompliancePage, AspectArchDiagramPage, AspectAgentsHomePage, AspectAllAgentsPage, ArchitecturePage, AspectBattleCardPage, AspectMarketingSalesPage, AspectPage, AspectLandingPage, AspectPlatformLandingPage, AspectPlatformSalesPage, BankingOnboarderPage, BankingOnboarderV2Page, BylinePage, ChainArchitecturePage, CompassPage, CrewBuilderMockupPage, DemoPage, ForemanPage, FreedaPage, FreedaNextPage, FreedaLegacyFlowPage, HomePage, HowWeBuildPage, InfrastructurePage, EnterpriseReadinessPage, LybiArchitecturePage, LybiTechnologyPage, LybiBankingDeckPage, LybiDecisionResearchPage, IPDisclosurePage, KBvsTriggeredPage, KostaHandoffPage, LLMGuidePage, LybiBrainPage, LybiKnowledgePage, LybiCostPage, LybiInstallPage, LybiSupportPage, LybiBankJerusalemEstimatePage, StaticPageRedirect, KBPage, DashboardPage, NotFoundPage, OneZeroPage, OneZeroDashboardPage, OneZeroLandingPage, PitchDeckPage, TeamPlanPage, ZolstockPurchasingSpecPage, ZolstockPurchasingClientPage, SuperAdminUsersPage, TaskBoardPage, TechBacklogPage, TiktokPage, Zer4UPage, NewDeliPage, TheStockPage, HyperToyPage, AgentChatWidgetPage, ZolStockPage, SuperHistPage, BigudPage, Idan2000Page, TevaNaotPage, RealEstateLayout, RealEstateBoardPage, RealEstateBriefPage, RealEstateReportsPage, RealEstateMarketPage, WeAreYourAIPage, WeAreYourAIVisualPage } from './pages';

// Builder lives in its own subtree — lazy so end-user routes don't pay for it.
const BuilderPage = lazy(() => import('./pages/BuilderPage').then(m => ({ default: m.BuilderPage })));

// Our own task board — separate tool, separate database (aspect_tasks_db).
// Lazy so the agent-chat routes don't download it.
const AspectTaskBoard = lazy(() => import('./taskboard/components/TaskBoardRoute/TaskBoardRoute').then(m => ({ default: m.TaskBoardRoute })));
// Shlomi's management center (/tasks/center) — tasks in work + the call agenda.
const ManagementCenter = lazy(() => import('./components/tasks/ManagementCenter').then(m => ({ default: m.ManagementCenter })));
// The meeting's action items, shared with Noa and Hila to comment on (/tasks/actions).
const ActionItemsPage = lazy(() => import('./components/tasks/ManagementCenter').then(m => ({ default: m.ActionItemsPage })));
const BuilderHomePage = lazy(() => import('./pages/BuilderHomePage').then(m => ({ default: m.BuilderHomePage })));
// Customer-facing Live chat — its own subtree, lazy-loaded.
const LiveChatPage = lazy(() => import('./pages/LiveChatPage').then(m => ({ default: m.LiveChatPage })));
// Aspect Management (task #115): Itzik's internal tool, its own subtree.
const ManagementRoute = lazy(() => import('./aspect-management/ManagementRoute').then(m => ({ default: m.ManagementRoute })));
const Management2Route = lazy(() => import('./aspect-management-2/Management2Route').then(m => ({ default: m.Management2Route })));
// Live Brain mockup — standalone demo of the configurable brain panel + setup.
const LiveBrainMockPage = lazy(() => import('./pages/LiveBrainMockPage').then(m => ({ default: m.LiveBrainMockPage })));
const CustomerChatPage = lazy(() => import('./pages/CustomerChatPage').then(m => ({ default: m.CustomerChatPage })));
// On-site embed demo (Lybi mock site + agent widget iframe).
const EmbedPage = lazy(() => import('./pages/EmbedPage').then(m => ({ default: m.EmbedPage })));
// Aspect BI — standalone BI tool over customer data schemas. Lazy so agent
// routes don't pay for the charting code.
const BIPage = lazy(() => import('./pages/BIPage').then(m => ({ default: m.BIPage })));

// Aspect Intelligence — proactive AI-investigation insights product, separate
// from Aspect BI. Lazy for the same reason (own chart/rendering code).
const IntelligencePage = lazy(() => import('./pages/IntelligencePage').then(m => ({ default: m.IntelligencePage })));
const IntelligenceHomePage = lazy(() => import('./pages/IntelligenceHomePage').then(m => ({ default: m.IntelligenceHomePage })));

// Lybi HQ — our internal company brain. Its own subtree under src/hq/, lazy so
// no customer-facing route ever downloads it. Never a product surface.
const HQApp = lazy(() => import('./hq/HQApp').then(m => ({ default: m.HQApp })));
// Management center for non-technical users (task #985) — /lybi/manage, /lybi/manage/<slug>,
// /lybi/manage/all. Its own subtree under src/manage/, lazy like HQ.
const ManageApp = lazy(() => import('./manage/ManageApp').then(m => ({ default: m.ManageApp })));
// pgvector proof of concept — the agent's KB searched in Pinecone and pgvector side by side.
const PgvectorPocPage = lazy(() => import('./pages/PgvectorPocPage').then(m => ({ default: m.PgvectorPocPage })));

/** Old /manage/... links → /lybi/manage/..., same rest of path, query and hash. */
function ManageLegacyRedirect() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={legacyManageRedirect(pathname, search, hash)} replace />;
}

const ZER4U_MAINTENANCE = false;

function Zer4UMaintenancePage() {
  return (
    <div style={{
      height: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: '#fafafa', fontFamily: 'sans-serif', textAlign: 'center', gap: 16,
    }}>
      <img src="/img/zer4u-logo.png" alt="Zer4U" style={{ width: 72, opacity: 0.85 }} />
      <h2 style={{ color: '#333', margin: 0, fontSize: 22 }}>המערכת בתחזוקה זמנית</h2>
      <p style={{ color: '#888', margin: 0, fontSize: 15 }}>אנא חזרו מאוחר יותר</p>
    </div>
  );
}

function MaybeDashboard() {
  const { agent } = useParams<{ agent: string }>();
  if (ZER4U_MAINTENANCE && agent === 'zer4u') return <Zer4UMaintenancePage />;
  return <DashboardPage />;
}
import { intelligenceAdminPath } from './components/dashboard/IntelligenceAdmin';
import { legacyManageRedirect } from './manage/links';
import { useTaskBoard, useQuickBug } from './hooks';
import { TaskBoardModal } from './components/tasks/TaskBoardModal/TaskBoardModal';
import { QuickBugModal } from './components/tasks/QuickBugModal/QuickBugModal';
import { WhatsNewPopup } from './components/tasks/WhatsNewPopup/WhatsNewPopup';
import { createTask } from './services/taskService';
import type { CreateTaskData } from './types/task';
import './styles/global.css';

// Routes restricted to authenticated end users — admin/dev tooling
// (task board, quick bug, debug shortcut) must not be accessible.
function isRestrictedRoute(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'aspect' && parts[1] === 'management') return true;
  return parts.length >= 2 && (parts[1] === 'login' || parts[1] === 'chat');
}

// Lybi Builder V2 pages (/builder, /:agent/builder/*) — the only place What's New
// announces itself. Elsewhere it opens only from the task board's button.
function isBuilderRoute(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean);
  return parts[0] === 'builder' || parts[1] === 'builder';
}

// Inner component that has access to router context
function AppContent() {
  const location = useLocation();
  const restricted = isRestrictedRoute(location.pathname);
  const onBuilderPage = isBuilderRoute(location.pathname);
  const { isOpen: isTaskBoardOpen, closeModal: closeTaskBoard, openInDraftsMode, clearDraftsMode } = useTaskBoard({ disabled: restricted });
  const { isOpen: isQuickBugOpen, closeModal: closeQuickBug } = useQuickBug({ disabled: restricted });

  // Extract domain from URL path (e.g., /freeda -> freeda, /aspect -> aspect)
  const pathParts = location.pathname.split('/').filter(Boolean);
  const currentDomain = pathParts[0] || 'general';

  // Get current conversation URL
  const conversationUrl = window.location.href;

  const handleQuickBugSubmit = async (data: CreateTaskData) => {
    await createTask(data);
  };

  return (
    <>
      {/* Global Task Board Modal - hidden on restricted (logged-in user) routes */}
      {!restricted && (
        <TaskBoardModal isOpen={isTaskBoardOpen} onClose={closeTaskBoard} openInDraftsMode={openInDraftsMode} onDraftsModeAcknowledged={clearDraftsMode} />
      )}

      {/* Quick Bug Modal - hidden on restricted routes */}
      {!restricted && (
        <QuickBugModal
          isOpen={isQuickBugOpen}
          onClose={closeQuickBug}
          onSubmit={handleQuickBugSubmit}
          currentDomain={currentDomain}
          conversationUrl={conversationUrl}
        />
      )}

      {/* What's New — announces itself only on Builder V2 pages; elsewhere only the task board's button opens it */}
      {!restricted && <WhatsNewPopup auto={onBuilderPage} />}

      <Routes>
        {/* Home page - redirect to /lybi on lybi.ai domain, otherwise show agent selection */}
        <Route path="/" element={
          window.location.hostname === 'lybi.ai' || window.location.hostname === 'www.lybi.ai'
            ? <StaticPageRedirect file="/lybi-site/index.html" url="/lybi" />
            : <HomePage />
        } />

        {/* Aspect data agents hub — dedicated link for Itzik, lists only the BI agents */}
        <Route path="/aspect/agents" element={<AspectAgentsHomePage />} />
        {/* Every agent on the platform — Shlomi's private overview, linked from nowhere */}
        <Route path="/aspect/all" element={<AspectAllAgentsPage />} />

        {/* Landing Pages - Marketing */}
        <Route path="/aspect-platform" element={<AspectPlatformLandingPage />} />
        <Route path="/aspect-platform/sales" element={<AspectPlatformSalesPage />} />
        <Route path="/aspect-marketing" element={<AspectBattleCardPage />} />
        <Route path="/aspect-marketing-sales" element={<AspectMarketingSalesPage />} />
        <Route path="/aspect/ai" element={<AspectLandingPage />} />
        <Route path="/aspect/architecture" element={<ArchitecturePage />} />
        <Route path="/aspect/system" element={<AspectArchDiagramPage />} />
        <Route path="/aspect/ai-compliance" element={<AICompliancePage />} />
        <Route path="/aspect/ip-disclosure" element={<IPDisclosurePage />} />
        <Route path="/aspect/handoff" element={<KostaHandoffPage />} />
        <Route path="/aspect/pitch" element={<PitchDeckPage />} />
        {/* The six-beat narrative deck: "we are your AI, anything you ask for gets built".
            Story only, no metrics — the investor pitch. */}
        {/* Otto v2 lives inside the Intelligence shell at
            /:datasetId/intelligence/apps/new — the standalone demo-data
            builder route is gone with the v1 architecture. A stale link
            lands on the shelf, which resolves it. See the
            /intelligence/:datasetId/builder redirect further down, grouped
            with the rest of the old-prefix redirects (task #75). */}
        <Route path="/aspect/investors-pitch" element={<WeAreYourAIPage />} />
        {/* Same deck with generated artwork — a capability demo for marketing,
            deliberately NOT the pitch itself. See the page header. */}
        <Route path="/aspect/investors-pitch-visual" element={<WeAreYourAIVisualPage />} />
        <Route path="/aspect/plan" element={<TeamPlanPage />} />
        {/* Zol Stock smart-replenishment spec — English engineering brief + its Hebrew customer companion. */}
        {/* Aspect Management — the concept document Itzik reads and marks up. */}
        <Route path="/aspect/management-looks" element={<AspectManagementConceptPage />} />
        {/* Aspect Management itself. Hebrew only, tied to no customer. Under
            /aspect/ like every Aspect page: the client is shared with Lybi. */}
        <Route
          path="/aspect/management/*"
          element={
            <Suspense fallback={null}>
              <ManagementRoute />
            </Suspense>
          }
        />
        {/* Aspect Management 2 — Itzik's own management platform (aspect-management-2/). */}
        <Route
          path="/aspect/management-2/*"
          element={
            <Suspense fallback={null}>
              <Management2Route />
            </Suspense>
          }
        />
        <Route path="/aspect/zolstock-purchasing" element={<ZolstockPurchasingSpecPage />} />
        <Route path="/aspect/zolstock-purchasing-he" element={<ZolstockPurchasingClientPage />} />
        <Route path="/lybi/llm-guide" element={<LLMGuidePage />} />
        <Route path="/lybi/how-we-build" element={<HowWeBuildPage />} />
        <Route path="/lybi/brain" element={<LybiBrainPage />} />
        <Route path="/lybi/chain" element={<ChainArchitecturePage />} />
        <Route path="/lybi/crew-builder" element={<CrewBuilderMockupPage />} />
        <Route path="/lybi/kb-vs-triggered" element={<KBvsTriggeredPage />} />
        <Route path="/lybi/infrastructure" element={<InfrastructurePage />} />
        <Route path="/lybi/readiness" element={<EnterpriseReadinessPage />} />
        <Route path="/lybi/architecture" element={<LybiArchitecturePage />} />
        <Route path="/lybi/technology" element={<LybiTechnologyPage />} />
        <Route path="/lybi/knowledge" element={<LybiKnowledgePage />} />
        <Route path="/lybi/banking-deck" element={<LybiBankingDeckPage />} />
        <Route path="/lybi/decision-research" element={<LybiDecisionResearchPage />} />
        <Route path="/lybi/cost" element={<LybiCostPage />} />
        <Route path="/lybi/installation" element={<LybiInstallPage />} />
        <Route path="/lybi/support" element={<LybiSupportPage />} />
        <Route path="/lybi/bank-jerusalem" element={<LybiBankJerusalemEstimatePage />} />
        <Route path="/lybi/backlog" element={<TechBacklogPage />} />

        {/* Lybi HQ — internal only. Must sit above the /lybi/* splat below,
            which would otherwise swallow it into the landing page. */}
        <Route path="/lybi/hq/*" element={<HQApp />} />
        {/* The old top-level path, so existing links and bookmarks still land. */}
        <Route path="/hq/*" element={<Navigate to="/lybi/hq" replace />} />
        <Route path="/lybi/about/shlomi" element={<AboutShlomiPage />} />
        <Route path="/lybi/freeda-legacy" element={<FreedaLegacyFlowPage />} />
        {/* Explicit so the `/lybi/*` splat below doesn't shadow the Live chat. */}
        <Route
          path="/lybi/live"
          element={
            <Suspense fallback={<PageLoader />}>
              <LiveChatPage />
            </Suspense>
          }
        />
        <Route
          path="/lybi/live/c/:convId"
          element={
            <Suspense fallback={<PageLoader />}>
              <LiveChatPage />
            </Suspense>
          }
        />
        <Route
          path="/lybi/embed"
          element={
            <Suspense fallback={<PageLoader />}>
              <EmbedPage />
            </Suspense>
          }
        />
        {/* Live Brain mockup (standalone demo — not wired to a live agent). */}
        <Route
          path="/lybi/brain-mock"
          element={
            <Suspense fallback={<PageLoader />}>
              <LiveBrainMockPage />
            </Suspense>
          }
        />
        {/* Generic agent-aware authenticated chat (e.g. /lybi/login, /lybi/chat).
            Supported agents are defined in src/agents/agentRegistry.ts. */}
        <Route path="/:agent/login" element={<AgentLoginPage />} />
        <Route path="/:agent/chat" element={<AgentChatPage />} />
        <Route path="/:agent/chat/conversations/:conversationId" element={<AgentChatPage />} />
        {/* Customer-facing Live chat (V2 active runtime). */}
        <Route
          path="/:agent/live"
          element={
            <Suspense fallback={<PageLoader />}>
              <LiveChatPage />
            </Suspense>
          }
        />
        {/* Login-gated restricted customer chat (V2) — the link sent to
            business/test users. NOT /:agent/chat: that's the V1 flow. */}
        <Route
          path="/:agent/go"
          element={
            <Suspense fallback={<PageLoader />}>
              <CustomerChatPage />
            </Suspense>
          }
        />
        <Route
          path="/:agent/go/c/:convId"
          element={
            <Suspense fallback={<PageLoader />}>
              <CustomerChatPage />
            </Suspense>
          }
        />
        <Route
          path="/:agent/live/c/:convId"
          element={
            <Suspense fallback={<PageLoader />}>
              <LiveChatPage />
            </Suspense>
          }
        />
        <Route
          path="/:agent/embed"
          element={
            <Suspense fallback={<PageLoader />}>
              <EmbedPage />
            </Suspense>
          }
        />
        <Route
          path="/:agent/brain-mock"
          element={
            <Suspense fallback={<PageLoader />}>
              <LiveBrainMockPage />
            </Suspense>
          }
        />
        <Route
          path="/:agent/pgvector-poc"
          element={
            <Suspense fallback={<PageLoader />}>
              <PgvectorPocPage />
            </Suspense>
          }
        />
        <Route
          path="/builder"
          element={
            <Suspense fallback={<div style={{ padding: 40 }}>Loading builder…</div>}>
              <BuilderHomePage />
            </Suspense>
          }
        />
        <Route
          path="/:agent/builder/*"
          element={
            <Suspense fallback={<div style={{ padding: 40 }}>Loading builder…</div>}>
              <BuilderPage />
            </Suspense>
          }
        />
        {/* The public Lybi site — static pages in public/lybi-site/, see StaticPageRedirect.
            The old React landing's sub-pages point at their equivalents in the new site. */}
        <Route path="/lybi" element={<StaticPageRedirect file="/lybi-site/index.html" />} />
        <Route path="/lybi/team" element={<StaticPageRedirect file="/lybi-site/team/index.html" />} />
        <Route path="/lybi/immersive" element={<StaticPageRedirect file="/lybi-site/immersive/index.html" />} />
        <Route path="/lybi/why-lybi" element={<StaticPageRedirect file="/lybi-site/why-lybi/index.html" />} />
        <Route path="/lybi/about" element={<Navigate to={{ pathname: '/lybi', hash: '#/company' }} replace />} />
        <Route path="/lybi/*" element={<Navigate to="/lybi" replace />} />

        {/* Main agent routes with optional conversation ID */}
        <Route path="/aspect" element={<AspectPage />} />
        <Route path="/aspect/conversations/:conversationId" element={<AspectPage />} />
        <Route path="/banking" element={<BankingOnboarderPage />} />
        <Route path="/banking/conversations/:conversationId" element={<BankingOnboarderPage />} />
        <Route path="/banking-v2" element={<BankingOnboarderV2Page />} />
        <Route path="/banking-v2/conversations/:conversationId" element={<BankingOnboarderV2Page />} />
        <Route path="/byline" element={<BylinePage />} />
        <Route path="/byline/conversations/:conversationId" element={<BylinePage />} />
        <Route path="/foreman" element={<ForemanPage />} />
        <Route path="/foreman/conversations/:conversationId" element={<ForemanPage />} />
        <Route path="/freeda" element={<FreedaPage />} />
        <Route path="/freeda/conversations/:conversationId" element={<FreedaPage />} />
        <Route path="/freedanext" element={<FreedaNextPage />} />
        <Route path="/freedanext/conversations/:conversationId" element={<FreedaNextPage />} />
        <Route path="/compass" element={<CompassPage />} />
        <Route path="/compass/conversations/:conversationId" element={<CompassPage />} />
        <Route path="/tiktok" element={<TiktokPage />} />
        <Route path="/tiktok/conversations/:conversationId" element={<TiktokPage />} />
        <Route path="/zer4u" element={ZER4U_MAINTENANCE ? <Zer4UMaintenancePage /> : <Zer4UPage />} />
        <Route path="/zer4u/conversations/:conversationId" element={ZER4U_MAINTENANCE ? <Zer4UMaintenancePage /> : <Zer4UPage />} />
        <Route path="/newdeli" element={<NewDeliPage />} />
        <Route path="/newdeli/conversations/:conversationId" element={<NewDeliPage />} />
        <Route path="/thestock" element={<TheStockPage />} />
        <Route path="/thestock/conversations/:conversationId" element={<TheStockPage />} />
        <Route path="/hypertoy" element={<HyperToyPage />} />
        <Route path="/hypertoy/conversations/:conversationId" element={<HyperToyPage />} />
        {/* Compact chat for the Aspect Intelligence floating widget iframe — same
            conversation/history as the agent's own full page, no header/sidebar
            chrome. Generic over :agent so any dataset's Intelligence chat can use it. */}
        <Route path="/:agent/chat-widget" element={<AgentChatWidgetPage />} />
        <Route path="/:agent/chat-widget/conversations/:conversationId" element={<AgentChatWidgetPage />} />
        <Route path="/zolstock" element={<ZolStockPage />} />
        <Route path="/zolstock/conversations/:conversationId" element={<ZolStockPage />} />
        <Route path="/superhist" element={<SuperHistPage />} />
        <Route path="/superhist/conversations/:conversationId" element={<SuperHistPage />} />
        <Route path="/bigud" element={<BigudPage />} />
        <Route path="/bigud/conversations/:conversationId" element={<BigudPage />} />
        <Route path="/idan2000" element={<Idan2000Page />} />
        <Route path="/idan2000/conversations/:conversationId" element={<Idan2000Page />} />
        <Route path="/tevanaot" element={<TevaNaotPage />} />
        <Route path="/tevanaot/conversations/:conversationId" element={<TevaNaotPage />} />
        {/* Real-estate developer demo: the brief and the live board, the chat as a modal over both. */}
        <Route path="/aspect/realestate" element={<RealEstateLayout />}>
          <Route index element={<RealEstateBriefPage />} />
          <Route path="board" element={<RealEstateBoardPage />} />
          <Route path="market" element={<RealEstateMarketPage />} />
          <Route path="reports" element={<RealEstateReportsPage />} />
          <Route path="reports/:reportId" element={<RealEstateReportsPage />} />
        </Route>
        {/* The demo's first links were under /realestate. */}
        <Route path="/realestate" element={<Navigate to="/aspect/realestate" replace />} />
        <Route path="/realestate/brief" element={<Navigate to="/aspect/realestate" replace />} />
        <Route path="/realestate/board" element={<Navigate to="/aspect/realestate/board" replace />} />
        <Route path="/realestate/conversations/:conversationId" element={<Navigate to="/aspect/realestate" replace />} />

        {/* ONE ZERO - Aspect demo for digital bank churn */}
        <Route path="/aspect/onezero" element={<OneZeroLandingPage />} />
        <Route path="/aspect/onezero/dashboard" element={<OneZeroDashboardPage />} />
        <Route path="/aspect/onezero/chat" element={<OneZeroPage />} />
        <Route path="/aspect/onezero/chat/conversations/:conversationId" element={<OneZeroPage />} />

        {/* Aspect BI - standalone BI tool (independent of the agent system) */}
        <Route
          path="/bi"
          element={
            <Suspense fallback={<div style={{ padding: 40 }}>Loading BI…</div>}>
              <BIPage />
            </Suspense>
          }
        />
        <Route
          path="/bi/:datasetId"
          element={
            <Suspense fallback={<div style={{ padding: 40 }}>Loading BI…</div>}>
              <BIPage />
            </Suspense>
          }
        />

        {/* Aspect Intelligence - proactive AI-investigation insights (separate from Aspect BI) */}
        <Route
          path="/intelligence"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligenceHomePage />
            </Suspense>
          }
        />
        {/* Canonical pattern (task #75): every customer surface is
            /<customer>/<section>, matching /:agent/admin and /:agent/chat —
            /intelligence/:datasetId used to put the section first, the one
            inconsistent one of the three. New routes below; the old prefix
            becomes a redirect (IntelligenceLegacyRedirect, further down)
            rather than disappearing, since /intelligence/zolstock is a live
            share-preview link (see firebase.json + inject-share-pages.cjs)
            besides whatever else is bookmarked. */}
        <Route
          path="/:datasetId/intelligence"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        <Route
          path="/:datasetId/intelligence/insight/:insightId"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        <Route
          path="/:datasetId/intelligence/reports"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        <Route
          path="/:datasetId/intelligence/reports/history"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        <Route
          path="/:datasetId/intelligence/chat"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        {/* Report center (the old Home) — Home is Data Chat since 2026-09-28. */}
        <Route
          path="/:datasetId/intelligence/center"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        {/* Smart Replenishment's client surface. The route always exists; the
            page and its nav item only appear when the module is enabled and
            ready for this dataset (see IntelligenceShell). */}
        <Route
          path="/:datasetId/intelligence/apps"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        <Route
          path="/:datasetId/intelligence/apps/:appId"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />
        {/* Customer-facing settings (task #69) — currently just the Data Chat
            prepared questions. Own route (not a modal over Home) for the same
            reason Reports/Apps are: linkable, and the shell's nav/back button
            behave like every other section instead of a one-off. */}
        <Route
          path="/:datasetId/intelligence/settings"
          element={
            <Suspense fallback={<PageLoader />}>
              <IntelligencePage />
            </Suspense>
          }
        />

        {/* The old /intelligence/:datasetId/purchasing and .../builder
            addresses redirect straight to their new-prefix destination
            rather than bouncing through the generic legacy redirect below —
            same reasoning PurchasingRedirect/BuilderRedirect always had, just
            targeting the new canonical path now. Must stay declared (React
            Router ranks a static segment above the wildcard splat below
            regardless of declaration order, but being explicit here matches
            how the rest of this file reads). */}
        <Route
          path="/intelligence/:datasetId/purchasing"
          element={<PurchasingRedirect />}
        />
        <Route
          path="/intelligence/:datasetId/builder"
          element={<BuilderRedirect />}
        />
        {/* Everything else under the old prefix — bare, insight, reports,
            reports/history, chat, apps, apps/:appId, settings — redirects to
            the same suffix under the new prefix, query string included. */}
        <Route
          path="/intelligence/:datasetId/*"
          element={<IntelligenceLegacyRedirect />}
        />

        {/* Task Board - standalone full page */}
        {/* Our own board, as an Aspect Module: it renders only where a
            super-admin has switched it on. /tasks below is the original board
            and is untouched — a different tool against a different database. */}
        <Route path="/:agent/taskboard" element={<AspectTaskBoard />} />
        <Route path="/tasks" element={<TaskBoardPage />} />
        {/* Shlomi's management center: tasks in work + the call agenda (static path wins over :taskId) */}
        <Route
          path="/tasks/center"
          element={
            <Suspense fallback={<PageLoader />}>
              <ManagementCenter />
            </Suspense>
          }
        />
        {/* The meeting's action items — the page Noa and Hila comment on (static path wins over :taskId) */}
        <Route
          path="/tasks/actions"
          element={
            <Suspense fallback={<PageLoader />}>
              <ActionItemsPage />
            </Suspense>
          }
        />
        <Route path="/tasks/:taskId" element={<TaskBoardPage />} />

        {/* Management center for non-technical users (task #985): Google
            sign-in; /lybi/manage lands on "all" (every-agent grant) or the
            person's first agent. Old /manage/... links redirect there. */}
        <Route path="/manage/*" element={<ManageLegacyRedirect />} />
        <Route
          path="/lybi/manage"
          element={
            <Suspense fallback={<PageLoader />}>
              <ManageApp />
            </Suspense>
          }
        />
        <Route
          path="/lybi/manage/:agentSlug/*"
          element={
            <Suspense fallback={<PageLoader />}>
              <ManageApp />
            </Suspense>
          }
        />

        {/* Hidden super-admin users page (code-gated; sees all tenants) */}
        <Route path="/users/*" element={<SuperAdminUsersPage />} />

        {/* The old standalone Aspect Intelligence admin — now part of each
            client's own admin (see IntelligenceAdminRedirect). */}
        <Route path="/intelligence/admin/*" element={<IntelligenceAdminRedirect />} />

        {/* Dashboard routes */}
        <Route path="/:agent/dashboard/*" element={<MaybeDashboard />} />
        <Route path="/:agent/admin/*" element={<MaybeDashboard />} />

        {/* Knowledge Base routes */}
        <Route path="/kb/:agent" element={<KBPage />} />

        {/* Demo Mockup routes */}
        <Route path="/demo" element={<DemoPage />} />
        <Route path="/demo/:id" element={<DemoPage />} />
        <Route path="/demo/:id/edit" element={<DemoPage />} />
        <Route path="/demo/:id/embed" element={<DemoPage />} />

        {/* Legacy URL redirects */}
        <Route path="/aspect.html" element={<Navigate to="/aspect" replace />} />
        <Route path="/freeda.html" element={<Navigate to="/freeda" replace />} />
        <Route path="/kb.html" element={<Navigate to="/kb/freeda" replace />} />

        {/* 404 */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}

/**
 * /intelligence/:datasetId/purchasing -> /:datasetId/intelligence/apps/replenishment
 *
 * The screen moved onto the Apps shelf and was renamed Procurement. The old
 * address stays alive because it is in browser histories and in at least one
 * link that was shared with the client, and a dead URL would read as the
 * feature having been withdrawn rather than moved. Target updated to the new
 * canonical prefix (task #75) so this doesn't bounce through a second redirect.
 */
function PurchasingRedirect() {
  const { datasetId } = useParams<{ datasetId: string }>();
  return <Navigate to={`/${datasetId}/intelligence/apps/replenishment`} replace />;
}

/** v1 Otto's standalone route → the in-shell builder, new canonical prefix. */
function BuilderRedirect() {
  const { datasetId } = useParams<{ datasetId: string }>();
  return <Navigate to={`/${datasetId}/intelligence/apps/new`} replace />;
}

/**
 * Every other /intelligence/:datasetId/* address (bare, insight, reports,
 * reports/history, chat, apps, apps/:appId, settings) -> the same suffix
 * under /:datasetId/intelligence (task #75 — one url pattern per customer,
 * matching /:agent/admin and /:agent/chat). Query string carried over: the
 * zolstock share-preview link (firebase.json + inject-share-pages.cjs) opens
 * fine either way, since crawlers only ever read the static HTML and never
 * run this redirect.
 */
function IntelligenceLegacyRedirect() {
  const params = useParams();
  const location = useLocation();
  const rest = params['*'];
  return <Navigate to={`/${params.datasetId}/intelligence${rest ? `/${rest}` : ''}${location.search}`} replace />;
}

/**
 * /intelligence/admin/:datasetId/:subPage -> /:datasetId/admin/intelligence/:subPage
 * /intelligence/admin                     -> the cross-client overview
 *
 * The Intelligence admin moved into each client's own admin. Dataset ids are
 * agent slugs, so the dataset part maps straight across. The bare overview
 * isn't any one client's, so it lands on the internal Aspect admin, whose
 * Platform group holds it.
 */
function IntelligenceAdminRedirect() {
  const rest = useParams()['*'] ?? '';
  const [datasetId, subPage] = rest.split('/').filter(Boolean);
  if (!datasetId) return <Navigate to="/aspect/admin/intelligence-overview" replace />;
  return <Navigate to={intelligenceAdminPath(datasetId, subPage)} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
