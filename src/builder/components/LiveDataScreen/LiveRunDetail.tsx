/**
 * LiveRunDetail — one live-data run in full: the facts, every log line,
 * and the text it wrote. Shared by the Builder's run modal and
 * Admin → Live data, so a run reads the same wherever it is opened.
 *
 * Reads `GET /api/live-data/runs/:id` (the list rows carry no log) and
 * re-reads every few seconds while the run is still going.
 *
 * The management center (/lybi/manage → מידע חי) shows the same component
 * with its own words (`text`, Hebrew) and its own door (`load`, the manage
 * API and its sign-in) — the Builder passes neither and stays as it is.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { Modal } from '../Modal/Modal';
import { fetchLiveRun } from '../../state/liveDataApi';
import type { LiveRun } from '../../types';
import { LIVE_RUN_TEXT_EN, STATUS_TONE, clock, cost, num, type LiveRunDetailText } from './liveFormat';
import trg from '../TriggersScreen/TriggersScreen.module.css';
import styles from './LiveRunDetail.module.css';

const POLL_MS = 3000;

export function LiveRunDetail({ runId, seed, text: t = LIVE_RUN_TEXT_EN, load = fetchLiveRun }: {
  runId: string;
  seed?: LiveRun | null;
  /** The words (default: the Builder's English). */
  text?: LiveRunDetailText;
  /** How to read the full run (default: the Builder's /api/live-data/runs/:id). Keep it stable. */
  load?: (runId: string) => Promise<LiveRun>;
}) {
  const [run, setRun] = useState<LiveRun | null>(seed && seed.id === runId ? seed : null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    load(runId)
      .then(r => { if (!cancelled) { setRun(r); setError(null); } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); });
    return () => { cancelled = true; };
  }, [runId, tick, load]);

  const running = run?.status === 'running';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setTick(n => n + 1), POLL_MS);
    return () => clearInterval(t);
  }, [running]);

  if (!run) {
    return <div className={styles.loading}>{error || t.loading}</div>;
  }

  const tokens = run.inputTokens != null || run.outputTokens != null
    ? t.tokensValue(num(run.inputTokens), num(run.outputTokens))
    : null;

  return (
    <div className={styles.wrap}>
      <div className={styles.facts}>
        <Fact label={t.status}>
          <span className={`${trg.pill} ${trg[STATUS_TONE[run.status]]}`} title={t.statusTip[run.status]}>
            {t.statusLabel[run.status]}
          </span>
        </Fact>
        <Fact label={t.started}>{t.when(run.startedAt)}</Fact>
        <Fact label={t.took}>{running ? t.stillRunning : t.duration(run.durationMs)}</Fact>
        <Fact label={t.by}>{t.trigger[run.trigger]}{run.startedBy ? ` · ${run.startedBy}` : ''}</Fact>
        <Fact label={t.itemsRead}>{num(run.itemsRead)}</Fact>
        <Fact label={t.model}>{run.model || t.notCalled}</Fact>
        <Fact label={t.tokens}>{tokens || '—'}</Fact>
        <Fact label={t.cost}>{cost(run.costUsd)}</Fact>
        {run.error && (
          <div className={`${styles.fact} ${styles.factWide}`}>
            <span className={styles.factLabel}>{t.error}{run.errorCode ? ` · ${run.errorCode}` : ''}</span>
            <span className={`${styles.factValue} ${styles.factDanger}`} dir="auto">{run.error}</span>
          </div>
        )}
      </div>

      <div className={styles.sectionHead}>
        {t.log} <span className={styles.count}>{run.log?.length ?? 0}</span>
      </div>
      <div className={styles.log}>
        {(run.log ?? []).length === 0 && <div className={styles.empty}>{error || t.noLog}</div>}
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
        {t.wrote}
        {run.truncated && <span className={styles.cut} title={t.cutTip}>{t.cut}</span>}
      </div>
      <pre className={styles.output} dir="auto">
        {run.output || (run.status === 'unchanged' ? t.unchanged : running ? '…' : t.noText)}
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
