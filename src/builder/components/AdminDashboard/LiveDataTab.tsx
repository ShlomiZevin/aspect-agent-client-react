/**
 * LiveDataTab — Admin → Live data (#1058).
 *
 *   left   the agent's live-data runs, newest first, filterable by source
 *   right  the selected run in full (the same LiveRunDetail the Builder's
 *          run modal shows) + "Open in Builder" to its source screen
 *
 * Re-reads every few seconds while any run is still going. Styles are the
 * Conversations tab's own, like Simulations, so the screens read as one
 * family.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchLiveRuns, fetchLiveSources, isLiveDataMissing } from '../../state/liveDataApi';
import type { LiveRun, LiveSource } from '../../types';
import { LiveRunDetail } from '../LiveDataScreen/LiveRunDetail';
import { STATUS_LABEL, STATUS_TIP, TRIGGER_LABEL, cost, duration, when } from '../LiveDataScreen/liveFormat';
import convStyles from './ConversationsTab.module.css';
import styles from './LiveDataTab.module.css';

const POLL_MS = 3000;

export function LiveDataTab({ agentSlug }: { agentSlug: string }) {
  const [sources, setSources] = useState<LiveSource[]>([]);
  const [runs, setRuns] = useState<LiveRun[] | null>(null);
  const [filter, setFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchLiveSources(agentSlug),
      fetchLiveRuns(agentSlug, { source: filter || undefined, limit: 100 }),
    ])
      .then(([s, r]) => {
        if (cancelled) return;
        setSources(s.sources);
        setRuns(r);
        setError(null);
        setMissing(null);
      })
      .catch(e => {
        if (cancelled) return;
        if (isLiveDataMissing(e)) setMissing((e as Error).message);
        else setError(e instanceof Error ? e.message : String(e));
        setRuns(prev => prev ?? []);
      });
    return () => { cancelled = true; };
  }, [agentSlug, filter, tick]);

  const anyLive = sources.some(s => s.running) || !!runs?.some(r => r.status === 'running');
  useEffect(() => {
    if (!anyLive) return;
    const t = setInterval(() => setTick(n => n + 1), POLL_MS);
    return () => clearInterval(t);
  }, [anyLive]);

  const selected = runs?.find(r => r.id === selectedId) ?? null;
  const nameOf = (r: LiveRun) => r.sourceName || sources.find(s => s.id === r.sourceId)?.name || r.sourceKey || 'Source';
  const keyOf = (r: LiveRun) => r.sourceKey || sources.find(s => s.id === r.sourceId)?.key || '';

  return (
    <div className={convStyles.wrap}>
      <aside className={convStyles.list}>
        <div className={convStyles.listHead}>
          <span className={convStyles.listTitle}>Live data</span>
          <button type="button" className={convStyles.refresh} onClick={() => setTick(n => n + 1)} title="Refresh">↻</button>
        </div>
        <div className={styles.filterRow}>
          <select className={styles.filter} value={filter} onChange={e => { setFilter(e.target.value); setSelectedId(null); }}
            aria-label="Source">
            <option value="">All sources</option>
            {sources.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}
          </select>
        </div>
        {error && <div className={convStyles.error}>{error}</div>}
        {missing && <div className={convStyles.empty}>{missing}</div>}
        {!missing && runs !== null && runs.length === 0 && !error && (
          <div className={convStyles.empty}>No runs yet.</div>
        )}
        <div className={convStyles.listScroll}>
          {(runs ?? []).map(r => (
            <button
              key={r.id}
              type="button"
              className={`${convStyles.row} ${r.id === selectedId ? convStyles.rowActive : ''}`}
              onClick={() => setSelectedId(r.id)}
            >
              <div className={convStyles.rowName} dir="auto">{nameOf(r)}</div>
              <div className={convStyles.rowMeta}>
                <span>{TRIGGER_LABEL[r.trigger]}</span>
                <span className={convStyles.dot}>·</span>
                <span>{r.itemsRead != null ? `${r.itemsRead} items` : '—'}</span>
                <span className={convStyles.dot}>·</span>
                <span>{cost(r.costUsd)}</span>
                <span className={convStyles.dot}>·</span>
                <span>{r.status === 'running' ? 'running' : duration(r.durationMs)}</span>
              </div>
              <div className={convStyles.rowFoot}>
                <span className={convStyles.rowTime}>{when(r.startedAt)}{r.startedBy ? ` · ${r.startedBy}` : ''}</span>
                <span className={`${styles.status} ${styles[`status_${r.status}`]}`} title={STATUS_TIP[r.status]}>
                  {STATUS_LABEL[r.status]}
                </span>
              </div>
              {r.error && <div className={styles.rowErr} title={r.error} dir="auto">{r.error}</div>}
            </button>
          ))}
        </div>
      </aside>

      <section className={convStyles.detail}>
        {!selected ? (
          <div className={convStyles.detailEmpty}>
            {runs && runs.length > 0 ? 'Pick a run to see its log and the text it wrote.' : 'Runs appear here with their log and the text they wrote.'}
          </div>
        ) : (
          <>
            <div className={convStyles.detailHead}>
              <span className={convStyles.detailTitle} dir="auto">{nameOf(selected)} · {when(selected.startedAt)}</span>
              <span className={convStyles.detailSpacer} />
              {keyOf(selected) && (
                <Link className={convStyles.exportBtn + ' ' + styles.openLink}
                  to={`/${agentSlug}/builder/live-data/${encodeURIComponent(keyOf(selected))}`}>
                  Open in Builder
                </Link>
              )}
            </div>
            <div className={styles.body}>
              <LiveRunDetail key={selected.id} runId={selected.id} seed={selected} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
