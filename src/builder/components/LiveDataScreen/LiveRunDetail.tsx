/**
 * LiveRunDetail — one live-data run in full: the facts, every log line,
 * and the text it wrote. Shared by the Builder's run modal and
 * Admin → Live data, so a run reads the same wherever it is opened.
 *
 * Reads `GET /api/live-data/runs/:id` (the list rows carry no log) and
 * re-reads every few seconds while the run is still going.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { Modal } from '../Modal/Modal';
import { fetchLiveRun } from '../../state/liveDataApi';
import type { LiveRun } from '../../types';
import { STATUS_LABEL, STATUS_TIP, STATUS_TONE, TRIGGER_LABEL, clock, cost, duration, num, when } from './liveFormat';
import trg from '../TriggersScreen/TriggersScreen.module.css';
import styles from './LiveRunDetail.module.css';

const POLL_MS = 3000;

export function LiveRunDetail({ runId, seed }: { runId: string; seed?: LiveRun | null }) {
  const [run, setRun] = useState<LiveRun | null>(seed && seed.id === runId ? seed : null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchLiveRun(runId)
      .then(r => { if (!cancelled) { setRun(r); setError(null); } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); });
    return () => { cancelled = true; };
  }, [runId, tick]);

  const running = run?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setTick(n => n + 1), POLL_MS);
    return () => clearInterval(t);
  }, [running]);

  if (!run) {
    return <div className={styles.loading}>{error || 'Loading…'}</div>;
  }

  const tokens = run.inputTokens != null || run.outputTokens != null
    ? `${num(run.inputTokens)} in · ${num(run.outputTokens)} out`
    : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.facts}>
        <Fact label="Status">
          <span className={`${trg.pill} ${trg[STATUS_TONE[run.status]]}`} title={STATUS_TIP[run.status]}>
            {STATUS_LABEL[run.status]}
          </span>
        </Fact>
        <Fact label="Started">{when(run.startedAt)}</Fact>
        <Fact label="Took">{running ? 'still running' : duration(run.durationMs)}</Fact>
        <Fact label="By">{TRIGGER_LABEL[run.trigger]}{run.startedBy ? ` · ${run.startedBy}` : ''}</Fact>
        <Fact label="Items read">{num(run.itemsRead)}</Fact>
        <Fact label="Model">{run.model || 'not called'}</Fact>
        <Fact label="Tokens">{tokens || '—'}</Fact>
        <Fact label="Cost">{cost(run.costUsd)}</Fact>
        {run.error && (
          <div className={`${styles.fact} ${styles.factWide}`}>
            <span className={styles.factLabel}>Error{run.errorCode ? ` · ${run.errorCode}` : ''}</span>
            <span className={`${styles.factValue} ${styles.factDanger}`} dir="auto">{run.error}</span>
          </div>
        )}
      </div>

      <div className={styles.sectionHead}>
        Log <span className={styles.count}>{run.log?.length ?? 0}</span>
      </div>
      <div className={styles.log}>
        {(run.log ?? []).length === 0 && <div className={styles.empty}>{error || 'No log lines.'}</div>}
        {(run.log ?? []).map((l, i) => (
          <div key={i} className={`${styles.logLine} ${styles[`lv_${l.level}`] ?? ''}`}
            title={l.data ? JSON.stringify(l.data, null, 2) : undefined}>
            <span className={styles.logAt}>{clock(l.at)}</span>
            <span className={styles.logStep}>{l.step}</span>
            <span className={styles.logMsg} dir="auto">{l.message}</span>
          </div>
        ))}
      </div>

      <div className={styles.sectionHead}>
        Text it wrote
        {run.truncated && <span className={styles.cut} title="Cut to the source's character cap">cut</span>}
      </div>
      <pre className={styles.output} dir="auto">
        {run.output || (run.status === 'unchanged' ? 'Nothing new — the text stayed as it was.' : running ? '…' : 'No text.')}
      </pre>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      <span className={styles.factValue}>{children}</span>
    </div>
  );
}

/** The Builder's modal around it. */
export function LiveRunModal({ runId, title, seed, onClose }: {
  runId: string;
  title: string;
  seed?: LiveRun | null;
  onClose: () => void;
}) {
  return (
    <Modal open onClose={onClose} width={760} title={title} badge="Run">
      <LiveRunDetail runId={runId} seed={seed} />
    </Modal>
  );
}
