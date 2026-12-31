/**
 * "זמן שמירת מידע" — how long each agent keeps each kind of data, counted from
 * a conversation's last message, before it is deleted automatically (#1118).
 *
 *   all agents  one row per agent: its four periods and its last deletion; a
 *               row opens that agent (a deleted agent that still has periods
 *               opens here, by its id)
 *   one agent   its periods, its last deletions and what each removed, who
 *               changed what, "מחיקה עכשיו" — for this agent only
 *
 * Whoever may open the agent reads; the Lybi team (an every-agent grant) edits
 * in a window. A shorter period always asks first, with exactly what goes now
 * (ConfirmModal); the server counts again and refuses when there is more.
 * Nothing resizes: one reserved notice line.
 * Data: /api/manage/retention (builder/services/dataRetention.js, the same one
 * the Builder MCP uses).
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type {
  RetentionAgentRef, RetentionCount, RetentionCounts, RetentionKind, RetentionOverview, RetentionPeriod, RetentionShared, RetentionStatus,
} from '../../../types/manage';
import { ManageApiError, manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import { IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { scopePath } from '../../links';
import { shortWhen } from '../../when';
import { ConfirmModal } from '../../components/ConfirmModal/ConfirmModal';
import { RetentionModal } from './RetentionModal';
import { KIND, R, RETENTION_MENU_LABEL, confirmLines, lastCount, periodLabel } from './retentionCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import f from '../FieldsPage/FieldsPage.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import s from './RetentionPage.module.css';

type Loaded<T> = { key: number; data?: T; error?: unknown };
type Pending = { kind: RetentionKind; period: number; count: RetentionCount };

const KINDS: RetentionKind[] = ['conversations', 'fields', 'context', 'runs'];
const POLL_MS = 4000;
const STATE_CLASS = { done: s.stateDone, failed: s.stateFailed, interrupted: s.stateInterrupted, running: s.stateRunning };
/** A deleted agent has no scope of its own: it opens on the "all" page. */
const DELETED_PARAM = 'agent';

/** Load, and look again now and then while a deletion runs (here or on another server copy). */
function useRetention<T extends RetentionShared>(load: () => Promise<T>) {
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  useEffect(() => {
    let alive = true;
    load()
      .then(data => { if (alive) setLoaded({ key: tick, data }); })
      .catch(error => { if (alive) setLoaded(prev => ({ key: tick, data: prev?.data, error })); });
    return () => { alive = false; };
  }, [tick, load]);
  const data = loaded?.data;
  useEffect(() => {
    if (!data?.running) return;
    const t = setTimeout(() => setTick(n => n + 1), POLL_MS);
    return () => clearTimeout(t);
  }, [data]);
  return {
    data, error: loaded?.error, loading: !loaded || loaded.key !== tick,
    refresh: () => setTick(n => n + 1),
    replace: (next: T) => setLoaded({ key: tick, data: next }),
  };
}

function Header({ name, loading, onRefresh, back }: { name: string; loading: boolean; onRefresh: () => void; back?: string }) {
  return (
    <header className={p.head}>
      <div className={p.titleBlock}>
        <h1 className={p.title}>{RETENTION_MENU_LABEL}</h1>
        <span className={p.scopeName} dir="auto">{name}</span>
      </div>
      <div className={p.controls}>
        {back && <Link className={u.act} to={back}>{R.back}</Link>}
        <button type="button" className={p.refresh} onClick={onRefresh} title={COPY.refresh}>
          <IconRefresh size={14} className={loading ? p.spin : undefined} />
          <span>{COPY.refresh}</span>
        </button>
      </div>
    </header>
  );
}

const Period = ({ value }: { value: RetentionPeriod }) => <span className={`${f.pill} ${value ? f.pillSet : ''}`}>{periodLabel(value)}</span>;
/** What stops every deletion, in words (null = nothing does). */
const stopped = (d: RetentionShared) => (d.oldSetting ? R.oldSetting : !d.ready ? R.notReady : null);

// ─── All agents ───────────────────────────────────────────────────────

const loadAll = () => manageService.getRetentionOverview();

function AllAgents() {
  const navigate = useNavigate();
  const { data, error, loading, refresh } = useRetention<RetentionOverview>(loadAll);
  const pathOf = (a: RetentionOverview['agents'][number]) => (a.deleted || !a.slug
    ? `${scopePath('all', 'retention')}?${new URLSearchParams({ [DELETED_PARAM]: a.id })}`
    : scopePath(a.slug, 'retention'));
  return (
    <div className={u.page}>
      <Header name={R.allAgents} loading={loading} onRefresh={refresh} />
      {!data ? (
        <div className={p.message}>{error ? COPY.loadFailed : COPY.loading}</div>
      ) : (
        <>
          <p className={f.line} title={R.lineTip}>{R.line}</p>
          <p className={`${f.notice} ${stopped(data) ? f.noticeBad : ''}`} role="status">{stopped(data) || ' '}</p>
          <section className={`${p.card} ${u.card} ${loading ? p.stale : ''}`}>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${s.history}`}>
                <thead>
                  <tr>
                    <th className={s.cAgent}>{R.colAgent}</th>
                    {KINDS.map(k => <th key={k} className={s.cAgentPeriod}>{KIND[k].label}</th>)}
                    <th>{R.colLast}</th>
                  </tr>
                </thead>
                <tbody>
                  {!data.agents.length ? <tr className={u.emptyRow}><td colSpan={6}>{R.noAgents}</td></tr> : data.agents.map(a => {
                    const mark = a.deleted ? R.deletedAgent : a.archived ? R.archivedAgent : a.test ? R.testAgent : '';
                    return (
                      <tr key={a.id} className={s.open} title={R.open} onClick={() => navigate(pathOf(a))}>
                        <td data-label={R.colAgent}>
                          <Link className={`${s.kindName} ${s.clip} ${s.agentLink}`} dir="auto" to={pathOf(a)} onClick={e => e.stopPropagation()}>{a.name}</Link>
                          {mark && <span className={s.kindSub}>{mark}</span>}
                        </td>
                        {KINDS.map(k => <td key={k} data-label={KIND[k].label}><Period value={a.periods[k]} /></td>)}
                        <td data-label={R.colLast} className={a.lastSweep ? s.num : s.none}>
                          {a.lastSweep ? `${shortWhen(a.lastSweep.at)} · ${R.state[a.lastSweep.state]}` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// ─── One agent ────────────────────────────────────────────────────────

const runError = (err: unknown) => {
  if (!(err instanceof ManageApiError)) return COPY.actionFailed;
  if (err.code === 'running') return R.runNowWhy.running;
  if (err.code === 'nothing_set') return R.runNowWhy.nothing;
  if (err.code === 'not_ready') return R.runNowWhy.notReady;
  if (err.code === 'old_setting') return R.runNowWhy.oldSetting;
  if (err.status === 403) return R.notAllowed;
  return COPY.actionFailed;
};
const saveError = (err: unknown) => {
  if (!(err instanceof ManageApiError)) return R.failed;
  if (err.code === 'confirm_needed') return R.grew;
  return err.status === 403 ? R.notAllowed : R.failed;
};

function OneAgent({ agent, back }: { agent: RetentionAgentRef; back?: string }) {
  const ref = 'slug' in agent ? `s:${agent.slug}` : `i:${agent.id}`;
  const load = useMemo(() => {
    const of: RetentionAgentRef = ref.startsWith('s:') ? { slug: ref.slice(2) } : { id: ref.slice(2) };
    return () => manageService.getRetention(of);
  }, [ref]);
  const { data, error, loading, refresh, replace } = useRetention<RetentionStatus>(load);
  const [editing, setEditing] = useState<RetentionKind | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [askRun, setAskRun] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const apply = (next: RetentionStatus, text: string) => { replace(next); setNotice(text); };

  const save = async (kind: RetentionKind, period: RetentionPeriod): Promise<string | null> => {
    if (!data) return R.failed;
    const current = data.periods[kind];
    try {
      if (period !== null && (current === null || period < current)) {
        const { counts } = await manageService.previewRetention(agent, { [kind]: period });
        setPending({ kind, period, count: counts[kind] });
      } else {
        apply(await manageService.setRetention(agent, { [kind]: period ?? 'keep' }, {}), R.saved);
      }
      setEditing(null);
      return null;
    } catch (err) {
      return saveError(err);
    }
  };

  const confirmPending = async () => {
    if (!pending) return;
    try {
      apply(await manageService.setRetention(agent, { [pending.kind]: pending.period }, { [pending.kind]: pending.count.conversations }), R.saved);
      setPending(null);
    } catch (err) {
      // More to delete than the window said: the new numbers, and the person decides again.
      const now = err instanceof ManageApiError && err.code === 'confirm_needed' ? (err.body?.counts as RetentionCounts | undefined)?.[pending.kind] : null;
      if (now) setPending({ ...pending, count: now });
      throw err;
    }
  };

  const runNow = async () => {
    const next = await manageService.runRetention(agent);
    apply(next, next.running ? R.stillRunning : R.ran);
    setAskRun(false);
  };

  const name = data ? data.agent.name : 'slug' in agent ? agent.slug : ' ';
  const anySet = !!data && KINDS.some(k => data.periods[k]);
  const runBlocked = !data ? '' : data.oldSetting ? R.runNowWhy.oldSetting : !data.ready ? R.runNowWhy.notReady
    : !anySet ? R.runNowWhy.nothing : data.running ? R.runNowWhy.running : '';
  const last = data?.lastSweep || null;

  // The one reserved line: what just happened, else what the page is.
  const line = notice || (!data ? ' '
    : stopped(data) || (!data.canEdit ? R.readOnly
      : data.changedAt ? R.changedBy(shortWhen(data.changedAt), data.changedBy || '') : ' '));

  return (
    <div className={u.page}>
      <Header name={data?.agent.deleted ? `${name} · ${R.deletedAgent}` : name} loading={loading} back={back} onRefresh={() => { setNotice(null); refresh(); }} />

      {!data ? (
        <div className={p.message}>{error ? COPY.loadFailed : COPY.loading}</div>
      ) : (
        <>
          <p className={f.line} title={R.lineTip}>{R.line}{data.unknown > 0 && ` ${R.unknown(data.unknown)}`}</p>
          <p className={`${f.notice} ${!notice && stopped(data) ? f.noticeBad : ''}`} role="status">{line}</p>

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
                        <td data-label={R.colPeriod}><Period value={data.periods[k]} /></td>
                        <td data-label={R.colLast} className={`${s.num} ${ran === null ? s.none : ''}`}>
                          {ran === null ? '—' : `${lastCount(k, ran)} · ${shortWhen(last!.at)}`}
                        </td>
                        {data.canEdit && (
                          <td className={s.cEdit}>
                            <button type="button" className={u.act} disabled={!data.ready} title={data.ready ? undefined : R.runNowWhy.notReady}
                              onClick={() => { setNotice(null); setEditing(k); }}>{R.edit}</button>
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
                      <td data-label={R.colState}>
                        <span className={`${s.state} ${STATE_CLASS[w.state]}`} title={w.notDeleted.length ? R.notDeleted(w.notDeleted) : w.error || undefined}>{R.state[w.state]}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={`${p.card} ${u.card} ${loading ? p.stale : ''}`}>
            <div className={p.cardHead}><h2 className={p.cardTitle}>{R.changesTitle}</h2></div>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${s.history}`}>
                <thead>
                  <tr>
                    <th className={s.cWhen}>{R.colWhen}</th>
                    <th className={s.cHow}>{R.colWho}</th>
                    {KINDS.map(k => <th key={k}>{KIND[k].label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.history.length === 0 ? (
                    <tr className={u.emptyRow}><td colSpan={6}>{R.noChanges}</td></tr>
                  ) : data.history.map(h => (
                    <tr key={h.id}>
                      <td data-label={R.colWhen}>{shortWhen(h.changedAt)}</td>
                      <td data-label={R.colWho}>
                        <span className={s.clip} title={h.changedBy || undefined}><bdi>{h.changedBy}</bdi>{h.via === 'mcp' && ` · ${R.viaMcp}`}</span>
                      </td>
                      {KINDS.map(k => <td key={k} data-label={KIND[k].label} className={h.periods[k] ? s.num : s.none}>{periodLabel(h.periods[k])}</td>)}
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
      {pending && data && (
        <ConfirmModal
          title={R.confirmTitle(name, KIND[pending.kind].label, periodLabel(pending.period))}
          body={confirmLines({ ...pending, runsPeriod: data.periods.runs, triggerWaitDays: data.triggerWaitDays })
            .map(text => <span key={text} className={s.confirmLine}>{text}</span>)}
          confirmLabel={R.confirmSave}
          danger={pending.count.conversations > 0}
          onConfirm={confirmPending}
          onClose={() => setPending(null)}
          failText={saveError}
        />
      )}
      {askRun && (
        <ConfirmModal
          title={R.runTitle(name)}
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

export function RetentionPage({ agentSlug }: ManagePageProps) {
  const [params] = useSearchParams();
  const deleted = params.get(DELETED_PARAM);
  if (agentSlug) return <OneAgent key={agentSlug} agent={{ slug: agentSlug }} />;
  if (deleted) return <OneAgent key={deleted} agent={{ id: deleted }} back={scopePath('all', 'retention')} />;
  return <AllAgents />;
}
