/**
 * Aspect Intelligence admin, as sections of the per-client admin
 * (`/:agent/admin/*`, see DashboardPage). It used to be its own app at
 * `/intelligence/admin/*` with a separate sidebar and sign-in; that address
 * now redirects here (App.tsx).
 *
 *  - IntelligenceDatasetSection — one client's dataset, rendered under
 *    `/:agent/admin/intelligence/*`:
 *    `overview`        — this project's usage, apps, data freshness, newest insights
 *    `report-settings` — one sidebar item, three tabs with their own URLs:
 *        `general`         — brand label + data model description
 *        `prompts`         — example prompt chips
 *        `quick-questions` — Data Chat quick-question tiles
 *      (the old `config` / `prompts` / `quick-questions` addresses redirect)
 *    `insights`        — generated-insight monitor + delete
 *    `conversations`   — real users' chat conversations, each opening in the Users viewer
 *    `apps`            — custom apps, Otto- and MCP-built
 *    (there's deliberately no "run bootstrap/investigate" admin page — that
 *    duplicated what's already available directly in the product itself)
 *  - IntelligenceOverviewPage — every dataset at once, enable/disable only.
 *    Cross-client, so it sits in the sidebar's Platform group.
 */
import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import {
  intelligenceAdminService,
  type DatasetApp,
  type DatasetConversation,
  type DatasetOverview,
  type IntelligenceAdminDataset,
  type IntelligenceConfigVersion,
} from '../../../services/intelligenceAdminService';
import type { InsightDetail } from '../../../types/insights';
import type { ChatCategory, QuickQuestion } from '../../../types/agent';
import { getAgentConfig } from '../../../agents/agentRegistry';
import { startTabsFromScreen } from '../../intelligence/chatWorlds';
import { useDocumentMeta } from '../../../hooks';
import { AdminPage, AdminPageHeader, adminUi } from '../AdminPage';
import { intelligenceAdminPath } from './paths';
import styles from './IntelligenceAdmin.module.css';

/** Best-effort creation time from the `investigate-<ms>` id shape — there's no separate createdAt field on generated insights. */
function insightCreatedLabel(id: string): string {
  const ms = Number(id.split('-')[1]);
  if (!ms) return '—';
  return new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

interface DatasetsState {
  datasets: IntelligenceAdminDataset[] | null;
  reload: () => void;
}

function useDatasetsState(): DatasetsState {
  const [datasets, setDatasets] = useState<IntelligenceAdminDataset[] | null>(null);
  const reload = () => {
    intelligenceAdminService.listDatasets().then(setDatasets).catch(() => setDatasets([]));
  };
  useEffect(reload, []);
  return { datasets, reload };
}

export function IntelligenceOverviewPage() {
  const state = useDatasetsState();
  return (
    <AdminPage
      title="Intelligence Overview"
      subtitle="Turn Aspect Intelligence on or off per dataset. Click a dataset to open it in that client's admin, where you edit its config, prompts and quick questions, or manage its insights."
    >
      <OverviewPage {...state} />
    </AdminPage>
  );
}

function OverviewPage({ datasets, reload }: DatasetsState) {
  const navigate = useNavigate();
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useDocumentMeta({ title: 'Aspect Intelligence — admin' });

  const toggleEnabled = async (e: React.MouseEvent, dataset: IntelligenceAdminDataset) => {
    e.stopPropagation();
    setTogglingId(dataset.id);
    try {
      await intelligenceAdminService.updateConfig(dataset.id, { enabled: !dataset.config.enabled });
      reload();
    } finally {
      setTogglingId(null);
    }
  };

  const enabledCount = datasets?.filter(d => d.config.enabled).length ?? 0;
  const totalInsights = datasets?.reduce((sum, d) => sum + d.insightCount, 0) ?? 0;
  const totalTracked = datasets?.reduce((sum, d) => sum + d.trackedCount, 0) ?? 0;

  return (
    <div className={styles.contentInner}>

      {datasets !== null && (
        <div className={styles.statGrid}>
          <div className={styles.statCard}>
            <div className={styles.statValue}>{enabledCount} / {datasets.length}</div>
            <div className={styles.statLabel}>Datasets enabled</div>
          </div>
          <div className={styles.statCard}>
            <div className={`${styles.statValue} ${styles.statValueAccent}`}>{totalInsights}</div>
            <div className={styles.statLabel}>Insights generated</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statValue}>{totalTracked}</div>
            <div className={styles.statLabel}>Tracked by users</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statValue}>{datasets.length}</div>
            <div className={styles.statLabel}>Total datasets</div>
          </div>
        </div>
      )}

      {datasets === null ? (
        <div className={styles.statusLine}>Loading…</div>
      ) : (
        <div className={styles.card}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Dataset</th>
                <th>Enabled</th>
                <th>Insights</th>
                <th>Tracked</th>
                <th title="Chat conversations with real users (our replay / Playground tests excluded)">Conversations</th>
                <th title="Custom apps built in Otto, inside the Intelligence Center (archived excluded)">Otto apps</th>
                <th title="Custom apps built through the AI builder door (MCP) with the client's own AI tool">MCP apps</th>
              </tr>
            </thead>
            <tbody>
              {datasets.map(d => (
                <tr key={d.id} className={styles.row} onClick={() => navigate(intelligenceAdminPath(d.id))}>
                  <td>
                    <div className={styles.datasetCell}>
                      <div className={styles.avatar} style={{ background: `linear-gradient(135deg, ${d.gradientFrom}, ${d.gradientTo})` }}>
                        {d.logoText}
                      </div>
                      <div className={styles.datasetText}>
                        <div className={styles.datasetName}>{d.name}</div>
                        <div className={styles.datasetDescription}>{d.description}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className={styles.enabledCell}>
                      <button
                        className={`${styles.toggle} ${d.config.enabled ? styles.toggleOn : ''}`}
                        onClick={e => toggleEnabled(e, d)}
                        disabled={togglingId === d.id}
                        aria-label={d.config.enabled ? 'Disable' : 'Enable'}
                        title={d.config.enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
                      >
                        <span className={`${styles.toggleKnob} ${d.config.enabled ? styles.toggleOnKnob : ''}`} />
                      </button>
                      <span className={`${styles.enabledLabel} ${d.config.enabled ? styles.enabledLabelOn : ''}`}>
                        {d.config.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </td>
                  <td><span className={styles.metricValue}>{d.insightCount}</span></td>
                  <td><span className={styles.metricValue}>{d.trackedCount}</span></td>
                  <td>
                    <span className={styles.metricValue}>{d.activity?.conversations ?? '—'}</span>
                    {!!d.activity?.conversations30d && (
                      <span className={styles.metricSub}>{d.activity.conversations30d} in 30d</span>
                    )}
                  </td>
                  <td><span className={styles.metricValue}>{d.activity?.ottoApps ?? '—'}</span></td>
                  <td><span className={styles.metricValue}>{d.activity?.mcpApps ?? '—'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface DatasetOutletContext {
  dataset: IntelligenceAdminDataset;
  reload: () => void;
}

function formatVersionDate(savedAt: number): string {
  return new Date(savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/**
 * How to preview one version's content in the list, per section — each
 * section's entries only carry its own fields (see IntelligenceConfigVersion).
 * Two lines, not one: brandLabel alone repeats identically across most
 * config saves (it rarely changes), so the actual differentiator — the
 * data model description, or the prompt lists — needs its own visible line,
 * not to be dropped in favor of the field that looks the same every time.
 */
function versionPreviewLines(section: 'config' | 'prompts', v: IntelligenceConfigVersion): string[] {
  if (section === 'config') {
    const desc = v.dataModelDescription || '';
    return [
      v.brandLabel || '(no brand label)',
      desc.length > 140 ? `${desc.slice(0, 140)}…` : desc || '(no description)',
    ];
  }
  const bootstrap = v.bootstrapPrompts || [];
  const examples = v.examplePrompts || [];
  return [
    `Bootstrap (${bootstrap.length}): ${bootstrap[0] || '—'}${bootstrap.length > 1 ? ', …' : ''}`,
    `Examples (${examples.length}): ${examples[0] || '—'}${examples.length > 1 ? ', …' : ''}`,
  ];
}

/**
 * Version history — an inline panel (not a popup/modal), dropped right into
 * the page flow under the section header when "Versions" is toggled on.
 * Scoped to ONE section ('config' or 'prompts') — Config and Prompts each
 * have their own independent history, so restoring one never touches the
 * other.
 */
function VersionsPanel({
  dataset, section, onClose, onRestored,
}: { dataset: IntelligenceAdminDataset; section: 'config' | 'prompts'; onClose: () => void; onRestored: () => void }) {
  const [versions, setVersions] = useState<IntelligenceConfigVersion[] | null>(null);
  const [busyAt, setBusyAt] = useState<number | null>(null);

  const load = () => {
    intelligenceAdminService.listVersions(dataset.id, section).then(setVersions).catch(() => setVersions([]));
  };

  useEffect(load, [dataset.id, section]);

  const restore = async (savedAt: number) => {
    setBusyAt(savedAt);
    try {
      await intelligenceAdminService.restoreVersion(dataset.id, section, savedAt);
      onRestored();
      onClose();
    } finally {
      setBusyAt(null);
    }
  };

  const remove = async (savedAt: number) => {
    setBusyAt(savedAt);
    try {
      await intelligenceAdminService.deleteVersion(dataset.id, section, savedAt);
      setVersions(vs => vs?.filter(v => v.savedAt !== savedAt) ?? null);
    } finally {
      setBusyAt(null);
    }
  };

  return (
    <div className={styles.inlinePanel}>
      <div className={styles.inlinePanelHeader}>
        <h3>Version history</h3>
        <button className={styles.iconBtn} onClick={onClose} aria-label="Close">✕</button>
      </div>
      <p className={styles.inlinePanelHint}>
        Every Save on this section keeps the version right before it here automatically. Restoring one saves the
        version you're on right now too, so it's never a one-way trip. Delete just removes clutter from this list —
        it doesn't change your current, live config.
      </p>
      {versions === null && <div className={styles.statusLine}>Loading…</div>}
      {versions !== null && versions.length === 0 && (
        <div className={styles.statusLine}>No saved versions yet — they appear here the first time you change and Save this section.</div>
      )}
      {versions?.map(v => (
        <div key={v.savedAt} className={styles.versionRow}>
          <div className={styles.versionMeta}>
            <div className={styles.versionDate}>{formatVersionDate(v.savedAt)}</div>
            {versionPreviewLines(section, v).map((line, i) => (
              <div key={i} className={styles.versionPreview}>{line}</div>
            ))}
          </div>
          <div className={styles.versionActions}>
            <button className={styles.btn} onClick={() => restore(v.savedAt)} disabled={busyAt !== null}>
              {busyAt === v.savedAt ? '…' : 'Restore'}
            </button>
            <button className={styles.deleteBtn} onClick={() => remove(v.savedAt)} disabled={busyAt !== null} title="Remove this entry from the list">
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Small toolbar attached to ONE section's own card (Config or Prompts), not
 * shared globally — Kosta explicitly flagged that a single dataset-wide
 * toolbar was confusing ("I meant just for this block"). "Versions" opens
 * that section's own history; "Reset" discards unsaved edits on THIS
 * section only, restoring its fields from the last-saved server value.
 */
function SectionToolbar({ onVersions, onReset }: { onVersions?: () => void; onReset: () => void }) {
  return (
    <div className={styles.sectionToolbar}>
      {onVersions && (
        <button className={styles.btn} onClick={onVersions} title="Browse and restore earlier saved versions of this section">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3v5h5M3.05 13a9 9 0 1 0 2.13-7.9L3 8" />
            <path d="M12 7v5l3 3" />
          </svg>
          Versions
        </button>
      )}
      <button className={styles.btn} onClick={onReset} title="Discard changes you haven't saved yet on this section">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />
        </svg>
        Reset
      </button>
    </div>
  );
}

/** Shared header (name + enable toggle) for every sub-page of one dataset — the sub-pages themselves only render their own focused content via <Outlet>. */
function DatasetLayout({ datasetId, datasets, reload }: DatasetsState & { datasetId: string }) {
  const dataset = datasets?.find(d => d.id === datasetId) || null;
  const [toggling, setToggling] = useState(false);

  useDocumentMeta({ title: dataset ? `${dataset.name} — Aspect Intelligence admin` : 'Aspect Intelligence — admin' });

  if (datasets === null) return <div className={styles.contentInner}><div className={styles.statusLine}>Loading…</div></div>;
  if (!dataset) return <div className={styles.contentInner}><div className={styles.statusLine}>Unknown dataset.</div></div>;

  const toggleEnabled = async () => {
    setToggling(true);
    try {
      await intelligenceAdminService.updateConfig(dataset.id, { enabled: !dataset.config.enabled });
      reload();
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className={styles.contentInner}>
      <div className={styles.pageHeader}>
        <AdminPageHeader
          title="Intelligence"
          subtitle={dataset.description}
          actions={
            <div className={styles.enabledCell}>
              <button
                className={`${styles.toggle} ${dataset.config.enabled ? styles.toggleOn : ''}`}
                onClick={toggleEnabled}
                disabled={toggling}
                aria-label={dataset.config.enabled ? 'Disable' : 'Enable'}
                title={dataset.config.enabled ? 'Enabled — click to disable' : 'Disabled — click to enable'}
              >
                <span className={`${styles.toggleKnob} ${dataset.config.enabled ? styles.toggleOnKnob : ''}`} />
              </button>
              <span className={`${styles.enabledLabel} ${dataset.config.enabled ? styles.enabledLabelOn : ''}`}>
                {dataset.config.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          }
        />
      </div>
      {dataset.config.enabled ? (
        <Outlet context={{ dataset, reload } satisfies DatasetOutletContext} />
      ) : (
        <div className={styles.disabledNotice}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M8 8l8 8" />
          </svg>
          <div>
            <div className={styles.disabledNoticeTitle}>This dataset is disabled</div>
            <div className={styles.disabledNoticeText}>Turn it on above to edit its config, prompts, or review generated insights.</div>
          </div>
        </div>
      )}
    </div>
  );
}

function DatasetConfigPage() {
  const { dataset, reload } = useOutletContext<DatasetOutletContext>();
  const [brandLabel, setBrandLabel] = useState(dataset.config.brandLabel);
  const [dataModelDescription, setDataModelDescription] = useState(dataset.config.dataModelDescription);
  const [saving, setSaving] = useState(false);
  const [showVersions, setShowVersions] = useState(false);

  // Generate-from-data shows a side-by-side compare (current vs. the new
  // draft) instead of silently overwriting the field — `comparing` is true
  // from the moment Generate is clicked until Apply/Discard closes it.
  const [comparing, setComparing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatedDraft, setGeneratedDraft] = useState<string | null>(null);

  const resetLocal = () => {
    setBrandLabel(dataset.config.brandLabel);
    setDataModelDescription(dataset.config.dataModelDescription);
    setComparing(false);
    setGeneratedDraft(null);
    setGenerateError(null);
  };

  useEffect(resetLocal, [dataset.id, dataset.config.brandLabel, dataset.config.dataModelDescription]);

  const save = async () => {
    setSaving(true);
    try {
      await intelligenceAdminService.updateConfig(dataset.id, { brandLabel, dataModelDescription });
      reload();
    } finally {
      setSaving(false);
    }
  };

  // Lets a non-technical client fill this in without knowing anything about
  // the database — reads the dataset's actual live schema and writes the
  // paragraph for them. Shows it next to what's there now rather than
  // overwriting silently; only Apply copies it into the real field (which
  // still needs its own Save afterward).
  const generate = async () => {
    setComparing(true);
    setGenerating(true);
    setGenerateError(null);
    setGeneratedDraft(null);
    try {
      const draft = await intelligenceAdminService.generateDescription(dataset.id);
      setGeneratedDraft(draft);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : 'Could not generate a description');
    } finally {
      setGenerating(false);
    }
  };

  const applyDraft = () => {
    if (generatedDraft) setDataModelDescription(generatedDraft);
    setComparing(false);
    setGeneratedDraft(null);
  };

  const discardDraft = () => {
    setComparing(false);
    setGeneratedDraft(null);
    setGenerateError(null);
  };

  return (
    <>
      <div className={styles.sectionHeaderRow}>
        <div>
          <h2 className={styles.sectionTitle}>General</h2>
          <p className={styles.subtitle}>
            These two fields tell Aspect what your business is and what its data can answer — this is what the AI
            reads before every investigation, so getting it right matters more than anything else on this page.
            You don't need to know anything about databases: click <strong>"✨ Generate from your data"</strong> below
            and Aspect will read your actual data and write the second field for you. Review the wording (fix names,
            tone, anything that reads wrong), then click <strong>Save config</strong> — nothing changes until you save.
          </p>
        </div>
        <SectionToolbar onVersions={() => setShowVersions(v => !v)} onReset={resetLocal} />
      </div>
      {showVersions && (
        <VersionsPanel dataset={dataset} section="config" onClose={() => setShowVersions(false)} onRestored={reload} />
      )}
      <div className={styles.card}>
        <div className={styles.editGrid}>
          <div className={styles.field}>
            <label>What's your business? (used when Aspect writes about your data)</label>
            <input
              value={brandLabel}
              onChange={e => setBrandLabel(e.target.value)}
              placeholder='e.g. "Acme Corp, an online electronics retailer"'
            />
            <div className={styles.fieldHint}>One short line — the name of the business plus what kind of business it is. Shown to no one but the AI.</div>
          </div>
          <div className={styles.field}>
            <div className={styles.fieldHeaderRow}>
              <label>What can your data answer?</label>
              {!comparing && (
                <button className={styles.generateBtn} onClick={generate} title="Reads your real database and writes this field for you — no technical knowledge needed">
                  ✨ Generate from your data
                </button>
              )}
            </div>

            {!comparing ? (
              <>
                <textarea rows={6} value={dataModelDescription} onChange={e => setDataModelDescription(e.target.value)} />
                <div className={styles.fieldHint}>A few sentences on what the data covers and what it measures (revenue, stores, products, dates, etc.) — plain language, no table or column names.</div>
              </>
            ) : (
              <div className={styles.compareGrid}>
                <div className={styles.comparePane}>
                  <div className={styles.comparePaneLabel}>Current</div>
                  <div className={styles.compareTextBox}>{dataModelDescription || <em>(empty)</em>}</div>
                </div>
                <div className={styles.comparePane}>
                  <div className={styles.comparePaneLabel}>Generated from your data</div>
                  {generating ? (
                    <div className={styles.compareLoading}>
                      <span className={styles.spinner} />
                      Reading your data… this can take a minute
                    </div>
                  ) : generateError ? (
                    <div className={styles.statusLineError}>{generateError}</div>
                  ) : (
                    <textarea
                      className={styles.compareTextArea}
                      rows={6}
                      value={generatedDraft || ''}
                      onChange={e => setGeneratedDraft(e.target.value)}
                    />
                  )}
                  <div className={styles.actionsRow}>
                    <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={applyDraft} disabled={generating || !generatedDraft}>
                      Apply
                    </button>
                    <button className={styles.btn} onClick={discardDraft} disabled={generating}>
                      Discard
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className={styles.actionsRow}>
            <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={save} disabled={saving} title="Makes this the live version the AI uses">
              {saving ? 'Saving…' : 'Save config'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * Example prompts as chips, not a raw textarea — each one is a real,
 * addressable item (delete, drag to reorder), matching how they actually
 * appear to end users (clickable hero chips), not lines of free text.
 * Reorder uses the same native HTML5 drag-and-drop already established for
 * this app's other reorderable list (see Insights/ManageTrackingModal.tsx) —
 * no extra library.
 */
function PromptChipList({
  datasetId, prompts, onChange,
}: { datasetId: string; prompts: string[]; onChange: (next: string[]) => void }) {
  const [newPrompt, setNewPrompt] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const addPrompt = () => {
    const text = newPrompt.trim();
    if (!text) return;
    onChange([...prompts, text]);
    setNewPrompt('');
  };

  const removePrompt = (index: number) => {
    onChange(prompts.filter((_, i) => i !== index));
  };

  const onDrop = (targetIndex: number) => {
    if (dragIndex === null || dragIndex === targetIndex) return;
    const next = [...prompts];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    onChange(next);
    setDragIndex(null);
  };

  // Drops the suggestion into the input for review, same as Config's
  // Generate-from-data — never adds it straight to the list unreviewed.
  const generate = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const prompt = await intelligenceAdminService.generateExamplePrompt(datasetId, prompts);
      setNewPrompt(prompt);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : 'Could not generate a prompt');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <>
      <div className={styles.chipList}>
        {prompts.length === 0 && <div className={styles.statusLine}>No example prompts yet — add one below.</div>}
        {prompts.map((p, i) => (
          <div
            key={i}
            className={`${styles.chip} ${dragIndex === i ? styles.chipDragging : ''}`}
            draggable
            onDragStart={() => setDragIndex(i)}
            onDragOver={e => e.preventDefault()}
            onDrop={() => onDrop(i)}
            onDragEnd={() => setDragIndex(null)}
          >
            <span className={styles.chipHandle} aria-hidden="true">⠿</span>
            <span className={styles.chipText}>{p}</span>
            <button className={styles.chipRemove} onClick={() => removePrompt(i)} aria-label="Remove">✕</button>
          </div>
        ))}
      </div>
      <div className={styles.addRow}>
        <input
          placeholder="Add a new example prompt…"
          value={newPrompt}
          onChange={e => setNewPrompt(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addPrompt(); } }}
        />
        <button className={styles.btn} onClick={addPrompt} disabled={!newPrompt.trim()}>+ Add</button>
        <button className={styles.generateBtn} onClick={generate} disabled={generating} title="Aspect proposes a new one, different from what's already listed">
          {generating ? 'Thinking…' : '✨ Generate'}
        </button>
      </div>
      {generateError && <div className={styles.statusLineError}>{generateError}</div>}
    </>
  );
}

function DatasetPromptsPage() {
  const { dataset, reload } = useOutletContext<DatasetOutletContext>();
  // Defaulted to an empty array, not passed straight through. A dataset whose
  // registry entry has no defaultExamplePrompts arrives with the field absent,
  // PromptChipList then reads `.length` of undefined, and the whole admin page
  // white-screens on an uncaught TypeError — a config gap taking down the one
  // screen you would use to fix it. superhist did exactly that on its first
  // day. The fix belongs in both places: the registry entry now has its
  // prompts, and this can no longer be broken by the next one that does not.
  const [examplePrompts, setExamplePrompts] = useState(dataset.config.examplePrompts ?? []);
  const [saving, setSaving] = useState(false);

  const resetLocal = () => {
    setExamplePrompts(dataset.config.examplePrompts ?? []);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(resetLocal, [dataset.id]);

  const save = async () => {
    setSaving(true);
    try {
      await intelligenceAdminService.updateConfig(dataset.id, { examplePrompts });
      reload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <h2 className={styles.sectionTitle}>Prompts</h2>
      <p className={styles.subtitle}>
        The example prompts shown to end users as clickable suggestions on the "Ask a question" screen.
      </p>
      <div className={styles.card}>
        <div className={styles.editGrid}>
          <div className={styles.field}>
            <label>Example prompts / hero chips</label>
            <PromptChipList datasetId={dataset.id} prompts={examplePrompts} onChange={setExamplePrompts} />
            <div className={styles.fieldHint}>Drag the handle to reorder, ✕ to remove, "✨ Generate" to have Aspect suggest a new one. Keep these short and easy to click without typing.</div>
          </div>
          <div className={styles.actionsRow}>
            <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={save} disabled={saving} title="Makes these the live prompts end users see">
              {saving ? 'Saving…' : 'Save prompts'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * Data Chat quick-question tiles (task #63) — hidden per the task's own
 * instruction ("later we will give this ability to the customer, so for
 * now the tool must be hidden"), which this already is: it's a sub-page of
 * the shared-password /intelligence/admin panel, not linked from any
 * customer-facing surface.
 *
 * One row per question — icon (an emoji, typed directly), the button label,
 * and the actual question text sent to the chat. Unlike PromptChipList
 * these three fields don't fit a single-string chip, so this is a plain
 * row list rather than reusing that component.
 *
 * Task #127 adds the client's own tabs: a one-click start that turns today's
 * screen into editable tabs (nothing moves), a Tab column per tile, and the
 * personal link a named person (Itzik) uses to edit the tabs and tiles with
 * their own AI. Saves carry the version read, so this page cannot overwrite
 * a change made meanwhile through that link or the client's Settings page.
 */
function DatasetQuickQuestionsPage() {
  const { dataset, reload } = useOutletContext<DatasetOutletContext>();
  const [rows, setRows] = useState<QuickQuestion[]>(dataset.config.quickQuestions ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const categories = dataset.config.chatCategories ?? [];
  const meta = dataset.config.quickQuestionsMeta;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setRows(dataset.config.quickQuestions ?? []), [dataset.id, meta?.rev]);

  const update = (i: number, patch: Partial<QuickQuestion>) => {
    setRows(rs => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  };
  const remove = (i: number) => setRows(rs => rs.filter((_, idx) => idx !== i));
  const add = () => setRows(rs => [...rs, { icon: '✦', text: '', question: '', ...(categories[0] ? { category: categories[0].id } : {}) }]);

  const persist = async (patch: { quickQuestions: QuickQuestion[]; chatCategories?: ChatCategory[] }) => {
    setSaving(true);
    setError(null);
    try {
      await intelligenceAdminService.updateConfig(dataset.id, { ...patch, expectedRev: meta?.rev ?? 0 });
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  // Drop rows the admin left blank rather than saving a dead tile.
  const save = () => persist({ quickQuestions: rows.filter(r => r.text?.trim() && r.question?.trim()) });

  // The tiles the chat shows right now: this client's saved ones, else the
  // agent's built-in ones — the same choice ChatWelcome makes.
  const startTabs = () => {
    const onScreen = rows.length ? rows : (getAgentConfig(dataset.id)?.quickQuestions ?? []);
    persist(startTabsFromScreen(onScreen));
  };

  return (
    <>
      <h2 className={styles.sectionTitle}>Chat Quick Questions</h2>
      <p className={styles.subtitle}>
        The quick-question tiles on the Data Chat welcome screen for this client. Leave empty to keep using
        the agent's built-in default questions. Hidden from customers — set here, not by them, for now.
      </p>

      <div className={styles.card}>
        <div className={styles.editGrid}>
          <div className={styles.field}>
            <label>Tabs</label>
            {categories.length === 0 ? (
              <>
                <div className={styles.statusLine}>
                  The chat picks each tile's tab from its words (Sales &amp; profitability, Inventory, Customers &amp; loyalty clubs, General).
                </div>
                <div className={styles.addRow}>
                  <button className={styles.btn} onClick={startTabs} disabled={saving}>Make the tabs editable</button>
                </div>
                <div className={styles.fieldHint}>
                  Saves today's screen as this client's own tabs: the same tabs in the same order, every tile under the tab it shows
                  under now, built-in tiles copied as editable English and Hebrew text. Nothing on the screen moves. After this, tabs
                  can be added, renamed, reordered and deleted through the personal AI link below.
                </div>
              </>
            ) : (
              <div className={styles.statusLine}>
                {categories.map(c => `${c.title} / ${c.i18n?.he?.title ?? ''}`).join('  ·  ')}
                {meta?.rev ? `  —  version ${meta.rev}${meta.by ? `, last changed by ${meta.by}` : ''}${meta.changedAt ? ` on ${new Date(meta.changedAt).toLocaleString()}` : ''}` : ''}
              </div>
            )}
          </div>
        </div>
      </div>

      {categories.length > 0 && <ChatEditorLinkCard datasetId={dataset.id} />}

      <div className={styles.card}>
        <div className={styles.editGrid}>
          <div className={styles.field}>
            <label>Questions</label>
            <div className={styles.qqList}>
              {rows.length === 0 && <div className={styles.statusLine}>No quick questions set — using the built-in defaults.</div>}
              {rows.map((r, i) => (
                <div className={styles.qqRow} key={r.id || i}>
                  <input
                    className={styles.qqIconInput}
                    value={r.icon}
                    onChange={e => update(i, { icon: e.target.value })}
                    placeholder="🙂"
                    title="Emoji shown on the tile"
                  />
                  <input
                    className={styles.qqTextInput}
                    value={r.text || ''}
                    onChange={e => update(i, { text: e.target.value })}
                    placeholder="Button label"
                  />
                  {categories.length > 0 && (
                    <select
                      className={styles.qqTabSelect}
                      value={r.category && categories.some(c => c.id === r.category) ? r.category : categories[0].id}
                      onChange={e => update(i, { category: e.target.value })}
                      title="The tab this tile sits under"
                    >
                      {categories.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                    </select>
                  )}
                  {/* The heading the tile sits under on the welcome screen.
                      Tiles sharing a topic are grouped under its name; leave
                      it empty and they all sit in one grid, as before. */}
                  <input
                    className={styles.qqTopicInput}
                    value={r.group || ''}
                    onChange={e => update(i, { group: e.target.value })}
                    placeholder="Topic (optional)"
                    title="Groups the tile under this heading"
                  />
                  <input
                    className={styles.qqQuestionInput}
                    value={r.question || ''}
                    onChange={e => update(i, { question: e.target.value })}
                    placeholder="Question sent to the chat"
                  />
                  <button className={styles.chipRemove} onClick={() => remove(i)} aria-label="Remove">✕</button>
                </div>
              ))}
            </div>
            <div className={styles.addRow}>
              <button className={styles.btn} onClick={add}>+ Add question</button>
            </div>
            <div className={styles.fieldHint}>Icon is a single emoji. Label is the short text on the tile; question is the full text sent when it's clicked. Topic is optional — tiles that share one are grouped under it on the welcome screen.</div>
          </div>
          <div className={styles.actionsRow}>
            {error && <span className={styles.statusLineError} role="alert">{error}</span>}
            <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={save} disabled={saving} title="Makes these the live quick questions end users see">
              {saving ? 'Saving…' : 'Save quick questions'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * The personal link for editing this client's chat tabs and tiles with one's
 * own AI (task #127) — issued to a named person, whose changes are recorded
 * under that name. Needs the module "Chat questions with your own AI" on for
 * the client; the server says so in plain words when it is off.
 */
function ChatEditorLinkCard({ datasetId }: { datasetId: string }) {
  const [person, setPerson] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const create = async () => {
    setBusy(true);
    setError(null);
    setUrl(null);
    try {
      setUrl(await intelligenceAdminService.chatEditorLink(datasetId, person));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the link');
    } finally {
      setBusy(false);
    }
  };

  const copy = () => {
    if (!url) return;
    navigator.clipboard?.writeText(url)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })
      .catch(() => {});
  };

  return (
    <div className={styles.card}>
      <div className={styles.editGrid}>
        <div className={styles.field}>
          <label>Edit with your own AI</label>
          <div className={styles.addRow}>
            <input
              value={person}
              onChange={e => setPerson(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && person.trim()) create(); }}
              placeholder="Who is it for (e.g. Itzik)"
              maxLength={60}
            />
            <button className={styles.btn} onClick={create} disabled={busy || !person.trim()}>
              {busy ? 'Creating…' : 'Create link'}
            </button>
          </div>
          {error && <div className={styles.statusLineError}>{error}</div>}
          {url && (
            <div className={styles.addRow}>
              <input readOnly value={url} onFocus={e => e.target.select()} />
              <button className={styles.btn} onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
            </div>
          )}
          <div className={styles.fieldHint}>
            A personal link: the person adds it once as a connector in Claude, ChatGPT or Cursor, then edits this client's
            chat tabs and quick questions by talking. Every change is saved under their name and can be undone. Send it to them
            privately — anyone holding it can edit this screen.
          </div>
        </div>
      </div>
    </div>
  );
}

/** Same category → color mapping investigation.service.js uses for the real product's cards, reused here so a category reads the same way in admin. */
const CATEGORY_COLOR: Record<string, string> = {
  'cross-sell': '#C026D3',
  margin: '#C2410C',
  inventory: '#7C3AED',
  trend: '#7C3AED',
  risk: '#C2410C',
};

function CategoryBadge({ category, label }: { category: string; label: string }) {
  const color = CATEGORY_COLOR[category] || '#64748b';
  return (
    <span className={styles.categoryBadge} style={{ color, background: `${color}18`, borderColor: `${color}40` }}>
      {label}
    </span>
  );
}

function ImpactValue({ value, direction }: { value: string; direction: 'positive' | 'negative' | 'neutral' }) {
  const cls = direction === 'positive' ? styles.impactPositive : direction === 'negative' ? styles.impactNegative : styles.impactNeutral;
  return <span className={cls}>{value}</span>;
}

/** Bookmark toggle — the ONLY way an insight becomes "Tracked by you" in the real product too (see investigation.service.js's setTracked), so toggling it here has the exact same effect as the Track button end users see. */
function TrackToggle({ tracked, busy, onToggle }: { tracked: boolean; busy: boolean; onToggle: () => void }) {
  return (
    <button
      className={`${styles.trackBtn} ${tracked ? styles.trackBtnOn : ''}`}
      onClick={onToggle}
      disabled={busy}
      aria-label={tracked ? 'Untrack' : 'Track'}
      title={tracked ? 'Tracked by you — click to untrack' : 'Click to track'}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill={tracked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3.5h12V21l-6-4.6L6 21z" />
      </svg>
    </button>
  );
}

function DatasetInsightsPage() {
  const { dataset, reload } = useOutletContext<DatasetOutletContext>();
  const [insights, setInsights] = useState<InsightDetail[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    intelligenceAdminService.listInsights(dataset.id).then(setInsights).catch(() => setInsights([]));
  };

  useEffect(load, [dataset.id]);

  const deleteInsight = async (insightId: string) => {
    setBusyId(insightId);
    try {
      await intelligenceAdminService.deleteInsight(dataset.id, insightId);
      setInsights(cur => cur?.filter(i => i.id !== insightId) ?? null);
      reload();
    } finally {
      setBusyId(null);
    }
  };

  const toggleTracked = async (insight: InsightDetail) => {
    setBusyId(insight.id);
    try {
      await intelligenceAdminService.setTracked(dataset.id, insight.id, !insight.tracked);
      setInsights(cur => cur?.map(i => i.id === insight.id ? { ...i, tracked: !i.tracked } : i) ?? null);
      reload();
    } finally {
      setBusyId(null);
    }
  };

  const trackedCount = insights?.filter(i => i.tracked).length ?? 0;

  return (
    <>
      <h2 className={styles.sectionTitle}>Generated insights</h2>
      <p className={styles.subtitle}>
        Everything Aspect has found for this dataset. Bookmark toggles "Tracked by you" — the exact same action end
        users get from the Track button on an insight's detail page.
        {insights && insights.length > 0 && ` ${insights.length} insight${insights.length === 1 ? '' : 's'}, ${trackedCount} tracked.`}
      </p>
      <div className={styles.tableContainer}>
        {insights === null ? (
          <div className={styles.tableEmpty}>Loading…</div>
        ) : insights.length === 0 ? (
          <div className={styles.tableEmpty}>No generated insights yet for this dataset.</div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.iconCol}>Tracked</th>
                <th>Insight</th>
                <th>Category</th>
                <th>Impact</th>
                <th>Created</th>
                <th className={styles.actionsCol}></th>
              </tr>
            </thead>
            <tbody>
              {insights.map(i => (
                <tr key={i.id} className={busyId === i.id ? styles.rowBusy : ''}>
                  <td className={styles.iconCol}>
                    <TrackToggle tracked={!!i.tracked} busy={busyId === i.id} onToggle={() => toggleTracked(i)} />
                  </td>
                  <td className={styles.insightHeadline}>{i.headline}</td>
                  <td><CategoryBadge category={i.category} label={i.categoryLabel} /></td>
                  <td><ImpactValue value={i.impactValue} direction={i.impactDirection} /></td>
                  <td className={styles.mutedCell}>{insightCreatedLabel(i.id)}</td>
                  <td className={styles.actionsCol}>
                    <div className={styles.rowActions}>
                      <a
                        className={styles.rowViewBtn}
                        href={`/${dataset.id}/intelligence/insight/${i.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="View on site"
                        title="Open this insight on the live site (new tab)"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </a>
                      <button className={styles.rowDeleteBtn} onClick={() => deleteInsight(i.id)} disabled={busyId === i.id} aria-label="Delete" title="Delete this insight">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 7h16M9 7V5h6v2M6.5 7l1 13h9l1-13" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

function formatDay(value: string | number | null | undefined): string {
  if (value == null) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDurationMs(ms: number): string {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

/**
 * One project's own Overview — the first item of the client's Intelligence
 * group. The cross-client table (Platform > Intelligence Overview) answers
 * "which projects"; this answers "how is THIS one doing": usage, apps, data
 * freshness and what Aspect found most recently.
 */
function DatasetOverviewPage() {
  const { dataset } = useOutletContext<DatasetOutletContext>();
  const [overview, setOverview] = useState<DatasetOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setOverview(null);
    setError(null);
    intelligenceAdminService.getOverview(dataset.id)
      .then(o => { if (!cancelled) setOverview(o); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the overview'); });
    return () => { cancelled = true; };
  }, [dataset.id]);

  if (error) return <div className={styles.statusLineError}>{error}</div>;
  if (!overview) return <div className={styles.statusLine}>Loading…</div>;

  const a = overview.activity;
  const cycle = overview.lastCycle;
  const cycleText = !cycle?.importStartedAt
    ? '—'
    : cycle.importStatus === 'failed'
      ? 'Import failed'
      : cycle.durationMs == null
        ? 'Indexing not caught up'
        : formatDurationMs(cycle.durationMs);

  return (
    <>
      <div className={styles.statGrid}>
        <div className={styles.statCard}>
          <div className={`${styles.statValue} ${styles.statValueAccent}`}>{overview.insightCount}</div>
          <div className={styles.statLabel}>Insights generated</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statValue}>{overview.trackedCount}</div>
          <div className={styles.statLabel}>Tracked by users</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statValue}>{a?.conversations ?? '—'}</div>
          <div className={styles.statLabel}>Conversations</div>
          {a && <div className={styles.statSub}>{a.conversations30d} in the last 30 days · {a.users} users</div>}
        </div>
        <div className={styles.statCard}>
          <div className={styles.statValue}>{a ? a.ottoApps + a.mcpApps : '—'}</div>
          <div className={styles.statLabel}>Apps</div>
          {a && <div className={styles.statSub}>Otto {a.ottoApps} · MCP {a.mcpApps} · {a.publishedApps} published</div>}
        </div>
      </div>

      <div className={styles.overviewColumns}>
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Data</h3>
          </div>
          <dl className={styles.infoList}>
            <dt>Data from</dt>
            <dd>{formatDay(overview.data?.firstDataDate)}</dd>
            <dt>Data through</dt>
            <dd>{formatDay(overview.data?.lastDataDate)}</dd>
            <dt>Last load</dt>
            <dd>{formatDay(overview.data?.lastLoadAt)}</dd>
            <dt>Last full load cycle</dt>
            <dd>{cycleText}</dd>
            {cycle?.totalRows != null && cycle.totalRows > 0 && (
              <>
                <dt>Rows loaded</dt>
                <dd>{Number(cycle.totalRows).toLocaleString()}</dd>
              </>
            )}
            <dt>Last conversation</dt>
            <dd>{formatDay(a?.lastConversationAt)}</dd>
          </dl>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h3 className={styles.panelTitle}>Newest insights</h3>
            <NavLink to="../insights" className={styles.panelLink}>All insights →</NavLink>
          </div>
          {overview.recentInsights.length === 0 ? (
            <div className={styles.statusLine}>No insights generated yet.</div>
          ) : (
            <ul className={styles.recentList}>
              {overview.recentInsights.map(i => (
                <li key={i.id} className={styles.recentItem}>
                  <span className={styles.recentHeadline}>{i.headline}</span>
                  <CategoryBadge category={i.category} label={i.categoryLabel} />
                  <span className={styles.mutedCell}>{formatDay(i.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

const REPORT_SETTINGS_TABS = [
  { path: 'general', label: 'General' },
  { path: 'prompts', label: 'Prompts' },
  { path: 'quick-questions', label: 'Chat Quick Questions' },
];

/**
 * Intelligence Settings — what used to be three sidebar items (Config, Prompts,
 * Quick Questions) as tabs of one page. Each tab is a real link with its own
 * URL (`intelligence/report-settings/<tab>`), so a refresh, a shared link or
 * Back stays on the same tab.
 */
function ReportSettingsLayout() {
  const context = useOutletContext<DatasetOutletContext>();
  return (
    <>
      <nav className={`${adminUi.tabs} ${styles.reportSettingsTabs}`}>
        {REPORT_SETTINGS_TABS.map(tab => (
          <NavLink
            key={tab.path}
            to={tab.path}
            className={({ isActive }) => `${adminUi.tab} ${isActive ? adminUi.tabActive : ''}`}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={context} />
    </>
  );
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const EyeIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/**
 * This project's chat conversations — real users only (our replay batteries
 * and Playground sessions are left out). The eye opens the conversation in
 * the admin's existing per-user viewer (Users > user > conversation).
 */
function DatasetConversationsPage() {
  const { dataset } = useOutletContext<DatasetOutletContext>();
  const { pathname } = useLocation();
  const [conversations, setConversations] = useState<DatasetConversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // `/:agent/admin` — the Users viewer lives beside this section, not under it.
  const adminBase = pathname.split('/intelligence/')[0];

  useEffect(() => {
    let cancelled = false;
    setConversations(null);
    setError(null);
    intelligenceAdminService.listConversations(dataset.id)
      .then(c => { if (!cancelled) setConversations(c); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load conversations'); });
    return () => { cancelled = true; };
  }, [dataset.id]);

  return (
    <>
      <h2 className={styles.sectionTitle}>Conversations</h2>
      <p className={styles.subtitle}>
        Chat conversations with real users, most recently active first. Our own test runs (replay batteries,
        Playground) are not counted. The eye opens the full conversation.
        {conversations && conversations.length > 0 && ` ${conversations.length} shown.`}
      </p>
      {error && <div className={styles.statusLineError}>{error}</div>}
      <div className={styles.tableContainer}>
        {conversations === null ? (
          <div className={styles.tableEmpty}>{error ? '—' : 'Loading…'}</div>
        ) : conversations.length === 0 ? (
          <div className={styles.tableEmpty}>No conversations yet for this dataset.</div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>First question</th>
                <th>User</th>
                <th>Messages</th>
                <th>Started</th>
                <th>Last message</th>
                <th className={styles.actionsCol}></th>
              </tr>
            </thead>
            <tbody>
              {conversations.map(c => (
                <tr key={c.id}>
                  <td className={styles.insightHeadline}>{c.firstQuestion || <span className={styles.mutedCell}>(no question)</span>}</td>
                  <td className={styles.mutedCell}>{c.user || '—'}</td>
                  <td><span className={styles.metricValue}>{c.messageCount}</span></td>
                  <td className={styles.mutedCell}>{formatDateTime(c.startedAt)}</td>
                  <td className={styles.mutedCell}>{formatDateTime(c.lastMessageAt)}</td>
                  <td className={styles.actionsCol}>
                    {c.externalId && c.userId != null && (
                      <div className={styles.rowActions}>
                        <Link
                          className={styles.rowViewBtn}
                          to={`${adminBase}/users/${c.userId}/conversations/${c.externalId}`}
                          aria-label="Open conversation"
                          title="Open this conversation"
                        >
                          <EyeIcon />
                        </Link>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

const APP_STATUS_LABEL: Record<DatasetApp['status'], string> = {
  draft: 'Draft',
  ready: 'Ready',
  active: 'Published',
  archived: 'Archived',
};

/**
 * This project's custom apps — built in Otto or through the AI builder door
 * (MCP) — in one table, origin as a column. Only published apps get the eye:
 * a draft is visible to its creator alone (Otto's rule), so a link to one
 * would open a "not found" for anyone else.
 */
function DatasetAppsPage() {
  const { dataset } = useOutletContext<DatasetOutletContext>();
  const [apps, setApps] = useState<DatasetApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setApps(null);
    setError(null);
    intelligenceAdminService.listApps(dataset.id)
      .then(a => { if (!cancelled) setApps(a); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load apps'); });
    return () => { cancelled = true; };
  }, [dataset.id]);

  const ottoCount = apps?.filter(a => a.origin === 'otto' && a.status !== 'archived').length ?? 0;
  const mcpCount = apps?.filter(a => a.origin === 'mcp' && a.status !== 'archived').length ?? 0;

  return (
    <>
      <h2 className={styles.sectionTitle}>Apps</h2>
      <p className={styles.subtitle}>
        Custom apps for this dataset — built in Otto inside the Intelligence Center, or through the AI builder door
        (MCP) with the client's own AI tool. Drafts are visible only to whoever is building them.
        {apps && apps.length > 0 && ` ${ottoCount} Otto, ${mcpCount} MCP.`}
      </p>
      {error && <div className={styles.statusLineError}>{error}</div>}
      <div className={styles.tableContainer}>
        {apps === null ? (
          <div className={styles.tableEmpty}>{error ? '—' : 'Loading…'}</div>
        ) : apps.length === 0 ? (
          <div className={styles.tableEmpty}>No apps built for this dataset yet.</div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>App</th>
                <th>Built with</th>
                <th>Status</th>
                <th>Created by</th>
                <th>Last build</th>
                <th>Updated</th>
                <th className={styles.actionsCol}></th>
              </tr>
            </thead>
            <tbody>
              {apps.map(app => (
                <tr key={app.id}>
                  <td>
                    <div className={styles.insightHeadline}>{app.title?.en || app.title?.he || app.id}</div>
                    {app.summary?.en && <div className={styles.appSummary}>{app.summary.en}</div>}
                  </td>
                  <td>
                    <span className={`${styles.pill} ${app.origin === 'mcp' ? styles.pillMcp : styles.pillOtto}`}>
                      {app.origin === 'mcp' ? 'MCP' : 'Otto'}
                    </span>
                  </td>
                  <td>
                    <span className={`${styles.pill} ${styles[`appStatus_${app.status}`]}`}>{APP_STATUS_LABEL[app.status]}</span>
                  </td>
                  <td className={styles.mutedCell}>{app.createdBy || '—'}</td>
                  <td className={styles.mutedCell}>
                    {app.lastBuild ? `${app.lastBuild.status === 'succeeded' ? 'OK' : app.lastBuild.status}${app.lastBuild.finishedAt ? ` · ${formatDateTime(app.lastBuild.finishedAt)}` : ''}` : '—'}
                  </td>
                  <td className={styles.mutedCell}>{formatDateTime(app.updatedAt)}</td>
                  <td className={styles.actionsCol}>
                    {app.status === 'active' && (
                      <div className={styles.rowActions}>
                        <a
                          className={styles.rowViewBtn}
                          href={`/${dataset.id}/intelligence/apps/${app.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open app"
                          title="Open this app on the live site (new tab)"
                        >
                          <EyeIcon />
                        </a>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

/** One client's dataset, mounted by DashboardPage at `intelligence/*`. */
export function IntelligenceDatasetSection({ datasetId }: { datasetId: string }) {
  const { datasets, reload } = useDatasetsState();

  return (
    <AdminPage>
      <Routes>
        <Route element={<DatasetLayout datasetId={datasetId} datasets={datasets} reload={reload} />}>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<DatasetOverviewPage />} />
          <Route path="report-settings" element={<ReportSettingsLayout />}>
            <Route index element={<Navigate to="general" replace />} />
            <Route path="general" element={<DatasetConfigPage />} />
            <Route path="prompts" element={<DatasetPromptsPage />} />
            <Route path="quick-questions" element={<DatasetQuickQuestionsPage />} />
          </Route>
          {/* The pages' addresses before they became tabs — old links and bookmarks. */}
          <Route path="config" element={<Navigate to="../report-settings/general" replace />} />
          <Route path="prompts" element={<Navigate to="../report-settings/prompts" replace />} />
          <Route path="quick-questions" element={<Navigate to="../report-settings/quick-questions" replace />} />
          <Route path="insights" element={<DatasetInsightsPage />} />
          <Route path="conversations" element={<DatasetConversationsPage />} />
          <Route path="apps" element={<DatasetAppsPage />} />
        </Route>
      </Routes>
    </AdminPage>
  );
}
