/**
 * "משתמשים" — the management center's second page (tasks #999, #982, #991, #1067).
 * User management only: the people of the agent, in three kinds the page
 * switches between (Noa's #1055) — real users (came by themselves), demo
 * users (anyone we sent a link to) and us and simulations. Nobody
 * marks a kind: the server reads it from what is known (manageUsers.js).
 * Every column fits on screen (no column hides under the actions).
 *   us       our team as identities, up to two per person (#1118): a click
 *            opens IdentityPage with all its conversations, and a conversation
 *            opens the full-page reader. In the address: ?kind=&side=&who=&page=&c=
 *   kinds    three tiles: name, count, one line — the chosen one is the table
 *   row      user (name, email / id) · phone · agent (all only) ·
 *            conversations · created · last active · actions
 *   actions  suspend / reactivate · delete — each confirmed in ConfirmModal;
 *            the same operations as Admin → Users
 *   click    the user window (UserModal) → a conversation (ConversationModal)
 *   add      "הוספת משתמש" (AddUserModal) — agent, name, phone, auto-suspend
 *            (#1002), then the user's personal link (#1067)
 *   ⏱ pill   time left to the user's auto-suspend; click → turn it off (ConfirmModal)
 * Data: GET /api/manage/agents/:slug/users · /api/manage/users
 * (builder/services/manageUsers.js). Look: the problems page (its header,
 * tiles and card styles are shared) + UsersPage.module.css.
 * Design: lybi-website/art-source/ui/manage-users-1067/a-three-kinds-sunburst.jpg.
 */

import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ManageTeamIdentity, ManageUser, ManageUserConversation, ManageUserKind, ManageUsersResponse } from '../../../types/manage';
import { ManageApiError, manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import { IconClock, IconPause, IconPlay, IconRefresh, IconTrash } from '../../icons';
import { COPY } from '../../copy';
import { agoText, shortWhen } from '../../when';
import { ConversationModal } from '../../components/ConversationModal/ConversationModal';
import { ConfirmModal } from '../../components/ConfirmModal/ConfirmModal';
import { UserModal } from '../../components/UserModal/UserModal';
import { AddUserModal } from '../../components/AddUserModal/AddUserModal';
import { ConversationReader } from '../ConversationsPage/ConversationReader';
import { IdentityPage } from './IdentityPage';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import s from './UsersPage.module.css';

type Loaded = { key: string; data?: ManageUsersResponse; error?: unknown };
type Action = 'suspend' | 'reactivate' | 'delete' | 'autoOff';

const KINDS: ManageUserKind[] = ['real', 'demo', 'internal'];
const rowKey = (u: ManageUser) => `${u.id}:${u.agentSlug}`;
const nameOf = (u: ManageUser) => u.name || u.phone || COPY.userNo(u.id);

/**
 * Auto-suspend (#1002): the server's row is as of the load; an auto-suspend
 * time that passes while the page is open turns the row suspended here too
 * (the server enforces it at that same moment).
 */
function liveUser(u: ManageUser, clock: number): ManageUser {
  if (u.suspended || !u.autoSuspendAt || Date.parse(u.autoSuspendAt) > clock) return u;
  return { ...u, suspended: true, suspendedAt: u.autoSuspendAt, autoSuspendAt: null, autoSuspended: true };
}

/** Time left to an auto-suspend, compact: "47 ש׳", "42 ד׳". */
function timeLeft(iso: string, clock: number) {
  const mins = Math.max(1, Math.ceil((Date.parse(iso) - clock) / 60000));
  return mins >= 60 ? COPY.autoLeftHours(Math.floor(mins / 60)) : COPY.autoLeftMinutes(mins);
}

function UserRow({ u, now, showAgent, onOpen, onAction }: {
  u: ManageUser; now: Date; showAgent: boolean;
  onOpen: (u: ManageUser) => void; onAction: (u: ManageUser, a: Action) => void;
}) {
  const locked = u.shared;
  const sub = u.email || (!u.name ? u.externalId : null);
  const act = (a: Action) => (e: MouseEvent) => { e.stopPropagation(); onAction(u, a); };
  return (
    <tr className={`${s.row} ${u.suspended ? s.rowSuspended : ''}`} onClick={() => onOpen(u)}>
      <td className={s.cUser} data-label={COPY.colUser}>
        <button type="button" className={s.userName} dir="auto" title={u.name || undefined} onClick={e => { e.stopPropagation(); onOpen(u); }}>
          {u.name || COPY.noName}
        </button>
        {(sub || u.suspended || u.shared || u.autoSuspendAt) && (
          <span className={s.userLine}>
            {u.suspended && (
              <span className={s.tagSuspended} title={u.autoSuspended && u.suspendedAt ? COPY.autoSuspendedTitle(shortWhen(u.suspendedAt, now)) : undefined}>
                {COPY.suspendedTag}
              </span>
            )}
            {/* In the Suspended tag's place (never both), so the row keeps its size when it flips. */}
            {!u.suspended && u.autoSuspendAt && (
              <button type="button" className={s.tagAuto} disabled={locked} onClick={act('autoOff')}
                title={locked ? COPY.sharedTitle : COPY.autoTitle(shortWhen(u.autoSuspendAt, now))} aria-label={COPY.fAutoSuspend}>
                <IconClock size={11} />
                <span dir="rtl">{timeLeft(u.autoSuspendAt, now.getTime())}</span>
              </button>
            )}
            {u.shared && <span className={`${p.testTag} ${s.tagShared}`} title={COPY.sharedTitle}>{COPY.sharedTag}</span>}
            {sub && <span className={s.userSub} dir="ltr" title={sub}>{sub}</span>}
          </span>
        )}
      </td>
      <td className={s.cPhone} data-label={COPY.colPhone}><span className={s.ltr} dir="ltr">{u.phone || '—'}</span></td>
      {showAgent && <td className={s.cAgent} data-label={COPY.colAgent}><span className={s.clip} dir="auto" title={u.agentName}>{u.agentName}</span></td>}
      <td className={s.cNum} data-label={COPY.colConversations}>{u.conversations.toLocaleString('he-IL')}</td>
      <td className={s.cWhen} data-label={COPY.colCreated}>{shortWhen(u.createdAt, now)}</td>
      <td className={s.cWhen} data-label={COPY.colLastActive}>{shortWhen(u.lastActiveAt, now)}</td>
      <td className={s.cActions}>
        <span className={s.actions} title={locked ? COPY.sharedTitle : undefined}>
          <button type="button" className={s.act} disabled={locked} onClick={act(u.suspended ? 'reactivate' : 'suspend')}>
            {u.suspended ? <IconPlay size={13} /> : <IconPause size={13} />}
            {u.suspended ? COPY.actReactivate : COPY.actSuspend}
          </button>
          <button type="button" className={`${s.act} ${s.actDelete}`} disabled={locked} onClick={act('delete')}
            title={locked ? COPY.sharedTitle : COPY.actDelete} aria-label={COPY.actDelete}>
            <IconTrash size={14} />
          </button>
        </span>
      </td>
    </tr>
  );
}

function UsersTable({ users, now, showAgent, empty, onOpen, onAction }: {
  users: ManageUser[]; now: Date; showAgent: boolean; empty: string;
  onOpen: (u: ManageUser) => void; onAction: (u: ManageUser, a: Action) => void;
}) {
  return (
    <div className={p.tableWrap}>
      <table className={`${s.table} ${showAgent ? s.withAgent : ''}`}>
        <thead>
          <tr>
            <th className={s.cUser}>{COPY.colUser}</th>
            <th className={s.cPhone}>{COPY.colPhone}</th>
            {showAgent && <th className={s.cAgent}>{COPY.colAgent}</th>}
            <th className={s.cNum}>{COPY.colConversations}</th>
            <th className={s.cWhen}>{COPY.colCreated}</th>
            <th className={s.cWhen}>{COPY.colLastActive}</th>
            <th className={s.cActions}>{COPY.colActions}</th>
          </tr>
        </thead>
        <tbody>
          {users.length === 0 ? (
            <tr className={s.emptyRow}><td colSpan={showAgent ? 7 : 6}>{empty}</td></tr>
          ) : users.map(u => (
            <UserRow key={rowKey(u)} u={u} now={now} showAgent={showAgent} onOpen={onOpen} onAction={onAction} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Our team (#1118): one line per identity; the ones nobody can be matched to are last. */
function IdentitiesTable({ identities, now, onOpen }: { identities: ManageTeamIdentity[]; now: Date; onOpen: (i: ManageTeamIdentity) => void }) {
  return (
    <div className={p.tableWrap}>
      <table className={s.table}>
        <thead>
          <tr>
            <th className={s.cUser}>{COPY.colMember}</th>
            <th className={s.cSide}>{COPY.colIdentity}</th>
            <th className={s.cNum}>{COPY.colConversations}</th>
            <th className={s.cWhen}>{COPY.colLastActive}</th>
          </tr>
        </thead>
        <tbody>
          {identities.length === 0 ? (
            <tr className={s.emptyRow}><td colSpan={4}>{COPY.kindEmpty.internal}</td></tr>
          ) : identities.map(i => (
            <tr key={`${i.side}|${i.email}`} className={s.row} onClick={() => onOpen(i)}>
              <td className={s.cUser} data-label={COPY.colMember}>
                <button type="button" className={s.userName} dir="auto" title={i.email ? undefined : COPY.identityNoneTitle}
                  onClick={e => { e.stopPropagation(); onOpen(i); }}>
                  {i.email ? i.name || i.email : COPY.identityNone}
                </button>
                {i.email && <span className={s.userLine}><span className={s.userSub} dir="ltr" title={i.email}>{i.email}</span></span>}
              </td>
              <td className={s.cSide}>{COPY.identitySide[i.side]}</td>
              <td className={s.cNum} data-label={COPY.colConversations}>{i.conversations.toLocaleString('he-IL')}</td>
              <td className={s.cWhen} data-label={COPY.colLastActive}>{shortWhen(i.lastActiveAt, now)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The page, one identity, or one of its conversations — by the address. */
export function UsersPage(props: ManagePageProps) {
  const [params, setParams] = useSearchParams();
  const update = useCallback((patch: Record<string, string | null>, replace = false) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) if (v === null) next.delete(k); else next.set(k, v);
      return next;
    }, { replace });
  }, [setParams]);

  // Our team is for every-agent managers only (the server refuses anyone else): no tile, no identity page.
  const kinds = props.me.all ? KINDS : KINDS.filter(k => k !== 'internal');
  const side = props.me.all ? params.get('side') : null;
  if (side === 'builder' || side === 'agent') {
    const conversationId = Number(params.get('c'));
    const convAgent = props.scope === 'all' ? params.get('agent') : props.agentSlug;
    if (Number.isInteger(conversationId) && conversationId > 0 && convAgent) {
      const turn = params.get('turn');
      return (
        <ConversationReader agentSlug={convAgent} conversationId={conversationId} canInvestigate={props.me.all}
          turn={turn === null ? null : Number(turn)} onTurn={t => update({ turn: String(t) })}
          onBack={() => update({ c: null, agent: null, turn: null })} />
      );
    }
    return (
      <IdentityPage agentSlug={props.scope === 'all' ? null : props.agentSlug} side={side} email={params.get('who')}
        page={Math.max(Number(params.get('page')) || 1, 1)}
        onPage={n => update({ page: n > 1 ? String(n) : null })}
        onOpen={(slug, id) => update({ c: String(id), agent: props.scope === 'all' ? slug : null, turn: null })}
        onBack={() => update({ side: null, who: null, page: null })} />
    );
  }
  const kind = kinds.find(k => k === params.get('kind')) || 'real';
  return (
    <UsersList {...props} kinds={kinds} kind={kind} setKind={k => update({ kind: k === 'real' ? null : k }, true)}
      onIdentity={i => update({ kind: 'internal', side: i.side, who: i.email })} />
  );
}

function UsersList({ scope, agentSlug, me, kinds, kind, setKind, onIdentity }: ManagePageProps & {
  kinds: ManageUserKind[]; kind: ManageUserKind; setKind: (k: ManageUserKind) => void; onIdentity: (i: ManageTeamIdentity) => void;
}) {
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [users, setUsers] = useState<ManageUser[] | null>(null);
  const [openUser, setOpenUser] = useState<ManageUser | null>(null);
  const [openConv, setOpenConv] = useState<ManageUserConversation | null>(null);
  const [confirm, setConfirm] = useState<{ user: ManageUser; action: Action } | null>(null);
  const [adding, setAdding] = useState(false);
  // The rows' clock (#1002): the auto-suspend time left, and a row turns
  // suspended when its time passes with the page open. Every 30 s.
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const key = `${scope}|${agentSlug}|${tick}`;

  useEffect(() => {
    let alive = true;
    const load = scope === 'all' ? manageService.getAllUsers() : manageService.getAgentUsers(agentSlug || '');
    load
      .then(data => { if (alive) { setLoaded({ key, data }); setUsers(data.users); setNow(new Date()); } })
      .catch(error => { if (alive) setLoaded({ key, error }); });
    return () => { alive = false; };
    // `key` carries every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = loaded && loaded.key === key ? loaded : null;
  const data = current?.data || loaded?.data;
  const loading = !current;
  const error = current?.error;

  const scopeName = scope === 'all' ? COPY.allAgents : (me.agents.find(a => a.slug === agentSlug)?.name || agentSlug || '');
  const rowsNow = clock > now ? clock : now;
  const list = (users || []).map(u => liveUser(u, rowsNow.getTime()));
  const shown = list.filter(u => u.kind === kind);
  const showAgent = scope === 'all';
  // Each kind's full number (the server's), moved by the adds / deletes made on this page since.
  const countOf = (k: ManageUserKind) => (data && k === 'internal' ? data.identities.length : data
    ? Math.max(0, data.counts[k] + list.filter(u => u.kind === k).length - data.users.filter(u => u.kind === k).length)
    : 0);
  const cut = !!data && data.truncated && kind !== 'internal' && countOf(kind) > shown.length;

  /** The server's answer replaces the row (or removes it). */
  const runAction = async (u: ManageUser, a: Action) => {
    if (a === 'delete') {
      await manageService.deleteUser(u.agentSlug, u.id);
      setUsers(prev => (prev || []).filter(x => rowKey(x) !== rowKey(u)));
    } else {
      const r = a === 'autoOff'
        ? await manageService.clearAutoSuspend(u.agentSlug, u.id)
        : await manageService.setUserSuspended(u.agentSlug, u.id, a === 'suspend');
      setUsers(prev => (prev || []).map(x => (rowKey(x) === rowKey(u) && r.user ? r.user : x)));
    }
    setConfirm(null);
  };

  const confirmWords = (u: ManageUser, a: Action) => {
    const n = nameOf(u);
    switch (a) {
      case 'suspend': return { title: COPY.confirmSuspendTitle(n), body: COPY.confirmSuspendBody, label: COPY.actSuspend };
      case 'reactivate': return { title: COPY.confirmReactivateTitle(n), body: COPY.confirmReactivateBody, label: COPY.actReactivate };
      case 'autoOff': return {
        title: COPY.confirmAutoOffTitle(n),
        body: COPY.confirmAutoOffBody(u.autoSuspendAt ? shortWhen(u.autoSuspendAt, rowsNow) : '—'),
        label: COPY.actAutoOff,
      };
      default: return { title: COPY.confirmDeleteTitle(n), body: COPY.confirmDeleteBody(u.conversations), label: COPY.actDelete };
    }
  };

  return (
    <div className={s.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{COPY.usersMenu}</h1>
          <span className={p.scopeName} dir="auto">{scopeName}</span>
        </div>
        <div className={p.controls}>
          <button type="button" className={s.addBtn} onClick={() => setAdding(true)}>+ {COPY.addUser}</button>
          <button type="button" className={p.refresh} onClick={() => setTick(n => n + 1)} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.updated} {data ? agoText(data.checkedAt, now) : '…'}</span>
          </button>
        </div>
      </header>

      {error && !data ? (
        <div className={p.message}>
          {error instanceof ManageApiError && (error.code === 'no_agent' || error.code === 'no_agent_access') ? COPY.noAgentAccess : COPY.loadFailed}
        </div>
      ) : !data ? (
        <div className={p.message}>{COPY.loading}</div>
      ) : (
        <div className={`${s.sections} ${loading ? p.stale : ''}`}>
          <div className={`${s.kinds} ${kinds.length === 2 ? s.kindsTwo : ''}`} role="group" aria-label={COPY.usersMenu}>
            {kinds.map(k => (
              <button key={k} type="button" aria-pressed={kind === k} title={COPY.kindTip[k]} onClick={() => setKind(k)}
                className={`${p.tile} ${p.tileBtn} ${s.kind} ${kind === k ? s.kindOn : ''}`}>
                <span className={s.kindTop}>
                  <span className={s.kindTitle}>{COPY.kindTitle[k]}</span>
                  <span className={s.kindCount}>{countOf(k).toLocaleString('he-IL')}</span>
                </span>
                <span className={p.tileUnit}>{COPY.kindHint[k]}</span>
              </button>
            ))}
          </div>

          <section className={`${p.card} ${s.card}`}>
            <header className={p.cardHead}>
              <h2 className={p.cardTitle}>{COPY.kindTitle[kind]} <span className={p.count}>({countOf(kind).toLocaleString('he-IL')})</span></h2>
            </header>
            {kind === 'internal' ? <IdentitiesTable identities={data.identities} now={rowsNow} onOpen={onIdentity} /> : (
              <UsersTable users={shown} now={rowsNow} showAgent={showAgent} empty={COPY.kindEmpty[kind]}
                onOpen={setOpenUser} onAction={(user, action) => setConfirm({ user, action })} />
            )}
          </section>

          {/* Reserved line: switching kinds never moves the page. */}
          <p className={s.note}>{cut ? COPY.usersTruncated(data.limit) : ' '}</p>
        </div>
      )}

      {openUser && !openConv && (
        <UserModal user={openUser} now={now} onOpenConversation={setOpenConv} onClose={() => setOpenUser(null)} />
      )}
      {openUser && openConv && (
        <ConversationModal
          conversation={{
            agentSlug: openUser.agentSlug, agentName: openUser.agentName, conversationId: openConv.id,
            customerName: openUser.name, audience: openConv.audience,
          }}
          canInvestigate={me.all}
          now={now}
          onClose={() => setOpenConv(null)}
        />
      )}
      {adding && (
        <AddUserModal
          agentSlug={scope === 'all' ? null : (agentSlug || null)}
          me={me}
          onAdded={user => {
            // Its row joins this page (when it is this page's agent), and its kind is shown.
            if (scope === 'all' || user.agentSlug.toLowerCase() === String(agentSlug || '').toLowerCase()) {
              setUsers(prev => [user, ...(prev || []).filter(x => rowKey(x) !== rowKey(user))]);
              setKind(user.kind);
            }
          }}
          onClose={() => setAdding(false)}
        />
      )}
      {confirm && (() => {
        const w = confirmWords(confirm.user, confirm.action);
        return (
          <ConfirmModal
            title={w.title}
            body={w.body}
            confirmLabel={w.label}
            danger={confirm.action === 'delete'}
            onConfirm={() => runAction(confirm.user, confirm.action)}
            onClose={() => setConfirm(null)}
            failText={err => (err instanceof ManageApiError && err.code === 'user_shared' ? COPY.actionShared
              : err instanceof ManageApiError && err.code === 'already_suspended' ? COPY.autoOffTooLate : COPY.actionFailed)}
          />
        );
      })()}
    </div>
  );
}
