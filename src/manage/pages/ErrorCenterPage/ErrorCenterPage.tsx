/**
 * "מרכז התקלות" (#1046) — every kind of error the platform catches, one row
 * each (every-agent managers only: pages.ts `allOnly`, and the server refuses
 * anyone else). The same environment-wide list in either scope.
 *   סוג התקלה   the kind's Hebrew name + its line (the server's error registry)
 *   חומרה        its severity where customers are; the Builder / simulations
 *                severity in the tooltip
 *   איפה רואים   Admin · the customer-problems page (its two sentences in the
 *                tooltip) · what the customer sees · retried first
 *   כמה פעמים    how often it happened in the period, by source in the tooltip
 *   מייל         who gets the email and from which severity, or "בלי מייל";
 *                "ברירת מחדל" until someone changes it
 *   עריכה        AlertSettingModal
 * On top: "אין תשובה" (#1118) — a customer left without an answer with no error
 * recorded; found when read, so it has no severity, email or edit.
 * Views (#1118): by kind · by add-on (its name, the agent, the reason) · by
 * trigger (and the stage it failed in). The period — היום · השבוע · החודש (the
 * default) · טווח — and the view live in the address.
 * A click anywhere on a row opens the cases behind it (#1065, KindCasesModal);
 * a row with no cases is not clickable. "עריכה" opens only its own window.
 * Every write answers with the whole overview.
 * Data: GET/PUT/DELETE /api/manage/error-center (builder/services/errorCenterOverview.js).
 * Look: the users / team pages' table + ErrorCenterPage.module.css.
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ErrorCenterKind, ErrorCenterResponse, ErrorSeverity, ProblemPeriod } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
import { IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { agoText } from '../../when';
import { periodFromParams, periodKey, periodToParams } from '../../period';
import { PeriodPicker } from '../../components/PeriodPicker/PeriodPicker';
import { AlertSettingModal } from './AlertSettingModal';
import { KindCasesModal, type CasesRow } from './KindCasesModal';
import { SeverityChip } from './SeverityChip';
import { ERROR_CENTER_COPY as C } from './errorCenterCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import v from '../ConversationsPage/ConversationsPage.module.css';
import e from './ErrorCenterPage.module.css';

type View = 'kinds' | 'addons' | 'triggers';
const VIEWS: View[] = ['kinds', 'addons', 'triggers'];

/** The center's period in the address, but nothing = this month (elsewhere nothing = today). */
function errorPeriodFrom(sp: URLSearchParams): ProblemPeriod {
  const range = sp.get('range');
  return range === 'today' || range === 'week' || sp.get('from') ? periodFromParams(sp) : { range: 'month' };
}
function errorPeriodTo(x: ProblemPeriod, base: URLSearchParams): URLSearchParams {
  const sp = periodToParams(x, base);
  if (x.range === 'today') sp.set('range', 'today');
  return sp;
}

/** Nothing happened = nothing to open (an unknown count still opens). */
const opens = (total: number | null) => total !== 0;

/** The whole row opens the cases: the buttons inside (for the keyboard) have no click of their own, theirs reaches the row. */
const rowProps = (total: number | null, open: () => void) => (opens(total)
  ? { className: `${e.row} ${e.rowOpen}`, onClick: open } : { className: e.row });

function RowName({ name, total, auto }: { name: string; total: number | null; auto?: boolean }) {
  const dir = auto ? 'auto' : undefined;
  return opens(total)
    ? <button type="button" className={`${e.kindName} ${e.kindOpen}`} dir={dir} title={auto ? name : C.casesOpenTitle}>{name}</button>
    : <span className={e.kindName} dir={dir} title={auto ? name : undefined}>{name}</span>;
}

/** How often + when last. */
function Count({ total, lastSeen, now, title }: { total: number; lastSeen: string | null; now: Date; title?: string }) {
  if (!total) return <span className={e.muted}>{C.countNone}</span>;
  return (
    <button type="button" className={`${e.count} ${e.countOpen}`} title={[title, C.casesOpenTitle].filter(Boolean).join('\n')}>
      <span className={e.countNum}>{total}</span>
      {lastSeen && <span className={e.muted}>{C.lastSeen(agoText(lastSeen, now))}</span>}
    </button>
  );
}

function EmailCell({ k, data }: { k: ErrorCenterKind; data: ErrorCenterResponse }) {
  const a = k.alert;
  const off = a.minSeverity === 'off';
  return (
    <span className={e.email}>
      <span className={e.emailLine}>
        {off ? <span className={e.muted}>{C.emailOff}</span>
          : !a.recipients.length ? <span className={e.muted}>{C.emailNoOne}</span>
            : <span className={e.recipients} dir="ltr" title={a.recipients.join(', ')}>{a.recipients.join(', ')}</span>}
      </span>
      <span className={e.emailLine}>
        {!off && <><SeverityChip id={a.minSeverity as ErrorSeverity} data={data} /> <span className={e.muted}>{a.minSeverity === 'critical' ? C.only : C.andUp}</span></>}
        {a.custom
          ? <span className={e.changed} title={a.by ? C.changedBy(a.by) : undefined}>{a.by ? C.changedBy(a.by) : ''}</span>
          : <span className={e.defaultTag}>{C.defaultTag}</span>}
      </span>
    </span>
  );
}

function KindRow({ k, data, now, onEdit, onCases }: {
  k: ErrorCenterKind; data: ErrorCenterResponse; now: Date; onEdit: (k: ErrorCenterKind) => void; onCases: (row: CasesRow) => void;
}) {
  const open = () => onCases({ of: { kind: k.id }, name: k.name, about: k.about, total: k.counts?.total ?? null, severity: k.severity });
  const tests = k.severityInTests;
  const c = k.counts;
  return (
    <tr {...rowProps(c?.total ?? null, open)}>
      <td className={e.cKind}>
        <RowName name={k.name} total={c?.total ?? null} />
        <span className={e.kindAbout} title={k.about}>{k.about}</span>
      </td>
      <td className={e.cSeverity} data-label={C.colSeverity}>
        <SeverityChip id={k.severity} data={data}
          title={`${C.severityTitle}\n${C.severityInTests(data.severities.find(s => s.id === tests)?.name ?? tests)}`} />
      </td>
      <td className={e.cWhere} data-label={C.colWhere}>
        <span className={e.where}>
          <span className={e.place} title={C.whereAdminTitle}>{C.whereAdmin}</span>
          <span className={e.place} title={C.whereProblemsTitle(k.where.customerProblems.noAnswer.says, k.where.customerProblems.answered.says)}>{C.whereProblems}</span>
          <span className={e.place} title={C.whereCustomerTitle(k.where.customerSees)}>{C.whereCustomer}</span>
          {k.where.retried > 0 && <span className={e.place} title={C.whereRetryTitle(k.where.retried)}>{C.whereRetry}</span>}
        </span>
      </td>
      <td className={e.cCount} data-label={C.colCount}>
        {!c ? C.countUnknown : <Count total={c.total} lastSeen={c.lastSeen} now={now} title={C.countTitle(c)} />}
      </td>
      <td className={e.cEmail} data-label={C.colEmail}>
        <EmailCell k={k} data={data} />
      </td>
      <td className={e.cActions}>
        <button type="button" className={u.act} onClick={ev => { ev.stopPropagation(); onEdit(k); }}>{C.edit}</button>
      </td>
    </tr>
  );
}

/** "אין תשובה": the same columns; what an error has and this doesn't reads "—". */
function NoReplyRow({ data, now, onCases }: { data: ErrorCenterResponse; now: Date; onCases: (row: CasesRow) => void }) {
  const n = data.noReply;
  const open = () => onCases({ of: { kind: n.id }, name: n.name, about: n.about, total: n.total });
  return (
    <tr {...rowProps(n.total, open)}>
      <td className={e.cKind}>
        <RowName name={n.name} total={n.total} />
        <span className={e.kindAbout} title={n.about}>{n.about}</span>
      </td>
      <td className={e.cSeverity} data-label={C.colSeverity}><span className={e.muted}>—</span></td>
      <td className={e.cWhere} data-label={C.colWhere}>
        <span className={e.where}><span className={e.place}>{C.whereProblems}</span></span>
      </td>
      <td className={e.cCount} data-label={C.colCount}>
        {n.total == null ? C.countUnknown : <Count total={n.total} lastSeen={n.lastSeen} now={now} />}
      </td>
      <td className={e.cEmail} data-label={C.colEmail}><span className={e.muted}>—</span></td>
      <td className={e.cActions} />
    </tr>
  );
}

/** By add-on: its name, the agent, the reason. */
function AddonsTable({ data, now, onCases }: { data: ErrorCenterResponse; now: Date; onCases: (row: CasesRow) => void }) {
  return (
    <table className={`${u.table} ${e.table}`}>
      <thead>
        <tr>
          <th className={e.cKind}>{C.colAddon}</th>
          <th className={e.cAgent}>{C.colAgent}</th>
          <th className={e.cReason}>{C.colReason}</th>
          <th className={e.cCount}>{C.colCount}</th>
        </tr>
      </thead>
      <tbody>
        {!data.addons?.length ? (
          <tr className={u.emptyRow}><td colSpan={4}>{data.addons ? C.addonsEmpty : COPY.loadFailed}</td></tr>
        ) : data.addons.map(a => {
          const open = () => onCases({ of: { agentSlug: a.agentSlug, addon: a.instanceId }, name: a.name, about: a.agentName || '', total: a.total });
          const reasons = a.reasons.map(r => (a.reasons.length > 1 ? `\u2068${r.text}\u2069 (${r.count})` : r.text)).join(' · ');
          return (
            <tr key={`${a.agentSlug}|${a.instanceId}`} {...rowProps(a.total, open)}>
              <td className={e.cKind}>
                <RowName name={a.name} total={a.total} auto />
              </td>
              <td className={e.cAgent} data-label={C.colAgent}><span className={p.clip} dir="auto" title={a.agentName || undefined}>{a.agentName || '—'}</span></td>
              <td className={e.cReason} data-label={C.colReason}><span className={p.clip} title={reasons}>{reasons}</span></td>
              <td className={e.cCount} data-label={C.colCount}><Count total={a.total} lastSeen={a.lastSeen} now={now} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** By trigger: one row per stage it failed in. */
function TriggersTable({ data, now, onCases }: { data: ErrorCenterResponse; now: Date; onCases: (row: CasesRow) => void }) {
  return (
    <table className={`${u.table} ${e.table}`}>
      <thead>
        <tr>
          <th className={e.cKind}>{C.colTrigger}</th>
          <th className={e.cAgent}>{C.colAgent}</th>
          <th className={e.cStage}>{C.colStage}</th>
          <th className={e.cCount}>{C.colCount}</th>
        </tr>
      </thead>
      <tbody>
        {!data.triggers?.length ? (
          <tr className={u.emptyRow}><td colSpan={4}>{data.triggers ? C.triggersEmpty : COPY.loadFailed}</td></tr>
        ) : data.triggers.map(t => {
          const name = t.name || C.noName;
          const open = () => onCases({
            of: { agentSlug: t.agentSlug, trigger: t.triggerId, stage: t.stage.id }, name,
            about: [t.stage.name, t.agentName].filter(Boolean).join(' · '), total: t.total,
          });
          return (
            <tr key={`${t.agentSlug}|${t.triggerId}|${t.stage.id}`} {...rowProps(t.total, open)}>
              <td className={e.cKind}>
                <RowName name={name} total={t.total} auto />
              </td>
              <td className={e.cAgent} data-label={C.colAgent}><span className={p.clip} dir="auto" title={t.agentName || undefined}>{t.agentName || '—'}</span></td>
              <td className={e.cStage} data-label={C.colStage}>{t.stage.name}</td>
              <td className={e.cCount} data-label={C.colCount}><Count total={t.total} lastSeen={t.lastSeen} now={now} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ErrorCenterPage() {
  const [params, setParams] = useSearchParams();
  const period = errorPeriodFrom(params);
  const view: View = VIEWS.find(x => x === params.get('view')) || 'kinds';
  const setView = (x: View) => {
    const sp = new URLSearchParams(params);
    if (x === 'kinds') sp.delete('view'); else sp.set('view', x);
    setParams(sp, { replace: true });
  };
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<ErrorCenterResponse | null>(null);
  const [error, setError] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [editing, setEditing] = useState<ErrorCenterKind | null>(null);
  const [cases, setCases] = useState<CasesRow | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  const key = `${periodKey(period)}|${tick}`;
  const loading = settled !== key;

  useEffect(() => {
    let alive = true;
    manageService.getErrorCenter(period)
      .then(r => { if (alive) { setData(r); setError(false); setNow(new Date()); setCheckedAt(new Date().toISOString()); } })
      // Never another period's numbers under this period's name.
      .catch(() => { if (alive) { setData(null); setError(true); } })
      .finally(() => { if (alive) setSettled(key); });
    return () => { alive = false; };
    // `key` carries every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const apply = (r: ErrorCenterResponse) => { setData(r); setNow(new Date()); setCheckedAt(new Date().toISOString()); };

  return (
    <div className={u.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{C.title}</h1>
          <span className={p.scopeName}>{C.sub}</span>
        </div>
        <div className={p.controls}>
          <PeriodPicker withMonth period={period} onChange={x => setParams(errorPeriodTo(x, params), { replace: true })} now={now} />
          <button type="button" className={p.refresh} onClick={() => setTick(n => n + 1)} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.updated} {checkedAt ? agoText(checkedAt, now) : '…'}</span>
          </button>
        </div>
      </header>

      <div>
        <div className={v.segments} role="tablist" aria-label={C.viewLabel}>
          {VIEWS.map(x => (
            <button key={x} type="button" role="tab" aria-selected={view === x}
              className={`${v.segment} ${view === x ? v.segmentOn : ''}`} onClick={() => setView(x)}>
              {C.views[x]}
            </button>
          ))}
        </div>
      </div>

      {error && !data ? (
        <div className={p.message}>{COPY.loadFailed}</div>
      ) : !data ? (
        <div className={p.message}>{COPY.loading}</div>
      ) : (
        <div className={`${u.sections} ${loading ? p.stale : ''}`}>
          <section className={`${p.card} ${u.card}`}>
            <header className={p.cardHead}>
              <h2 className={p.cardTitle}>
                {view === 'kinds' ? C.title : view === 'addons' ? C.addonsTitle : C.triggersTitle}{' '}
                <span className={p.count}>({view === 'kinds' ? data.kinds.length + 1 : view === 'addons' ? data.addons?.length ?? 0 : data.triggers?.length ?? 0})</span>
              </h2>
            </header>
            <div className={p.tableWrap}>
              {view === 'addons' ? <AddonsTable data={data} now={now} onCases={setCases} />
                : view === 'triggers' ? <TriggersTable data={data} now={now} onCases={setCases} /> : (
              <table className={`${u.table} ${e.table}`}>
                <thead>
                  <tr>
                    <th className={e.cKind}>{C.colKind}</th>
                    <th className={e.cSeverity}>{C.colSeverity}</th>
                    <th className={e.cWhere}>{C.colWhere}</th>
                    <th className={e.cCount}>{C.colCount}</th>
                    <th className={e.cEmail}>{C.colEmail}</th>
                    <th className={e.cActions} aria-label={C.edit} />
                  </tr>
                </thead>
                <tbody>
                  <NoReplyRow data={data} now={now} onCases={setCases} />
                  {data.kinds.map(k => <KindRow key={k.id} k={k} data={data} now={now} onEdit={setEditing} onCases={setCases} />)}
                </tbody>
              </table>
              )}
            </div>
          </section>
        </div>
      )}

      {cases && data && <KindCasesModal row={cases} period={period} data={data} now={now} onClose={() => setCases(null)} />}

      {editing && data && (
        <AlertSettingModal
          kind={editing}
          data={data}
          period={period}
          onSaved={r => { apply(r); setEditing(null); }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
