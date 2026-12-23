/**
 * LiveDataScreen — the agent's live sources (#1058): outside information
 * brought in on a schedule, read by prompts through `{{live:KEY}}`.
 *
 * Route: `/:agent/builder/live-data[/:sourceKey]`. Laid out like the
 * Triggers screen — a lane of chips, the add-card, the type picker — with
 * the selected source's latest text and runs underneath. Sources are NOT
 * in the agent document (no versions): they are read and saved through
 * /api/live-data, never through BuilderContext's doc.
 *
 * While any source is running the screen re-reads every few seconds, so a
 * run started by the clock, the MCP or "Run now" shows without a reload.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useBuilder } from '../../state/BuilderContext';
import {
  fetchLiveRuns, fetchLiveSources, fetchLiveTypes, isLiveDataMissing, runLiveSource, updateLiveSource,
} from '../../state/liveDataApi';
import { setLiveSourcesCache } from '../../state/useLiveSources';
import type { LiveReaderKind, LiveRun, LiveSource, LiveSourceType } from '../../types';
import { LiveSourceCard, TokenChip } from './LiveSourceCard';
import { AddLiveSourceModal } from './AddLiveSourceModal';
import { LiveSourceSettings } from './LiveSourceSettings';
import { LiveRunModal } from './LiveRunDetail';
import {
  STATUS_LABEL, STATUS_TIP, STATUS_TONE, TRIGGER_LABEL, cost, duration, relative, when,
} from './liveFormat';
import trg from '../TriggersScreen/TriggersScreen.module.css';
import styles from './LiveDataScreen.module.css';

const POLL_MS = 3000;
const DEFAULT_COLOR = '#0f766e';

export function LiveDataScreen() {
  const { doc } = useBuilder();
  const agent = doc.agents[0];
  const slug = agent?.slug;
  const navigate = useNavigate();
  const { sourceKey } = useParams<{ sourceKey?: string }>();

  const [sources, setSources] = useState<LiveSource[] | null>(null);
  const [types, setTypes] = useState<LiveSourceType[] | null>(null);
  const [readers, setReaders] = useState<LiveReaderKind[]>([]);
  const [missing, setMissing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce(n => n + 1), []);

  const [picking, setPicking] = useState(false);
  /** The settings modal: a type to create from, or a source to edit. */
  const [editing, setEditing] = useState<{ type: LiveSourceType; source: LiveSource | null } | null>(null);
  /** A run this screen started and is following until it ends. */
  const [following, setFollowing] = useState<{ key: string; runId: string; since: number } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  // Types once.
  useEffect(() => {
    let cancelled = false;
    fetchLiveTypes()
      .then(r => { if (!cancelled) { setTypes(r.types); setReaders(r.readers); } })
      .catch(e => {
        if (cancelled) return;
        setTypes([]);
        if (isLiveDataMissing(e)) setMissing((e as Error).message);
      });
    return () => { cancelled = true; };
  }, []);

  // Sources: on open, after every write, and on the poll.
  const inFlight = useRef<string | null>(null);
  useEffect(() => {
    if (!slug) return;
    const k = `${slug}:${nonce}`;
    if (inFlight.current === k) return;
    inFlight.current = k;
    (async () => {
      try {
        const r = await fetchLiveSources(slug);
        setSources(r.sources);
        setLiveSourcesCache(slug, r.sources);
        // Stop following a run its source no longer shows as running
        // (a short grace: the run may not have been claimed yet).
        setFollowing(f => {
          if (!f) return f;
          const src = r.sources.find(x => x.key === f.key);
          return !src || (!src.running && Date.now() - f.since > 10_000) ? null : f;
        });
        setError(null);
        setMissing(null);
      } catch (e) {
        if (isLiveDataMissing(e)) setMissing((e as Error).message);
        else setError(e instanceof Error ? e.message : String(e));
        setSources(prev => prev ?? []);
      }
    })();
  }, [slug, nonce]);

  const list = useMemo(() => sources ?? [], [sources]);
  const selected = list.find(s => s.key === sourceKey) ?? (sourceKey ? null : list[0] ?? null);

  // Runs of the selected source.
  const [runsFor, setRunsFor] = useState<{ key: string; runs: LiveRun[] } | null>(null);
  const selectedKey = selected?.key;
  const runs = runsFor && runsFor.key === selectedKey ? runsFor.runs : null;
  useEffect(() => {
    if (!slug || !selectedKey) return;
    let cancelled = false;
    fetchLiveRuns(slug, { source: selectedKey, limit: 50 })
      .then(r => {
        if (cancelled) return;
        setRunsFor({ key: selectedKey, runs: r });
        // Stop following once its run is recorded as ended.
        setFollowing(f => (f && r.some(x => x.id === f.runId && x.status !== 'running') ? null : f));
      })
      .catch(() => { /* keep the last list; the sources poll reports errors */ });
    return () => { cancelled = true; };
  }, [slug, selectedKey, nonce]);

  const anyRunning = list.some(s => s.running) || !!following;
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(reload, POLL_MS);
    return () => clearInterval(t);
  }, [anyRunning, reload]);

  const [openRun, setOpenRun] = useState<LiveRun | null>(null);

  if (!agent || !slug) return null;

  const colorOf = (typeId: string) => types?.find(t => t.typeId === typeId)?.color ?? DEFAULT_COLOR;
  const typeOf = (typeId: string) => types?.find(t => t.typeId === typeId) ?? null;

  const replaceSource = (next: LiveSource) => {
    setSources(prev => {
      const arr = prev ?? [];
      const out = arr.some(s => s.key === next.key) ? arr.map(s => (s.key === next.key ? next : s)) : [...arr, next];
      setLiveSourcesCache(slug, out);
      return out;
    });
  };

  const toggle = async (src: LiveSource) => {
    replaceSource({ ...src, enabled: !src.enabled });
    try {
      replaceSource(await updateLiveSource(slug, src.key, { enabled: !src.enabled }));
    } catch (e) {
      replaceSource(src);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const runNow = async (src: LiveSource) => {
    setRunError(null);
    try {
      const r = await runLiveSource(slug, src.key);
      setFollowing({ key: src.key, runId: r.runId, since: Date.now() });
      reload();
    } catch (e) {
      setRunError(e instanceof Error ? e.message : String(e));
    }
  };

  const select = (key: string) => navigate(`/${slug}/builder/live-data/${encodeURIComponent(key)}`);

  const selectedRunning = !!selected && (!!selected.running || following?.key === selected.key);
  const selectedType = selected ? typeOf(selected.typeId) : null;

  return (
    <div className={trg.screen}>
      <div className={trg.headRow}>
        <div>
          <h1 className={trg.h1}>Live data</h1>
          <p className={trg.sub}>Outside information your prompts read through {'{{live:…}}'}.</p>
        </div>
      </div>

      {missing ? (
        <div className={styles.missing}>{missing}</div>
      ) : (
        <>
          <div className={trg.lane}>
            <div className={trg.laneHead}>
              <span className={trg.laneName}>Sources</span>
              <span className={trg.laneCount}>{list.length}</span>
              <span className={styles.laneErr} title={error ?? undefined}>{error}</span>
            </div>
            <div className={trg.cards}>
              {list.map(src => (
                <LiveSourceCard
                  key={src.key}
                  source={src}
                  color={colorOf(src.typeId)}
                  selected={selected?.key === src.key}
                  onSelect={() => select(src.key)}
                  onToggle={() => void toggle(src)}
                />
              ))}
              <button className={`${trg.addCard} ${styles.addCard}`} onClick={() => setPicking(true)} title="Add a live source">
                <span className={trg.addPlus}>+</span>
                <span className={trg.addLabel}>Add source</span>
              </button>
            </div>
            {sources !== null && list.length === 0 && (
              <p className={trg.laneEmpty}>No live sources yet — add one, then paste its token into a prompt.</p>
            )}
          </div>

          {selected && (
            <div className={styles.detail}>
              <div className={styles.detailHead}>
                <span className={styles.detailIcon}>{selected.icon}</span>
                <span className={styles.detailName} dir="auto">{selected.name}</span>
                <TokenChip token={selected.token} />
                <span className={styles.detailMeta}>
                  {selected.enabled
                    ? <>{selected.scheduleText}{selected.nextRunAt ? ` · next ${relative(selected.nextRunAt)}` : ''}</>
                    : 'Off — runs only when you press Run now'}
                </span>
                <span className={trg.spacer} />
                <span className={styles.runErr} title={runError ?? undefined}>{runError}</span>
                <button type="button" className={trg.ghostBtn} disabled={!selectedType}
                  onClick={() => selectedType && setEditing({ type: selectedType, source: selected })}>
                  Settings
                </button>
                <button type="button" className={`${trg.primaryBtn} ${styles.runBtn}`} disabled={selectedRunning}
                  onClick={() => void runNow(selected)}
                  title="Read the inputs now; the model writes only if something changed">
                  {selectedRunning ? 'Running…' : 'Run now'}
                </button>
              </div>

              <div className={styles.cols}>
                <section className={styles.panel}>
                  <div className={styles.panelHead}>
                    <span className={styles.panelTitle}>Latest text</span>
                    <span className={styles.panelSub}>
                      {selected.contentAt
                        ? `${when(selected.contentAt)} · ${selected.contentChars.toLocaleString('en-US')} / ${selected.maxChars.toLocaleString('en-US')} characters`
                        : 'Nothing written yet'}
                    </span>
                    {selected.truncated && (
                      <span className={`${trg.pill} ${trg.pillWarn}`}
                        title={`The model wrote ${selected.truncated.from.toLocaleString('en-US')} characters; the agent gets the first ${selected.truncated.to.toLocaleString('en-US')}. Raise Max length in Settings, or ask the prompt for less.`}>
                        cut from {selected.truncated.from.toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                  <pre className={styles.text} dir="auto">
                    {selected.content || (selected.running ? 'The first run is reading its inputs…' : 'Nothing yet — press Run now.')}
                  </pre>
                </section>

                <section className={`${styles.panel} ${styles.runsPanel}`}>
                  <div className={styles.panelHead}>
                    <span className={styles.panelTitle}>Runs</span>
                    <span className={trg.laneCount}>{runs?.length ?? 0}</span>
                  </div>
                  <div className={styles.runs}>
                    {runs !== null && runs.length === 0 && <div className={styles.runsEmpty}>No runs yet.</div>}
                    {(runs ?? []).map(r => (
                      <button key={r.id} type="button" className={styles.runRow} onClick={() => setOpenRun(r)}>
                        <span className={styles.runTop}>
                          <span className={`${trg.pill} ${trg[STATUS_TONE[r.status]]}`} title={STATUS_TIP[r.status]}>
                            {STATUS_LABEL[r.status]}
                          </span>
                          <span className={styles.runWhen}>{when(r.startedAt)}</span>
                          <span className={styles.runBy} title={r.startedBy ?? undefined}>
                            {TRIGGER_LABEL[r.trigger]}{r.startedBy ? ` · ${r.startedBy}` : ''}
                          </span>
                        </span>
                        <span className={styles.runFacts}>
                          {r.itemsRead != null ? `${r.itemsRead} items` : '—'}
                          {' · '}{r.model || 'no model call'}
                          {' · '}{cost(r.costUsd)}
                          {' · '}{r.status === 'running' ? 'running' : duration(r.durationMs)}
                        </span>
                        {r.error && <span className={styles.runErrLine} dir="auto" title={r.error}>{r.error}</span>}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}
          {sourceKey && sources !== null && !selected && (
            <p className={trg.laneEmpty}>No live source "{sourceKey}" on this agent.</p>
          )}
        </>
      )}

      <AddLiveSourceModal
        open={picking}
        types={types}
        onClose={() => setPicking(false)}
        onPick={type => setEditing({ type, source: null })}
      />

      {editing && (
        <LiveSourceSettings
          agentSlug={slug}
          type={editing.type}
          readers={readers}
          source={editing.source}
          takenKeys={list.map(s => s.key)}
          onClose={() => setEditing(null)}
          onSaved={saved => {
            replaceSource(saved);
            setEditing(null);
            if (!editing.source) select(saved.key);
            reload();
          }}
          onDeleted={key => {
            setSources(prev => {
              const out = (prev ?? []).filter(s => s.key !== key);
              setLiveSourcesCache(slug, out);
              return out;
            });
            setEditing(null);
            navigate(`/${slug}/builder/live-data`);
          }}
        />
      )}

      {openRun && (
        <LiveRunModal
          runId={openRun.id}
          seed={openRun}
          title={`${selected?.name ?? openRun.sourceName ?? 'Run'} · ${when(openRun.startedAt)}`}
          onClose={() => setOpenRun(null)}
        />
      )}
    </div>
  );
}
