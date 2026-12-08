/**
 * "זמן שמירת מידע" — how long the environment keeps each kind of data, counted
 * from a conversation's last message, before it is deleted automatically; the
 * last automatic deletions and what each removed; "מחיקה עכשיו".
 * One setting for the whole environment, so the same page in every scope.
 * Anyone with access reads; the Lybi team (an every-agent grant) edits — in a
 * window, and a shorter period first says how many conversations the next
 * deletion reaches (ConfirmModal). Nothing resizes: one reserved notice line.
 * Data: GET/PUT /api/manage/retention, POST …/preview, POST …/run
 * (builder/services/dataRetention.js, the same one the Builder MCP uses).
 */

import { useEffect, useState } from 'react';
import type { RetentionKind, RetentionPeriod, RetentionStatus } from '../../../types/manage';
import { ManageApiError, manageService } from '../../../services/manageService';
import { IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { shortWhen } from '../../when';
import { ConfirmModal } from '../../components/ConfirmModal/ConfirmModal';
import { RetentionModal } from './RetentionModal';
import { KIND, R, RETENTION_MENU_LABEL, lastCount, periodLabel } from './retentionCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import f from '../FieldsPage/FieldsPage.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import s from './RetentionPage.module.css';

type Loaded = { key: number; data?: RetentionStatus; error?: unknown };
type Pending = { kind: RetentionKind; period: RetentionPeriod; count: number };
type Notice = { text: string; bad?: boolean };

const KINDS: RetentionKind[] = ['conversations', 'fields', 'context', 'runs'];
const POLL_MS = 4000;
const STATE_CLASS = { done: s.stateDone, failed: s.stateFailed, interrupted: s.stateInterrupted, running: s.stateRunning };

const runError = (err: unknown) => {
  if (!(err instanceof ManageApiError)) return COPY.actionFailed;
  if (err.code === 'running') return R.runNowWhy.running;
  if (err.code === 'nothing_set') return R.runNowWhy.nothing;
  if (err.code === 'not_ready') return R.runNowWhy.notReady;
  if (err.status === 403) return R.notAllowed;
  return COPY.actionFailed;
};

export function RetentionPage() {
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState<RetentionKind | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [askRun, setAskRun] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let alive = true;
    manageService.getRetention()
      .then(data => { if (alive) setLoaded({ key: tick, data }); })
      .catch(error => { if (alive) setLoaded(prev => ({ key: tick, data: prev?.data, error })); });
    return () => { alive = false; };
  }, [tick]);

  const data = loaded?.data;
  const loading = !loaded || loaded.key !== tick;

  // While a deletion runs (here or on another server copy), look again now and then.
  useEffect(() => {
    if (!data?.running) return;
    const t = setTimeout(() => setTick(n => n + 1), POLL_MS);
    return () => clearTimeout(t);
  }, [data]);

  const apply = (next: RetentionStatus, text: string) => { setLoaded({ key: tick, data: next }); setNotice({ text }); };

  const save = async (kind: RetentionKind, period: RetentionPeriod): Promise<string | null> => {
    if (!data) return R.failed;
    const current = data.periods[kind];
    const shorter = period !== null && (current === null || period < current);
    try {
      if (shorter) {
        const { counts } = await manageService.previewRetention({ [kind]: period });
        if (counts[kind] > 0) { setEditing(null); setPending({ kind, period, count: counts[kind] }); return null; }
      }
      apply(await manageService.setRetention({ [kind]: period ?? 'keep' }), R.saved);
      setEditing(null);
      return null;
    } catch (err) {
      return err instanceof ManageApiError && err.status === 403 ? R.notAllowed : R.failed;
    }
  };

  const confirmPending = async () => {
    if (!pending) return;
    apply(await manageService.setRetention({ [pending.kind]: pending.period ?? 'keep' }), R.saved);
    setPending(null);
  };

  const runNow = async () => {
    const next = await manageService.runRetention();
    apply(next, next.running ? R.stillRunning : R.ran);
    setAskRun(false);
  };

  const anySet = !!data && KINDS.some(k => data.periods[k]);
  const runBlocked = !data ? '' : !data.ready ? R.runNowWhy.notReady : !anySet ? R.runNowWhy.nothing : data.running ? R.runNowWhy.running : '';
  const last = data?.lastSweep || null;

  // The one reserved line: what just happened, else what the page is.
  const line = notice
    ? notice.text
    : !data ? ' '
      : !data.ready ? R.notReady
        : !data.canEdit ? R.readOnly
          : data.changedAt ? R.changedBy(shortWhen(data.changedAt), data.changedBy || '') : ' ';

  return (
    <div className={u.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{RETENTION_MENU_LABEL}</h1>
          <span className={p.scopeName}>{R.wholeEnv}</span>
        </div>
        <div className={p.controls}>
          <button type="button" className={p.refresh} onClick={() => { setNotice(null); setTick(n => n + 1); }} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.refresh}</span>
          </button>
        </div>
      </header>

      {!data ? (
        <div className={p.message}>{loaded?.error ? COPY.loadFailed : COPY.loading}</div>
      ) : (
        <>
          <p className={f.line} title={R.lineTip}>{R.line}</p>
          <p className={`${f.notice} ${notice?.bad || (!notice && !data.ready) ? f.noticeBad : ''}`} role="status">{line}</p>

          <section className={`${p.card} ${u.card} ${loading ? p.stale : ''}`}>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${f.table}`}>
                <thead>
                  <tr>
                    <th className={s.cKind}>{R.colKind}</th>
                    <th className={s.cPeriod}>{R.colPeriod}</th>
                    <th>{R.colLast}</th>
                    {data.canEdit && <th className={s.cEdit} aria-label={R.edit} />}
                  </tr>
                </thead>
                <tbody>
                  {KINDS.map(k => {
                    const ran = last && last.periods[k] ? last.totals[k] : null;
                    return (
                      <tr key={k}>
                        <td data-label={R.colKind}>
                          <span className={s.kindName}>{KIND[k].label}</span>
                          <span className={s.kindSub}>{KIND[k].sub}</span>
                        </td>
                        <td data-label={R.colPeriod}><span className={`${f.pill} ${data.periods[k] ? f.pillSet : ''}`}>{periodLabel(data.periods[k])}</span></td>
                        <td data-label={R.colLast} className={`${s.num} ${ran === null ? s.none : ''}`}>
                          {ran === null ? '—' : `${lastCount(k, ran)} · ${shortWhen(last!.at)}`}
                        </td>
                        {data.canEdit && (
                          <td className={s.cEdit}>
                            <button type="button" className={u.act} onClick={() => { setNotice(null); setEditing(k); }}>{R.edit}</button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className={`${p.card} ${u.card} ${loading ? p.stale : ''}`}>
            <div className={`${p.cardHead} ${s.sweepHead}`}>
              <h2 className={p.cardTitle}>{R.sweepTitle}</h2>
              <div className={s.sweepMeta}>
                <span>{data.auto ? R.every(data.everyHours) : R.autoOff}</span>
                <span>{last ? `${R.last}: ${shortWhen(last.at)} · ${R.state[last.state]}` : R.never}</span>
              </div>
              {data.canEdit && (
                <button type="button" className={`${c.confirm} ${s.run}`} disabled={!!runBlocked} title={runBlocked || undefined}
                  onClick={() => { setNotice(null); setAskRun(true); }}>
                  {data.running ? R.state.running : R.runNow}
                </button>
              )}
            </div>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${s.history}`}>
                <thead>
                  <tr>
                    <th className={s.cWhen}>{R.colWhen}</th>
                    <th className={s.cHow}>{R.colHow}</th>
                    {KINDS.map(k => <th key={k} className={s.cNum}>{KIND[k].label}</th>)}
                    <th className={s.cState}>{R.colState}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sweeps.length === 0 ? (
                    <tr className={u.emptyRow}><td colSpan={7}>{R.never}</td></tr>
                  ) : data.sweeps.map(w => (
                    <tr key={w.id}>
                      <td data-label={R.colWhen}>{shortWhen(w.at)}</td>
                      <td data-label={R.colHow}><span className={s.clip} title={w.trigger === 'manual' ? w.actor : undefined}>{w.trigger === 'manual' ? R.manual(w.actor) : R.auto}</span></td>
                      {KINDS.map(k => (
                        <td key={k} data-label={KIND[k].label} className={`${s.num} ${w.periods[k] ? '' : s.none}`}>
                          {w.periods[k] ? w.totals[k].toLocaleString('he-IL') : '—'}
                        </td>
                      ))}
                      <td data-label={R.colState}><span className={`${s.state} ${STATE_CLASS[w.state]}`} title={w.error || undefined}>{R.state[w.state]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {editing && data && (
        <RetentionModal key={editing} kind={editing} current={data.periods[editing]} choices={data.choices}
          onSave={period => save(editing, period)} onClose={() => setEditing(null)} />
      )}
      {pending && (
        <ConfirmModal
          title={R.confirmTitle(KIND[pending.kind].label, periodLabel(pending.period))}
          body={R.confirmBody(pending.kind, pending.count)}
          confirmLabel={R.confirmSave}
          danger
          onConfirm={confirmPending}
          onClose={() => setPending(null)}
          failText={err => (err instanceof ManageApiError && err.status === 403 ? R.notAllowed : R.failed)}
        />
      )}
      {askRun && (
        <ConfirmModal
          title={R.runTitle}
          body={R.runBody}
          confirmLabel={R.runConfirm}
          danger
          onConfirm={runNow}
          onClose={() => setAskRun(false)}
          failText={runError}
        />
      )}
    </div>
  );
}
