/**
 * "שיחות" (task #1066) — Admin's conversations screen, in the management
 * center: every conversation of the period, then ONE conversation read
 * turn by turn (ConversationReader).
 *
 * The list: conversation number · who · channel (WhatsApp, the site chat,
 * voice, Builder, simulation — a mark and a filter with counts) · real /
 * test · started · last activity · messages · status (customer
 * conversations: תקין / הייתה תקלה / דורש טיפול) — newest activity first,
 * 50 a page, search by number, name or phone. The period is the
 * management center's toggle. The problems page's tiles open this page
 * with `?filter=` (act · ok · problems · slow · test, #1001); the active
 * filter shows on the card and clears in one click. Everything lives in
 * the address, so "back" returns to the same list; `?c=<id>` (+ `&agent=`
 * on "all") opens a conversation.
 *
 * Design: lybi-website/art-source/ui/manage-conversations-1066/ (c-list for
 * the list, b-timeline for the conversation). Data: GET /api/manage/…/conversation-list
 * (builder/services/manageConversations.js — Admin's engine, conversationReader.js).
 */

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { CustomerProblem, ProblemPeriod } from '../../../types/manage';
import type {
  ConversationChannel, ConversationTileFilter, ManageConversationListResponse, ManageConversationListRow,
} from '../../../types/manageConversations';
import { ManageApiError, manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import { IconCheckCircle, IconClose, IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { agoText, dateLine, shortWhen } from '../../when';
import { periodFromParams, periodKey, periodToParams } from '../../period';
import { PeriodPicker } from '../../components/PeriodPicker/PeriodPicker';
import { ChannelIcon, ChannelMark } from './ChannelMark';
import { ConversationReader } from './ConversationReader';
import { CHANNEL_NAME, CHANNEL_ORDER, CONV_COPY } from './conversationsCopy';
import s from './ConversationsPage.module.css';

const REFRESH_MS = 2 * 60 * 1000;
const TILE_FILTERS: ConversationTileFilter[] = ['act', 'ok', 'problems', 'slow', 'test'];
/** A tile filter's name = the tile it came from. */
const FILTER_NAME: Record<ConversationTileFilter, string> = {
  act: COPY.kpiNeed, ok: COPY.kpiOk, problems: COPY.kpiProblems, slow: COPY.kpiSlow, test: COPY.kpiTest,
};

type Loaded = { key: string; data?: ManageConversationListResponse; error?: unknown };

const tileOf = (sp: URLSearchParams): ConversationTileFilter | null => {
  const f = sp.get('filter') as ConversationTileFilter | null;
  return f && TILE_FILTERS.includes(f) ? f : null;
};
const channelOf = (sp: URLSearchParams): ConversationChannel | null => {
  const c = sp.get('channel') as ConversationChannel | null;
  return c && CHANNEL_ORDER.includes(c) ? c : null;
};

export function ConversationsPage(props: ManagePageProps) {
  const [params, setParams] = useSearchParams();
  const update = useCallback((patch: Record<string, string | null>) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '') next.delete(k); else next.set(k, v);
      }
      return next;
    });
  }, [setParams]);

  const openId = Number(params.get('c'));
  const openAgent = props.scope === 'all' ? params.get('agent') : props.agentSlug;
  if (Number.isInteger(openId) && openId > 0 && openAgent) {
    const turn = params.get('turn');
    return (
      <ConversationReader
        agentSlug={openAgent}
        conversationId={openId}
        canInvestigate={props.me.all}
        turn={turn === null ? null : Number(turn)}
        onTurn={t => update({ turn: String(t) })}
        onBack={() => update({ c: null, agent: null, turn: null })}
      />
    );
  }
  return <ConversationList {...props} params={params} update={update} setParams={setParams} />;
}

function ConversationList({ scope, agentSlug, me, params, update, setParams }: ManagePageProps & {
  params: URLSearchParams;
  update: (patch: Record<string, string | null>) => void;
  setParams: ReturnType<typeof useSearchParams>[1];
}) {
  const period = periodFromParams(params);
  const tile = tileOf(params);
  const channel = channelOf(params);
  const q = params.get('q') || '';
  const page = Math.max(Number(params.get('page')) || 1, 1);

  const [typed, setTyped] = useState(q);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  // Typing settles for a moment before it becomes the search.
  useEffect(() => {
    if (typed === q) return;
    const t = setTimeout(() => update({ q: typed.trim() || null, page: null }), 350);
    return () => clearTimeout(t);
  }, [typed, q, update]);

  const key = [scope, agentSlug, periodKey(period), tile, channel, q, page, tick].join('|');
  useEffect(() => {
    let alive = true;
    const query = { period, q, channel, filter: tile, page };
    const load = scope === 'all'
      ? manageService.getAllConversationList(query)
      : manageService.getAgentConversationList(agentSlug || '', query);
    load
      .then(data => { if (alive) { setLoaded({ key, data }); setNow(new Date()); } })
      .catch(error => { if (alive) setLoaded({ key, error }); });
    return () => { alive = false; };
    // `key` carries every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), REFRESH_MS);
    return () => clearInterval(t);
  }, []);

  const current = loaded && loaded.key === key ? loaded : null;
  // Keep showing the previous rows while the next ones load — nothing jumps.
  const data = current?.data || (loaded?.data && loaded.data.scope === scope ? loaded.data : undefined);
  const loading = !current;
  const error = current?.error;

  const problemOf = new Map((data?.problems || []).map(x => [x.id, x]));
  const counts = data?.channelCounts;
  const pages = Math.max(Math.ceil((data?.total ?? 0) / (data?.pageSize || 50)), 1);
  const showAgent = scope === 'all';

  const setPeriod = (x: ProblemPeriod) => {
    const sp = periodToParams(x, params);
    sp.delete('page');
    setParams(sp, { replace: true });
  };
  const open = (c: ManageConversationListRow) => update({ c: String(c.id), agent: scope === 'all' ? c.agentSlug : null, turn: null });

  const scopeName = scope === 'all' ? COPY.allAgents : (me.agents.find(a => a.slug === agentSlug)?.name || agentSlug || '');
  const emptyText = q ? CONV_COPY.emptySearch : tile ? COPY.emptyFilter : period.range === 'today' ? CONV_COPY.emptyToday : CONV_COPY.empty;

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div className={s.titleBlock}>
          <h1 className={s.title}>{COPY.conversationsTitle}</h1>
          <span className={s.scopeName} dir="auto">{scopeName}</span>
        </div>
        <div className={s.controls}>
          <PeriodPicker period={period} onChange={setPeriod} now={now} />
          <span className={s.date}>{dateLine(now)}</span>
          <button type="button" className={s.refresh} onClick={() => setTick(n => n + 1)} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? s.spin : undefined} />
            <span>{COPY.updated} {data ? agoText(data.checkedAt, now) : '…'}</span>
          </button>
        </div>
      </header>

      <div className={s.filters}>
        <input className={s.search} value={typed} onChange={e => setTyped(e.target.value)}
          placeholder={CONV_COPY.searchPlaceholder} aria-label={CONV_COPY.searchLabel} dir="auto" />
        <div className={s.segments} role="tablist" aria-label={CONV_COPY.channelFilterLabel}>
          <button type="button" role="tab" aria-selected={!channel} className={`${s.segment} ${!channel ? s.segmentOn : ''}`}
            onClick={() => update({ channel: null, page: null })}>
            {CONV_COPY.allChannels} <span className={s.segCount}>{counts ? counts.all.toLocaleString('he-IL') : '·'}</span>
          </button>
          {CHANNEL_ORDER.map(k => (
            <button key={k} type="button" role="tab" aria-selected={channel === k}
              className={`${s.segment} ${channel === k ? s.segmentOn : ''}`} onClick={() => update({ channel: k, page: null })}>
              <span className={s[`ch_${k}`]}><ChannelIcon channel={k} size={13} /></span>
              {CHANNEL_NAME[k]} <span className={s.segCount}>{counts ? counts[k].toLocaleString('he-IL') : '·'}</span>
            </button>
          ))}
        </div>
      </div>

      {error && !data ? (
        <div className={s.message}>
          {error instanceof ManageApiError && error.code === 'no_agent' ? COPY.noAgentAccess : COPY.loadFailed}
        </div>
      ) : !data ? (
        <div className={s.message}>{COPY.loading}</div>
      ) : (
        <section className={`${s.card} ${loading ? s.stale : ''}`}>
          <header className={s.cardHead}>
            <h2 className={s.cardTitle}>{COPY.conversationsTitle} <span className={s.count}>({data.total.toLocaleString('he-IL')})</span></h2>
            {tile && (
              <span className={s.filter}>
                <span className={s.filterLabel}>{COPY.filterLabel}:</span>
                <span className={s.filterName}>{FILTER_NAME[tile]}</span>
                <button type="button" className={s.filterClear} onClick={() => update({ filter: null, page: null })}
                  title={COPY.clearFilter} aria-label={COPY.clearFilter}>
                  <IconClose size={12} />
                </button>
              </span>
            )}
          </header>
          <div className={s.tableWrap}>
            <table className={`${s.table} ${showAgent ? s.withAgent : ''}`}>
              <thead>
                <tr>
                  <th className={s.cConv}>{CONV_COPY.colConversation}</th>
                  {showAgent && <th className={s.cAgent}>{COPY.colAgent}</th>}
                  <th className={s.cChannel}>{CONV_COPY.colChannel}</th>
                  <th className={s.cTime}>{CONV_COPY.colStarted}</th>
                  <th className={s.cTime}>{CONV_COPY.colLast}</th>
                  <th className={s.cNum}>{CONV_COPY.colMessages}</th>
                  <th className={s.cStatus}>{CONV_COPY.colStatus}</th>
                  <th className={s.cGo}><span className={s.srOnly}>{CONV_COPY.open}</span></th>
                </tr>
              </thead>
              <tbody>
                {data.conversations.length === 0 && (
                  <tr className={s.emptyRow}>
                    <td colSpan={showAgent ? 8 : 7}>
                      <span className={s.empty}><IconCheckCircle size={16} />{emptyText}</span>
                    </td>
                  </tr>
                )}
                {data.conversations.map(c => (
                  <ConversationRow key={c.id} c={c} lead={c.problemIds.length ? problemOf.get(c.problemIds[0]) || null : null}
                    now={now} showAgent={showAgent} onOpen={() => open(c)} />
                ))}
              </tbody>
            </table>
          </div>
          <footer className={s.pager}>
            <span className={s.pagerText}>
              {data.total > 0 ? CONV_COPY.showing((page - 1) * data.pageSize + 1, Math.min(page * data.pageSize, data.total), data.total) : ''}
            </span>
            <button type="button" className={s.pageBtn} disabled={page <= 1}
              onClick={() => update({ page: page - 1 > 1 ? String(page - 1) : null })}>{CONV_COPY.prevPage}</button>
            <span className={s.pageNum}>{page} / {pages}</span>
            <button type="button" className={s.pageBtn} disabled={page >= pages}
              onClick={() => update({ page: String(page + 1) })}>{CONV_COPY.nextPage}</button>
          </footer>
        </section>
      )}
    </div>
  );
}

/** Who the conversation was with — the customer, or who tested. */
function whoOf(c: ManageConversationListRow): string {
  if (c.channel === 'simulation' && c.simulatedBy) return CONV_COPY.simulatedBy(c.simulatedBy);
  return c.ownerName || c.ownerPhone || (c.channel === 'builder' ? c.ownerUserId || '' : '') || COPY.customerNo(c.id);
}

/** A row of the list; `plain` (a teammate's conversations, #1118) = no real / test mark and no status. */
export function ConversationRow({ c, lead, now, showAgent, plain = false, onOpen }: {
  c: ManageConversationListRow; lead: CustomerProblem | null; now: Date; showAgent: boolean; plain?: boolean; onOpen: () => void;
}) {
  const state = c.status === 'act' ? { text: COPY.convAct, cls: s.statusAct }
    : c.status === 'info' ? { text: COPY.convInfo, cls: s.statusInfo }
      : c.status === 'ok' ? { text: COPY.convOk, cls: s.statusOk } : null;
  // Whose it is, is the page's title there: the row says which conversation.
  const title = !plain || c.simulatedBy ? whoOf(c) : c.name || COPY.conversationNo(c.id);
  return (
    <tr className={`${s.row} ${c.status === 'act' ? s.rowAct : ''}`} onClick={onOpen} tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}>
      <td className={s.cConv}>
        <span className={s.who} dir="auto" title={title}>{title}</span>
        <span className={s.sub}>
          {title !== COPY.conversationNo(c.id) && <span className={s.convNo}>{COPY.conversationNo(c.id)}</span>}
          {!plain && (c.audience === 'real' ? <span className={s.realTag}>{COPY.realCustomer}</span> : <span className={s.testTag}>{COPY.testTag}</span>)}
          {c.name && c.name !== title && <span className={s.convName} dir="auto" title={c.name}>{c.name}</span>}
        </span>
      </td>
      {showAgent && <td className={s.cAgent}><span className={s.clip} dir="auto" title={c.agentName}>{c.agentName}</span></td>}
      <td className={s.cChannel}><ChannelMark channel={c.channel} /></td>
      <td className={s.cTime}>{shortWhen(c.createdAt, now)}</td>
      <td className={s.cTime}>{shortWhen(c.lastActivityAt, now)}</td>
      <td className={s.cNum}>{c.messageCount.toLocaleString('he-IL')}</td>
      {!plain && (
        <td className={s.cStatus}>
          {state
            ? <span className={`${s.status} ${state.cls}`} title={lead ? `${lead.title} · ${lead.action.text}` : undefined}>{state.text}</span>
            : <span className={s.muted} title={CONV_COPY.statusNoneTitle}>{CONV_COPY.statusNone}</span>}
        </td>
      )}
      <td className={s.cGo}><button type="button" className={s.view} onClick={e => { e.stopPropagation(); onOpen(); }}>{CONV_COPY.open}</button></td>
    </tr>
  );
}
