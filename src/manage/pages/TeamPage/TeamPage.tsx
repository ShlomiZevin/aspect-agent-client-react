/**
 * "צוות" — the people who work on the platform (every-agent managers only:
 * pages.ts `allOnly`, and the server refuses anyone else). One row per
 * address, a roster:
 *   person      initials · name (or the address) · the address · a read-only
 *               line of per-agent grants ("מנהל/ת של: …", a customer's manager)
 *   בילדר       switch = a named-address rule; on and locked when a domain
 *               rule (lybi.ai) lets them in anyway
 *   מרכז הניהול switch = every agent
 *   last        last sign-in, or "עוד לא נכנס/ה" where sign-ins are known
 *   remove      both switches off
 * A switch turns ON at once and OFF after ConfirmModal; "הוספת אדם" is
 * AddPersonModal. The server guards (own switch, the last Builder address,
 * the last every-agent manager) and its Hebrew sentence is shown: in the
 * confirmation window, or in the card's reserved notice line. Every write
 * answers with the whole list. The same list in either scope.
 * Data: GET/POST/PATCH/DELETE /api/manage/team (builder/services/manageTeam.js).
 * Look: the users page's table + TeamPage.module.css.
 */

import { useEffect, useState } from 'react';
import type { TeamPerson, TeamResponse } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import { IconCheckCircle, IconRefresh, IconTrash } from '../../icons';
import { COPY } from '../../copy';
import { agoText, shortWhen } from '../../when';
import { ConfirmModal } from '../../components/ConfirmModal/ConfirmModal';
import { AddPersonModal } from './AddPersonModal';
import { TEAM_COPY } from './teamCopy';
import { teamErrorText } from './teamErrors';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import t from './TeamPage.module.css';

type Which = 'builder' | 'manage';
type Confirm = { person: TeamPerson; action: Which | 'remove' };

const displayName = (x: TeamPerson) => x.name || x.email;

/** "נועה לוי" → "נל", "ext@gmail.com" → "E". */
function initials(x: TeamPerson) {
  if (x.name) {
    const words = x.name.trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase();
  }
  return x.email.charAt(0).toUpperCase();
}

function Switch({ on, disabled, busy, via, label, title, onClick }: {
  on: boolean; disabled?: boolean; busy?: boolean; via?: boolean; label: string; title?: string; onClick: () => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={title}
      className={`${t.switch} ${on ? t.switchOn : ''} ${via ? t.switchVia : ''} ${busy ? t.switchBusy : ''}`}
      disabled={disabled || busy} onClick={onClick}>
      <span className={t.knob} />
    </button>
  );
}

function PersonRow({ x, me, lock, now, busy, onSwitch, onRemove }: {
  x: TeamPerson; me: string; lock: boolean; now: Date; busy: string | null;
  onSwitch: (x: TeamPerson, which: Which) => void; onRemove: (x: TeamPerson) => void;
}) {
  const self = x.email === me;
  const viaOnly = !x.builder && !!x.builderVia;
  const builderTitle = !lock ? TEAM_COPY.noLock
    : viaOnly ? TEAM_COPY.viaDomainTitle(x.builderVia || '')
      : self && x.builder ? TEAM_COPY.ownTitle : TEAM_COPY.builderLabel;
  const manageTitle = self && x.manageAll ? TEAM_COPY.ownTitle : TEAM_COPY.manageLabel;
  const inTeam = x.builder || x.manageAll;
  const agents = x.agents.map(a => a.name).join(', ');

  return (
    <tr className={t.row}>
      <td className={t.cPerson}>
        <span className={t.person}>
          <span className={t.avatar} aria-hidden>{initials(x)}</span>
          <span className={t.who}>
            <span className={t.nameLine}>
              <span className={t.name} dir="auto" title={displayName(x)}>{displayName(x)}</span>
              {self && <span className={t.you}>{TEAM_COPY.youTag}</span>}
            </span>
            {x.name && <span className={t.email} dir="ltr" title={x.email}>{x.email}</span>}
            {agents && <span className={t.agents} title={TEAM_COPY.managerOf(agents)}>{TEAM_COPY.managerOf(agents)}</span>}
          </span>
        </span>
      </td>
      <td className={t.cSwitch} data-label={TEAM_COPY.colBuilder}>
        <Switch on={lock && (x.builder || viaOnly)} via={viaOnly} label={TEAM_COPY.builderLabel} title={builderTitle}
          disabled={!lock || viaOnly || (self && x.builder)} busy={busy === `${x.email}:builder`}
          onClick={() => onSwitch(x, 'builder')} />
      </td>
      <td className={t.cSwitch} data-label={TEAM_COPY.colManage}>
        <Switch on={x.manageAll} label={TEAM_COPY.manageLabel} title={manageTitle}
          disabled={self && x.manageAll} busy={busy === `${x.email}:manage`}
          onClick={() => onSwitch(x, 'manage')} />
      </td>
      <td className={t.cLast} data-label={TEAM_COPY.colLast}>
        {x.lastSignedInAt ? shortWhen(x.lastSignedInAt, now)
          : x.signInKnown ? <span className={t.never}>{TEAM_COPY.neverSignedIn}</span>
            : <span title={TEAM_COPY.signInUnknownTitle}>—</span>}
      </td>
      <td className={t.cActions}>
        {/* Always in place (hidden when there is nothing to remove): the row never shifts. */}
        <button type="button" className={`${u.act} ${u.actDelete} ${inTeam ? '' : t.hidden}`}
          disabled={!inTeam || self} title={self ? TEAM_COPY.ownTitle : TEAM_COPY.remove} aria-label={TEAM_COPY.remove}
          onClick={() => onRemove(x)}>
          <IconTrash size={14} />
        </button>
      </td>
    </tr>
  );
}

export function TeamPage({ me }: ManagePageProps) {
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<TeamResponse | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    manageService.getTeam()
      .then(r => { if (alive) { setData(r); setError(false); setNow(new Date()); } })
      .catch(() => { if (alive) setError(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tick]);

  const apply = (r: TeamResponse) => { setData(r); setNow(new Date()); };

  /** ON at once; OFF asks first. */
  const onSwitch = async (x: TeamPerson, which: Which) => {
    const isOn = which === 'builder' ? x.builder : x.manageAll;
    setNotice(null);
    if (isOn) { setConfirm({ person: x, action: which }); return; }
    setBusy(`${x.email}:${which}`);
    try {
      apply(await manageService.setTeamSwitch(x.email, which === 'builder' ? { builder: true } : { manage: true }));
    } catch (err) {
      setNotice(teamErrorText(err));
    } finally {
      setBusy(null);
    }
  };

  const runConfirm = async ({ person, action }: Confirm) => {
    const r = action === 'remove' ? await manageService.removeTeamPerson(person.email)
      : await manageService.setTeamSwitch(person.email, action === 'builder' ? { builder: false } : { manage: false });
    apply(r);
    setConfirm(null);
  };

  const confirmWords = ({ person, action }: Confirm) => {
    const who = displayName(person);
    const keeps = person.agents.length ? ` ${TEAM_COPY.keepsAgents}` : '';
    if (action === 'builder') {
      const via = data?.domains.find(d => person.email.endsWith(`@${d.value}`));
      return { title: TEAM_COPY.confirmBuilderTitle(who), body: via ? TEAM_COPY.confirmBuilderBodyVia(via.value) : TEAM_COPY.confirmBuilderBody, label: TEAM_COPY.turnOff };
    }
    if (action === 'manage') return { title: TEAM_COPY.confirmManageTitle(who), body: `${TEAM_COPY.confirmManageBody}${keeps}`, label: TEAM_COPY.turnOff };
    return { title: TEAM_COPY.confirmRemoveTitle(who), body: `${TEAM_COPY.confirmRemoveBody}${keeps}`, label: TEAM_COPY.removeConfirm };
  };

  const lock = !!data?.builderLock;
  const list = data?.people || [];
  const mine = me.email.trim().toLowerCase();

  return (
    <div className={u.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{TEAM_COPY.title}</h1>
          <span className={p.scopeName}>{TEAM_COPY.sub}</span>
        </div>
        <div className={p.controls}>
          <button type="button" className={u.addBtn} onClick={() => { setNotice(null); setAdding(true); }} disabled={!data}>+ {TEAM_COPY.add}</button>
          <button type="button" className={p.refresh} onClick={() => setTick(n => n + 1)} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.updated} {data ? agoText(data.checkedAt, now) : '…'}</span>
          </button>
        </div>
      </header>

      {error && !data ? (
        <div className={p.message}>{COPY.loadFailed}</div>
      ) : !data ? (
        <div className={p.message}>{COPY.loading}</div>
      ) : (
        <div className={`${u.sections} ${loading ? p.stale : ''}`}>
          <div className={t.rules}>
            {lock
              ? data.domains.map(d => (
                <p key={d.value} className={t.rule} title={d.note || undefined}>
                  <IconCheckCircle size={14} />
                  <span>{TEAM_COPY.domainLine(d.value)}</span>
                </p>
              ))
              : <p className={t.rule}><span>{TEAM_COPY.noLock}</span></p>}
          </div>

          <section className={`${p.card} ${u.card}`}>
            <header className={p.cardHead}>
              <h2 className={p.cardTitle}>{TEAM_COPY.title} <span className={p.count}>({list.length})</span></h2>
              {/* Reserved: a refusal shows here without moving anything. */}
              <span className={t.notice} role="status" title={notice || undefined}>{notice || ''}</span>
            </header>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${t.table}`}>
                <thead>
                  <tr>
                    <th className={t.cPerson}>{TEAM_COPY.colPerson}</th>
                    <th className={t.cSwitch}>{TEAM_COPY.colBuilder}</th>
                    <th className={t.cSwitch}>{TEAM_COPY.colManage}</th>
                    <th className={t.cLast}>{TEAM_COPY.colLast}</th>
                    <th className={t.cActions} aria-label={TEAM_COPY.remove} />
                  </tr>
                </thead>
                <tbody>
                  {list.length === 0 ? (
                    <tr className={u.emptyRow}><td colSpan={5}>{TEAM_COPY.empty}</td></tr>
                  ) : list.map(x => (
                    <PersonRow key={x.email} x={x} me={mine} lock={lock} now={now} busy={busy}
                      onSwitch={onSwitch} onRemove={person => { setNotice(null); setConfirm({ person, action: 'remove' }); }} />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {adding && data && (
        <AddPersonModal
          builderLock={data.builderLock}
          onAdded={r => { apply(r); setAdding(false); }}
          onClose={() => setAdding(false)}
        />
      )}
      {confirm && (() => {
        const w = confirmWords(confirm);
        return (
          <ConfirmModal
            title={w.title}
            body={w.body}
            confirmLabel={w.label}
            danger={confirm.action === 'remove'}
            onConfirm={() => runConfirm(confirm)}
            onClose={() => setConfirm(null)}
            failText={teamErrorText}
          />
        );
      })()}
    </div>
  );
}
