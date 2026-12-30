/**
 * One identity of our team ("אנחנו וסימולציות", #1118) and all its
 * conversations, on a full page: a teammate's Builder identity (test chats +
 * the simulations they ran) or their agent identity (their chats as a
 * customer). The rows are the conversations page's own; a click opens the
 * full-page reader. Everything is in the address (UsersPage), so "back" works.
 * Data: GET /api/manage/…/team-identity (builder/services/teamIdentities.js).
 */

import { useEffect, useState } from 'react';
import type { ManageIdentityPage, ManageIdentitySide } from '../../../types/manageConversations';
import { ManageApiError, manageService } from '../../../services/manageService';
import { COPY } from '../../copy';
import { shortWhen } from '../../when';
import { CONV_COPY } from '../ConversationsPage/conversationsCopy';
import { ConversationRow } from '../ConversationsPage/ConversationsPage';
import c from '../ConversationsPage/ConversationsPage.module.css';
import r from '../ConversationsPage/ConversationReader.module.css';

export function IdentityPage({ agentSlug, side, email, page, onPage, onOpen, onBack }: {
  /** null = every agent. */
  agentSlug: string | null;
  side: ManageIdentitySide;
  /** null = the conversations not attributed to anybody. */
  email: string | null;
  page: number;
  onPage: (n: number) => void;
  onOpen: (agentSlug: string, conversationId: number) => void;
  onBack: () => void;
}) {
  const key = [agentSlug, side, email, page].join('|');
  const [loaded, setLoaded] = useState<{ key: string; data?: ManageIdentityPage; error?: unknown } | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let alive = true;
    manageService.getTeamIdentity(agentSlug, side, email, page)
      .then(data => { if (alive) { setLoaded({ key, data }); setNow(new Date()); } })
      .catch(error => { if (alive) setLoaded({ key, error }); });
    return () => { alive = false; };
    // `key` carries every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const loading = loaded?.key !== key;
  // Keep the previous page's rows while the next ones load.
  const data = loaded?.data;
  const error = !loading ? loaded?.error : undefined;
  const pages = Math.max(Math.ceil((data?.total ?? 0) / (data?.pageSize || 50)), 1);
  const last = data?.page === 1 ? data.conversations[0]?.lastActivityAt : null;

  return (
    <div className={c.page}>
      <button type="button" className={r.back} onClick={onBack}>→ {COPY.backToUsers}</button>
      <header className={c.head}>
        <div className={c.titleBlock}>
          <h1 className={c.title} dir="auto">{email ? data?.identity.name || email : COPY.identityNone}</h1>
          <span className={c.scopeName}>{COPY.identitySide[side]}</span>
        </div>
        <div className={c.controls}>
          <span className={c.date}>{last ? `${COPY.colLastActive}: ${shortWhen(last, now)}` : ' '}</span>
        </div>
      </header>
      {error ? (
        <div className={c.message}>{error instanceof ManageApiError && error.code === 'no_identity' ? COPY.identityMissing : COPY.loadFailed}</div>
      ) : !data ? (
        <div className={c.message}>{COPY.loading}</div>
      ) : (
        <section className={`${c.card} ${loading ? c.stale : ''}`}>
          <header className={c.cardHead}>
            <h2 className={c.cardTitle}>{COPY.conversationsTitle} <span className={c.count}>({data.total.toLocaleString('he-IL')})</span></h2>
          </header>
          <div className={c.tableWrap}>
            <table className={`${c.table} ${agentSlug ? '' : c.withAgent}`}>
              <thead>
                <tr>
                  <th className={c.cConv}>{CONV_COPY.colConversation}</th>
                  {!agentSlug && <th className={c.cAgent}>{COPY.colAgent}</th>}
                  <th className={c.cChannel}>{CONV_COPY.colChannel}</th>
                  <th className={c.cTime}>{CONV_COPY.colStarted}</th>
                  <th className={c.cTime}>{CONV_COPY.colLast}</th>
                  <th className={c.cNum}>{CONV_COPY.colMessages}</th>
                  <th className={c.cGo}><span className={c.srOnly}>{CONV_COPY.open}</span></th>
                </tr>
              </thead>
              <tbody>
                {data.conversations.length === 0 && (
                  <tr className={c.emptyRow}><td colSpan={agentSlug ? 6 : 7}>{COPY.identityEmpty}</td></tr>
                )}
                {data.conversations.map(x => (
                  <ConversationRow key={x.id} c={x} lead={null} now={now} showAgent={!agentSlug} plain onOpen={() => onOpen(x.agentSlug, x.id)} />
                ))}
              </tbody>
            </table>
          </div>
          <footer className={c.pager}>
            <span className={c.pagerText}>
              {data.total > 0 ? CONV_COPY.showing((data.page - 1) * data.pageSize + 1, Math.min(data.page * data.pageSize, data.total), data.total) : ''}
            </span>
            <button type="button" className={c.pageBtn} disabled={page <= 1} onClick={() => onPage(page - 1)}>{CONV_COPY.prevPage}</button>
            <span className={c.pageNum}>{page} / {pages}</span>
            <button type="button" className={c.pageBtn} disabled={page >= pages} onClick={() => onPage(page + 1)}>{CONV_COPY.nextPage}</button>
          </footer>
        </section>
      )}
    </div>
  );
}
