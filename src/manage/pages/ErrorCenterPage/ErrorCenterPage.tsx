/**
 * "מרכז התקלות" (#1046) — every kind of error the platform catches, one row
 * each (every-agent managers only: pages.ts `allOnly`, and the server refuses
 * anyone else). The same environment-wide list in either scope.
 *   סוג התקלה   the kind's Hebrew name + its line (the server's error registry)
 *   חומרה        its severity where customers are; the Builder / simulations
 *                severity in the tooltip
 *   איפה רואים   Admin · the customer-problems page (its two sentences in the
 *                tooltip) · what the customer sees · retried first
 *   ב־30 ימים    how often it happened, by source in the tooltip
 *   מייל         who gets the email and from which severity, or "בלי מייל";
 *                "ברירת מחדל" until someone changes it
 *   עריכה        AlertSettingModal
 * A click on the kind or its count opens the cases behind it (#1065, KindCasesModal).
 * Every write answers with the whole overview.
 * Data: GET/PUT/DELETE /api/manage/error-center (builder/services/errorCenterOverview.js).
 * Look: the users / team pages' table + ErrorCenterPage.module.css.
 */

import { useEffect, useState } from 'react';
import type { ErrorCenterKind, ErrorCenterResponse, ErrorSeverity } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
import { IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { agoText } from '../../when';
import { AlertSettingModal } from './AlertSettingModal';
import { KindCasesModal } from './KindCasesModal';
import { SeverityChip } from './SeverityChip';
import { ERROR_CENTER_COPY as C } from './errorCenterCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import e from './ErrorCenterPage.module.css';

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
  k: ErrorCenterKind; data: ErrorCenterResponse; now: Date; onEdit: (k: ErrorCenterKind) => void; onCases: (k: ErrorCenterKind) => void;
}) {
  const tests = k.severityInTests;
  const c = k.counts;
  return (
    <tr className={e.row}>
      <td className={e.cKind}>
        <button type="button" className={`${e.kindName} ${e.kindOpen}`} title={C.casesOpenTitle} onClick={() => onCases(k)}>{k.name}</button>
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
      <td className={e.cCount} data-label={C.colCount(data.days)}>
        {!c ? C.countUnknown
          : !c.total ? <span className={e.muted}>{C.countNone}</span>
            : (
              <button type="button" className={`${e.count} ${e.countOpen}`} title={`${C.countTitle(c)}\n${C.casesOpenTitle}`} onClick={() => onCases(k)}>
                <span className={e.countNum}>{c.total}</span>
                {c.lastSeen && <span className={e.muted}>{C.lastSeen(agoText(c.lastSeen, now))}</span>}
              </button>
            )}
      </td>
      <td className={e.cEmail} data-label={C.colEmail}>
        <EmailCell k={k} data={data} />
      </td>
      <td className={e.cActions}>
        <button type="button" className={u.act} onClick={() => onEdit(k)}>{C.edit}</button>
      </td>
    </tr>
  );
}

export function ErrorCenterPage() {
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<ErrorCenterResponse | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [editing, setEditing] = useState<ErrorCenterKind | null>(null);
  const [cases, setCases] = useState<ErrorCenterKind | null>(null);

  useEffect(() => {
    let alive = true;
    manageService.getErrorCenter()
      .then(r => { if (alive) { setData(r); setError(false); setNow(new Date()); setCheckedAt(new Date().toISOString()); } })
      .catch(() => { if (alive) setError(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tick]);

  const apply = (r: ErrorCenterResponse) => { setData(r); setNow(new Date()); setCheckedAt(new Date().toISOString()); };

  return (
    <div className={u.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{C.title}</h1>
          <span className={p.scopeName}>{C.sub}</span>
        </div>
        <div className={p.controls}>
          <button type="button" className={p.refresh} onClick={() => { setLoading(true); setTick(n => n + 1); }} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.updated} {checkedAt ? agoText(checkedAt, now) : '…'}</span>
          </button>
        </div>
      </header>

      {error && !data ? (
        <div className={p.message}>{COPY.loadFailed}</div>
      ) : !data ? (
        <div className={p.message}>{COPY.loading}</div>
      ) : (
        <div className={`${u.sections} ${loading ? p.stale : ''}`}>
          <section className={`${p.card} ${u.card}`}>
            <header className={p.cardHead}>
              <h2 className={p.cardTitle}>{C.title} <span className={p.count}>({data.kinds.length})</span></h2>
            </header>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${e.table}`}>
                <thead>
                  <tr>
                    <th className={e.cKind}>{C.colKind}</th>
                    <th className={e.cSeverity}>{C.colSeverity}</th>
                    <th className={e.cWhere}>{C.colWhere}</th>
                    <th className={e.cCount}>{C.colCount(data.days)}</th>
                    <th className={e.cEmail}>{C.colEmail}</th>
                    <th className={e.cActions} aria-label={C.edit} />
                  </tr>
                </thead>
                <tbody>
                  {data.kinds.map(k => <KindRow key={k.id} k={k} data={data} now={now} onEdit={setEditing} onCases={setCases} />)}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {cases && data && <KindCasesModal kind={cases} data={data} now={now} onClose={() => setCases(null)} />}

      {editing && data && (
        <AlertSettingModal
          kind={editing}
          data={data}
          onSaved={r => { apply(r); setEditing(null); }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
