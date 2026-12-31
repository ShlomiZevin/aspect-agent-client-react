/**
 * BuilderApp — the root composition.
 *
 * Mounts a "does this agent exist?" gate BEFORE the BuilderProvider:
 * a typo'd `/foo/builder` URL used to silently bootstrap a phantom
 * project. Now it asks the user before creating anything.
 *
 * Importing './plugins' here triggers plugin registration as a side
 * effect (idempotent in practice — registry is module-scoped).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BuilderProvider, emptyProject } from './state/BuilderContext';
import { BRAIN_INSPECTOR_VISIBLE, BrainProvider } from './state/BrainContext';
import { BuilderLayout } from './components/BuilderLayout/BuilderLayout';
import { TopBar } from './components/TopBar/TopBar';
import { Sidebar } from './components/Sidebar/Sidebar';
import { Canvas } from './components/Canvas/Canvas';
import { PersonasScreen } from './components/PersonasScreen/PersonasScreen';
import { FieldsScreen } from './components/FieldsScreen/FieldsScreen';
import { TagsScreen } from './components/TagsScreen/TagsScreen';
import { ThinkingScreen } from './components/ThinkingScreen/ThinkingScreen';
import { PinnedFieldsScreen } from './components/PinnedFieldsScreen/PinnedFieldsScreen';
import { LiveBrainScreen } from './components/LiveBrainScreen/LiveBrainScreen';
import { ProfilerScreen } from './components/ProfilerScreen/ProfilerScreen';
import { TriggersScreen } from './components/TriggersScreen/TriggersScreen';
import { LiveDataScreen } from './components/LiveDataScreen/LiveDataScreen';
import { CrewMapScreen } from './components/CrewMapScreen/CrewMapScreen';
// Side-effect: register the built-in trigger types (Silence today).
import './triggers';
import { AdminDashboard } from './components/AdminDashboard/AdminDashboard';
import { TargetedKbPage } from './components/TargetedKbPage/TargetedKbPage';
import { BrainDockSlot, BrainFullscreenLayer } from './components/BrainPanel/BrainPanel';
import { ChatPanel } from './components/ChatPanel/ChatPanel';
import { ConfirmProvider } from './components/Confirm/Confirm';
import { SnippetCreatorProvider } from './components/Snippets/SnippetCreator';
import { useAutoSave } from './hooks/useAutoSave';
import { loadModelsFromServer } from './registry/providerModels';
import { bootstrapProject, fetchProject } from './state/builderApi';
import { useIdleLock } from './state/idleLock';
import type { ProjectDoc } from './types';
import gateStyles from './BuilderApp.module.css';

// Side effect: register all built-in plugins.
import './plugins';

const OWNER_KEY = 'builder:ownerUserId';

/**
 * Read or mint the builder's owner user id from localStorage.
 * Matches v1's "default dummy user" pattern — the server treats it
 * as the external id when creating the corresponding `users` row.
 */
function getOrCreateOwnerUserId(): string {
  try {
    const existing = localStorage.getItem(OWNER_KEY);
    if (existing && existing.length > 0) return existing;
    const next = `builder-owner-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    localStorage.setItem(OWNER_KEY, next);
    return next;
  } catch {
    // Private mode / unavailable storage — generate per-session.
    return `builder-owner-anon-${Date.now()}`;
  }
}

type GateState =
  | { kind: 'checking' }
  | { kind: 'loaded'; doc: ProjectDoc }
  | { kind: 'missing' }
  | { kind: 'creating' }
  | { kind: 'error'; message: string };

interface Props {
  agentSlug: string;
}

export function BuilderApp({ agentSlug }: Props) {
  const ownerUserId = useMemo(() => getOrCreateOwnerUserId(), []);
  // Warm the central models registry as early as possible. Hook
  // callers (ModelPicker etc.) will pick it up via subscribeModels.
  useEffect(() => { loadModelsFromServer(); }, []);

  const [gate, setGate] = useState<GateState>({ kind: 'checking' });
  // Idle lock (#1091): an hour with nothing done closes the agent screen.
  const idle = useIdleLock(agentSlug, gate.kind === 'loaded');

  // Load the project once, here — BuilderProvider receives the doc as
  // a prop so its render 1 is consistent (no placeholder swap mid-mount).
  useEffect(() => {
    let cancelled = false;
    setGate({ kind: 'checking' });
    fetchProject({ agentSlug, ownerUserId })
      .then(doc => {
        if (cancelled) return;
        setGate(doc ? { kind: 'loaded', doc } : { kind: 'missing' });
      })
      .catch(err => {
        if (cancelled) return;
        setGate({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
      });
    return () => { cancelled = true; };
  }, [agentSlug, ownerUserId]);

  const onCreate = useCallback(async () => {
    setGate({ kind: 'creating' });
    try {
      const proj = emptyProject(agentSlug);
      const agent = proj.agents[0];
      const crew = agent.crews[0];
      const doc = await bootstrapProject({
        ownerUserId,
        projectId:      proj.id,
        projectName:    proj.name,
        agentId:        agent.id,
        agentSlug:      agent.slug,
        agentVersionId: agent.versions[0].id,
        agentBody: {
          name:          agent.name,
          slug:          agent.slug,
          spec:          agent.spec,
          persona:       agent.persona,
          defaultCrewId: agent.defaultCrewId,
          fields:        agent.fields,
          domains:       agent.domains ?? [],
          parameters:    agent.parameters ?? [],
        },
        crewId:        crew.id,
        crewVersionId: crew.versions[0].id,
        crewBody: {
          name:        crew.name,
          description: crew.description,
          spec:        crew.spec,
          persona:     crew.persona,
          addons:      crew.addons,
          fields:      crew.fields,
        },
      });
      // Use the server's canonical response as the seed for the
      // provider — same path the load effect takes, no swap mid-mount.
      setGate({ kind: 'loaded', doc });
    } catch (err) {
      setGate({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, [agentSlug, ownerUserId]);

  if (gate.kind === 'checking') {
    return (
      <LoadingGate label="Looking up agent" slug={agentSlug} />
    );
  }
  if (gate.kind === 'missing') {
    return (
      <GateScreen>
        <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>This agent doesn’t exist yet</h2>
        <p style={{ margin: '0 0 18px', color: '#6b7280', fontSize: 13 }}>
          Create it now, or head back to your list.
        </p>
        <div className={gateStyles.gateSlug} style={{ marginBottom: 22 }}>
          {agentSlug}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
          <button type="button" onClick={onCreate} style={primaryBtn}>Create</button>
          <Link to="/builder" style={secondaryBtn}>Cancel</Link>
        </div>
      </GateScreen>
    );
  }
  if (gate.kind === 'creating') {
    return (
      <LoadingGate label="Creating agent" slug={agentSlug} accent />
    );
  }
  if (gate.kind === 'error') {
    return (
      <GateScreen>
        <h2 style={{ margin: '0 0 8px', color: '#dc2626', fontSize: 18 }}>Couldn’t load this agent</h2>
        <p style={{ margin: '0 0 18px', color: '#4b5563', fontSize: 13 }}>{gate.message}</p>
        <Link to="/builder" style={secondaryBtn}>Back to your agents</Link>
      </GateScreen>
    );
  }

  // Closed after an hour without activity (#1091): the agent screen is gone
  // (nothing on it can save), and it opens again only fresh from the server.
  if (idle.locked) {
    return (
      <GateScreen wide>
        <div data-idle-lock>
          <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>Closed after an hour without activity</h2>
          <p style={{ margin: '0 0 18px', color: '#6b7280', fontSize: 13 }}>
            So an old screen can’t save over newer settings. Changes that weren’t saved were not kept.
          </p>
          <div className={gateStyles.gateSlug} style={{ marginBottom: 22 }}>
            {agentSlug}
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button type="button" onClick={() => { void idle.reopen(); }} style={primaryBtn}>Open the agent again</button>
            <Link to="/builder" style={secondaryBtn}>Back to your agents</Link>
          </div>
        </div>
      </GateScreen>
    );
  }

  // gate.kind === 'loaded' — render the builder with the loaded doc.
  // The admin dashboard is a SIBLING of the builder shell (full
  // viewport, its own left-menu rail) rather than nested inside the
  // three-panel layout — so switching to `/admin` "swaps" the left
  // menu to admin and back. Both live under the same providers so the
  // admin can read the agent via `useBuilder()`.
  return (
    <BuilderProvider agentSlug={agentSlug} ownerUserId={ownerUserId} initialDoc={gate.doc}>
      <BrainProvider>
        <ConfirmProvider>
          <SnippetCreatorProvider>
            <Routes>
              <Route path="admin/*" element={<AdminDashboard />} />
              {/* Targeted KB, full screen (task #830) — sibling of the
                  shell like admin; the page mounts its own top bar. */}
              <Route path="targeted-kb/*" element={<TargetedKbPage />} />
              {/* Crew map (task #855): how a conversation can move between
                  crews, drawn from the agent's own rules. Full screen too. */}
              <Route path="crew-map" element={<CrewMapScreen />} />
              <Route path="*" element={<BuilderShell />} />
            </Routes>
          </SnippetCreatorProvider>
        </ConfirmProvider>
      </BrainProvider>
    </BuilderProvider>
  );
}

/**
 * Inner shell — exists so hooks that depend on BuilderContext (and
 * ConfirmProvider) can mount alongside the layout. Auto-save lives
 * here because it reads dirty state from the builder doc.
 */
function BuilderShell() {
  useAutoSave();
  return (
    <BuilderLayout
      topBar={<TopBar />}
      sidebar={<Sidebar />}
      center={
        <>
          <Routes>
            {/* Default: project / agent / crew views driven by selection. */}
            <Route index element={<Canvas />} />
            {/* The old Targeted KB screen (/enums) was retired in #908:
                its links and bookmarks land on the same KB / value / text
                in the new page. */}
            <Route path="enums" element={<OldTargetedKbRedirect />} />
            <Route path="enums/:enumName" element={<OldTargetedKbRedirect />} />
            <Route path="enums/:enumName/:value" element={<OldTargetedKbRedirect />} />
            <Route path="enums/:enumName/:value/:section" element={<OldTargetedKbRedirect />} />
            {/* Personas: agent-level multi-persona editor. The screen
                reads its own `personaName` param. */}
            <Route path="personas" element={<PersonasScreen />} />
            <Route path="personas/:personaName" element={<PersonasScreen />} />
            {/* Fields: agent-level fields editor (list + inline form).
                Counterpart to the enum bible + personas screens. */}
            <Route path="fields" element={<FieldsScreen />} />
            <Route path="fields/:fieldName" element={<FieldsScreen />} />
            {/* Tags: agent-level cross-domain grouping vocabulary.
                Same family as Fields / Personas / Enums — own page
                with list + editor; rename and delete cascade through
                tokens and field tag arrays. */}
            <Route path="tags" element={<TagsScreen />} />
            <Route path="tags/:tagName" element={<TagsScreen />} />
            {/* Pinned Fields: focused surface for `source: 'pinned'`
                fields. Same data as Fields page; this is the
                "thinking in pins" entry point. */}
            <Route path="pinned" element={<PinnedFieldsScreen />} />
            {/* Live Brain: agent-level authoring of the customer-facing
                brain panel. The screen reads its own `panelId` param. */}
            <Route path="live-brain" element={<LiveBrainScreen />} />
            <Route path="live-brain/:panelId" element={<LiveBrainScreen />} />
            {/* Profiler: agent-level authoring of the second customer
                surface — a live, LLM-built customer profile. */}
            <Route path="profiler" element={<ProfilerScreen />} />
            <Route path="profiler/:panelId" element={<ProfilerScreen />} />

            {/* Triggers — the proactive surface. Agent-level, sibling to
                Live Brain and Profiler. See BUILDER_V2_TRIGGERS.md. */}
            <Route path="triggers" element={<TriggersScreen />} />
            <Route path="triggers/:triggerId" element={<TriggersScreen />} />
            {/* Live data (#1058) — outside information on a schedule,
                read by prompts as {{live:KEY}}. Not in the agent doc. */}
            <Route path="live-data" element={<LiveDataScreen />} />
            <Route path="live-data/:sourceKey" element={<LiveDataScreen />} />
            {/* Thinking (#1073) — every thinking domain of the agent, with
                what it holds in the open chat. Read only. */}
            <Route path="thinking" element={<ThinkingScreen />} />
          </Routes>
          {/* Brain dock drops down from the top-left of the canvas
              (under the TopBar 🧠 button beside the agent name), over
              the canvas so no column shrinks. Collapsed → nothing
              rendered; docked → overlays the canvas without pushing
              layout. */}
          {BRAIN_INSPECTOR_VISIBLE && <BrainDockSlot />}
          {/* Fullscreen posture overlays the whole center cell only —
              sidebar / topbar / chat stay clickable around it. */}
          {BRAIN_INSPECTOR_VISIBLE && <BrainFullscreenLayer />}
        </>
      }
      chat={<ChatPanel />}
    />
  );
}

/** Card wrapper used by missing / error gates — the ones where the
 *  user has something to do. The loading gates use LoadingGate. */
/** Old /enums[/:kb[/:value[/:section]]] links → the Targeted KB page at the same place. */
function OldTargetedKbRedirect() {
  const { pathname } = useLocation();
  const [head, rest = ''] = pathname.split('/enums');
  const parts = rest.split('/').filter(Boolean);
  const to = `${head}/targeted-kb${parts.slice(0, 2).map(p => `/${p}`).join('')}${parts[2] ? `?tab=${parts[2]}` : ''}`;
  return <Navigate to={to} replace />;
}

function GateScreen({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={gateStyles.gateScreen}>
      <div className={[gateStyles.gateCard, wide ? gateStyles.gateCardWide : ''].join(' ')}>
        {children}
      </div>
    </div>
  );
}

/**
 * Lightweight gate shown while the existence probe runs or while we
 * bootstrap a new agent. Spinner + small label + slug chip — a few
 * pieces of UI feedback instead of a single line of bare text.
 *
 * `accent` flips the slug chip to the indigo "working on this"
 * variant so the "Creating" state visually distinguishes itself from
 * the passive "Looking up" state.
 */
function LoadingGate({ label, slug, accent }: { label: string; slug: string; accent?: boolean }) {
  return (
    <div className={gateStyles.gateScreen}>
      <div className={`${gateStyles.gateCard} ${gateStyles.gateCardLoading}`}>
        <div className={gateStyles.spinner} aria-hidden />
        <div className={gateStyles.gateLabel}>{label}</div>
        <div className={`${gateStyles.gateSlug} ${accent ? gateStyles.gateSlugAccent : ''}`}>
          {slug}
        </div>
      </div>
    </div>
  );
}

const primaryBtn: React.CSSProperties = {
  padding: '8px 18px',
  fontSize: 13,
  fontWeight: 600,
  background: '#6366f1',
  color: '#fff',
  border: '1px solid #6366f1',
  borderRadius: 6,
  cursor: 'pointer',
  fontFamily: 'inherit',
};

const secondaryBtn: React.CSSProperties = {
  padding: '8px 18px',
  fontSize: 13,
  fontWeight: 600,
  background: '#fff',
  color: '#4b5563',
  border: '1px solid #e5e7eb',
  borderRadius: 6,
  cursor: 'pointer',
  fontFamily: 'inherit',
  textDecoration: 'none',
  display: 'inline-block',
};
