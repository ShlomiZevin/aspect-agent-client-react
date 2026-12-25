/**
 * "שימוש במודלים" (#1068) — Admin's LLM Usage (#953) in the management center.
 *
 *   one agent   the same report as Admin: four tiles, every model call "by
 *               calls" (crew, add-on, model, conversation + interaction,
 *               tokens, duration, estimated cost) or "by conversations"
 *               (a row opens into its calls split by interaction), filtered
 *               by crew / add-on / model
 *   all agents  the period's calls, tokens and estimated cost per agent; a
 *               row opens that agent's page on the same period
 *
 * The period is the center's (PeriodPicker, in the address), the filters and
 * the view too. Old numbers stay on screen (dimmed) while new ones load.
 * Data: GET /api/manage/…/model-usage (server builder/services/llmUsageReport.js).
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ManageModelUsageOverview, ManageModelUsageResponse, ProblemPeriod } from '../../../types/manage';
import type { UsageConversation, UsageInteraction, UsageRun } from '../../../builder/state/builderApi';
import { ManageApiError, manageService, type ModelUsageQuery } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import { IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { agoText, dateLine } from '../../when';
import { scopePath } from '../../links';
import { periodFromParams, periodKey, periodToParams } from '../../period';
import { PeriodPicker } from '../../components/PeriodPicker/PeriodPicker';
import { U } from './modelUsageCopy';
import { compact, int, money, rowCost, seconds } from './usageFormat';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import s from './ModelUsagePage.module.css';

const PAGE = 100;
const UNLINKED = 'unlinked';
const AGENT_LEVEL = 'Agent level';
const TZ = 'Asia/Jerusalem';
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const dayFmt = new Intl.DateTimeFormat('he-IL', { timeZone: TZ, day: 'numeric', month: 'numeric' });
const startedFmt = new Intl.DateTimeFormat('he-IL', { timeZone: TZ, day: 'numeric', month: 'numeric', year: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** A group's cost: "—" when none of its calls has a price. */
function groupCost(t: { calls: number; cost: number; unpriced: number }): string {
  return t.unpriced > 0 && t.unpriced >= t.calls && t.cost === 0 ? '—' : money(t.cost);
}

/** An interaction's run time: the first call's start to the last call's end. */
function runTime(runs: UsageRun[]): number | null {
  let start = Infinity; let end = -Infinity;
  for (const r of runs) {
    if (r.durationMs == null) continue;
    start = Math.min(start, r.at - r.durationMs);
    end = Math.max(end, r.at);
  }
  return end > start ? end - start : null;
}

function Tiles({ items }: { items: { label: string; value: string; note?: string; title?: string }[] }) {
  return (
    <section className={`${p.tiles} ${s.tiles}`}>
      {items.map(t => (
        <div key={t.label} className={p.tile} title={t.title}>
          <span className={p.tileLabel}>{t.label}</span>
          <span className={`${p.tileValue} ${s.ltr}`}>{t.value}</span>
          <span className={p.tileUnit}>{t.note || ' '}</span>
        </div>
      ))}
    </section>
  );
}

function Header({ title, scopeName, period, setPeriod, now, checkedAt, loading, onRefresh }: {
  title: string; scopeName: string; period: ProblemPeriod; setPeriod: (x: ProblemPeriod) => void;
  now: Date; checkedAt?: string; loading: boolean; onRefresh: () => void;
}) {
  return (
    <header className={p.head}>
      <div className={p.titleBlock}>
        <h1 className={p.title}>{title}</h1>
        <span className={p.scopeName} dir="auto">{scopeName}</span>
      </div>
      <div className={p.controls}>
        <PeriodPicker period={period} onChange={setPeriod} now={now} />
        <span className={p.date}>{dateLine(now)}</span>
        <button type="button" className={p.refresh} onClick={onRefresh} title={COPY.refresh}>
          <IconRefresh size={14} className={loading ? p.spin : undefined} />
          <span>{COPY.updated} {checkedAt ? agoText(checkedAt, now) : '…'}</span>
        </button>
      </div>
    </header>
  );
}

// ─── One agent ────────────────────────────────────────────────────────

function RunTable({ runs, oneDay, nested, onOpenConversation }: {
  runs: UsageRun[]; oneDay: boolean; nested?: boolean; onOpenConversation?: (id: string) => void;
}) {
  return (
    <table className={`${p.table} ${s.table}`}>
      <thead>
        <tr>
          <th className={s.cTime}>{U.colTime}</th>
          <th className={s.cCrew}>{U.colCrew}</th>
          <th>{U.colAddon}</th>
          <th className={s.cModel}>{U.colModel}</th>
          {!nested && <th className={s.cConv}>{U.colConversation}</th>}
          <th className={s.cNum}>{U.colTokens}</th>
          <th className={s.cDur}>{U.colDuration}</th>
          <th className={s.cNum}>{U.colCost}</th>
        </tr>
      </thead>
      <tbody>
        {runs.map(r => (
          <tr key={r.id}>
            <td className={s.cTime}>
              {!oneDay && <span className={s.day}>{dayFmt.format(r.at)}</span>}
              <span className={s.ltr}>{timeFmt.format(r.at)}</span>
            </td>
            {r.addonScope === AGENT_LEVEL ? (
              <td className={s.cCrew} title={U.agentLevelTip}>
                <span className={s.main} dir="auto">{r.crew || '—'}</span>
                <span className={s.sub}>{U.viaAgentLevel}</span>
              </td>
            ) : (
              <td className={s.cCrew}><span className={s.main} dir="auto">{r.crew || '—'}</span></td>
            )}
            <td>
              <span className={s.main} dir="auto">{r.addonName}</span>
              <span className={s.sub} dir="auto">{r.addonType}</span>
            </td>
            <td className={s.cModel} title={r.model}>
              <span className={s.main} dir="ltr">{r.modelName}</span>
              {r.route === 'vertex' && <span className={s.sub}>{U.viaVertex}</span>}
            </td>
            {!nested && (
              <td className={s.cConv}>
                {r.conversationId ? (
                  <>
                    <button type="button" className={s.link} onClick={() => onOpenConversation?.(r.conversationId!)} title={U.openConversation}>
                      #{r.conversationId}
                    </button>
                    <span className={s.sub}>{r.interaction != null ? U.interaction(r.interaction) : '—'}</span>
                  </>
                ) : (
                  <span className={s.sub}>{U.unlinked}</span>
                )}
              </td>
            )}
            {r.kind === 'web_search' ? (
              <td className={s.cNum} title={U.searchesTip}>{U.searches(r.searches ?? 0)}</td>
            ) : (
              <td className={s.cNum} title={U.tokensTip(r.input, r.output)}>
                <span className={s.ltr}>{compact(r.input)} / {compact(r.output)}</span>
              </td>
            )}
            <td className={s.cDur}><span className={s.ltr}>{seconds(r.durationMs)}</span></td>
            <td className={s.cNum} title={r.cost == null ? U.noPriceTip : undefined}><span className={s.ltr}>{rowCost(r.cost)}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Detail = { loading: boolean; error?: boolean; interactions?: UsageInteraction[] };

function ConversationDetail({ state, oneDay, linked }: { state: Detail | undefined; oneDay: boolean; linked: boolean }) {
  if (!state || (state.loading && !state.interactions)) return <div className={s.detailNote}>{U.loadingCalls}</div>;
  if (state.error) return <div className={s.detailNote}>{U.callsFailed}</div>;
  const groups = state.interactions || [];
  if (!groups.length) return <div className={s.detailNote}>{U.noCalls}</div>;
  return (
    <>
      {groups.map(g => {
        const ms = g.interaction != null ? runTime(g.runs) : null;
        return (
          <div key={g.interaction ?? 0} className={s.turn}>
            <div className={s.turnHead}>
              <span className={s.turnTitle}>
                {g.interaction != null ? U.interaction(g.interaction) : linked ? U.interactionUnknown : U.unlinked}
              </span>
              <span className={s.turnMeta}>
                {U.callsCount(g.calls)}
                {g.searches ? ` · ${U.searches(g.searches)}` : ''}
                {' · '}<span className={s.ltr}>{compact(g.input)} / {compact(g.output)}</span>
                {' · '}<span className={s.ltr}>{groupCost(g)}</span>
                {ms != null && <span title={U.runTimeTip}> · {U.runTime(seconds(ms))}</span>}
              </span>
            </div>
            <RunTable runs={g.runs} oneDay={oneDay} nested />
          </div>
        );
      })}
    </>
  );
}

type Loaded<T> = { key: string; data?: T; error?: unknown };

function AgentUsage({ agentSlug, scopeName }: { agentSlug: string; scopeName: string }) {
  const [params, setParams] = useSearchParams();
  const period = periodFromParams(params);
  const view = params.get('view') === 'conversations' ? 'conversations' : 'runs';
  const crew = params.get('crew') ?? '';
  const addon = params.get('addon') ?? '';
  const model = params.get('model') ?? '';
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [loaded, setLoaded] = useState<Loaded<ManageModelUsageResponse> | null>(null);
  const [runs, setRuns] = useState<UsageRun[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [scrollTo, setScrollTo] = useState<string | null>(null);

  const setParam = useCallback((patch: Record<string, string | null>) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) { if (v == null || v === '') next.delete(k); else next.set(k, v); }
      return next;
    }, { replace: true });
  }, [setParams]);

  const q: ModelUsageQuery = useMemo(() => ({ crew, addon, model }), [crew, addon, model]);
  const filterKey = `${agentSlug}|${periodKey(period)}|${crew}|${addon}|${model}`;
  const key = `${filterKey}|${view}|${tick}`;
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    let alive = true;
    manageService.getAgentModelUsage(agentSlug, period, { ...q, view, limit: PAGE })
      .then(data => { if (alive) { setLoaded({ key, data }); setRuns(data.runs || []); setNow(new Date()); } })
      .catch(error => { if (alive) setLoaded({ key, error }); });
    return () => { alive = false; };
    // `key` carries every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Filters changed → opened conversations read again.
  const currentKey = useRef(filterKey);
  useEffect(() => { currentKey.current = filterKey; setDetails({}); }, [filterKey, tick]);

  const loadDetail = useCallback((id: string) => {
    const asked = filterKey;
    const keep = () => currentKey.current === asked;
    setDetails(prev => ({ ...prev, [id]: { ...(prev[id] || {}), loading: true, error: false } }));
    manageService.getAgentModelUsageConversation(agentSlug, period, id, q)
      .then(r => { if (keep()) setDetails(prev => ({ ...prev, [id]: { loading: false, interactions: r.interactions } })); })
      .catch(() => { if (keep()) setDetails(prev => ({ ...prev, [id]: { loading: false, error: true } })); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  useEffect(() => {
    if (view !== 'conversations') return;
    for (const id of opened) if (!details[id]) loadDetail(id);
  }, [view, opened, details, loadDetail]);

  const current = loaded && loaded.key === key ? loaded : null;
  const report = current?.data || loaded?.data;
  const loading = !current;
  const error = current?.error;

  useEffect(() => {
    if (!scrollTo || view !== 'conversations' || loading) return;
    const el = document.getElementById(`usage-conv-${scrollTo}`);
    if (el) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); setScrollTo(null); }
  }, [scrollTo, view, loading, report]);

  const toggle = (id: string) => setOpened(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const openConversation = (id: string) => {
    setOpened(prev => new Set(prev).add(id));
    setScrollTo(id);
    setParam({ view: 'conversations' });
  };
  const loadMore = () => {
    if (!report || loadingMore) return;
    const asked = key;
    setLoadingMore(true);
    manageService.getAgentModelUsage(agentSlug, period, { ...q, view: 'runs', offset: runs.length, limit: PAGE })
      .then(res => { if (keyRef.current === asked) setRuns(prev => [...prev, ...(res.runs || [])]); })
      .catch(() => { /* the button stays; a retry is one click */ })
      .finally(() => setLoadingMore(false));
  };

  const options = report?.options;
  const summary = report?.summary;
  const oneDay = period.range === 'today' || (period.range === 'custom' && period.from === period.to);
  const anyFilter = !!(crew || addon || model);
  const matching = summary?.calls ?? 0;
  const total = report?.total ?? 0;

  // Add-ons grouped by where they live; with a crew picked, only that crew's and the agent-level ones.
  const addonGroups = useMemo(() => {
    const groups = new Map<string, NonNullable<typeof options>['addons']>();
    for (const a of options?.addons || []) {
      const scope = a.crew || U.otherScope;
      if (crew && scope !== crew && scope !== AGENT_LEVEL && a.id !== addon) continue;
      (groups.get(scope) || groups.set(scope, []).get(scope)!).push(a);
    }
    return [...groups.entries()].sort((x, y) =>
      (x[0] === AGENT_LEVEL ? 1 : 0) - (y[0] === AGENT_LEVEL ? 1 : 0) || x[0].localeCompare(y[0]));
  }, [options, crew, addon]);

  const setPeriod = (x: ProblemPeriod) => setParams(periodToParams(x, params), { replace: true });

  return (
    <div className={p.page}>
      <Header title={U.title} scopeName={scopeName} period={period} setPeriod={setPeriod} now={now}
        checkedAt={report?.checkedAt} loading={loading} onRefresh={() => setTick(n => n + 1)} />

      {error && !report ? (
        <div className={p.message}>{error instanceof ManageApiError && error.code === 'no_agent' ? COPY.noAgentAccess : COPY.loadFailed}</div>
      ) : !report || !summary ? (
        <div className={p.message}>{COPY.loading}</div>
      ) : (
        <>
          <Tiles items={[
            { label: U.calls, value: int(summary.calls), note: summary.searches ? U.callsSearches(summary.searches) : undefined },
            { label: U.conversations, value: int(summary.conversations) },
            { label: U.tokens, value: `${compact(summary.input)} / ${compact(summary.output)}`, title: U.tokensTip(summary.input, summary.output) },
            { label: U.cost, value: money(summary.cost), note: summary.unpriced ? U.unpricedNote(summary.unpriced) : U.costNote, title: U.costTip },
          ]} />

          <div className={s.toolbar}>
            <div className={s.switch} role="group">
              {(['runs', 'conversations'] as const).map(v => (
                <button key={v} type="button" aria-pressed={view === v} className={`${s.switchBtn} ${view === v ? s.switchOn : ''}`}
                  onClick={() => setParam({ view: v === 'runs' ? null : v })}>
                  {v === 'runs' ? U.byRuns : U.byConversations}
                </button>
              ))}
            </div>
            <select className={s.select} aria-label={U.colCrew} value={crew} onChange={e => setParam({ crew: e.target.value || null })}>
              <option value="">{U.allCrews}</option>
              {(options?.crews || []).map(c => <option key={c.name} value={c.name}>{c.name || U.noCrew}</option>)}
              {crew && !(options?.crews || []).some(c => c.name === crew) && <option value={crew}>{crew}</option>}
            </select>
            <select className={`${s.select} ${s.selectWide}`} aria-label={U.colAddon} value={addon} onChange={e => setParam({ addon: e.target.value || null })}>
              <option value="">{U.allAddons}</option>
              {addonGroups.map(([scope, list]) => (
                <optgroup key={scope} label={scope}>
                  {list.map(a => <option key={a.id} value={a.id}>{a.name === a.type ? a.name : `${a.name} · ${a.type}`}</option>)}
                </optgroup>
              ))}
              {addon && !(options?.addons || []).some(a => a.id === addon) && <option value={addon}>{addon}</option>}
            </select>
            <select className={s.select} aria-label={U.colModel} value={model} onChange={e => setParam({ model: e.target.value || null })}>
              <option value="">{U.allModels}</option>
              {(options?.models || []).map(m => <option key={m.id} value={m.id}>{m.name}{m.priced ? '' : ` ${U.noPrice}`}</option>)}
              {model && !(options?.models || []).some(m => m.id === model) && <option value={model}>{model}</option>}
            </select>
            <span className={s.count} aria-live="polite">{U.matching(matching)}</span>
            {/* Always there, hidden when unused: the row never moves. */}
            <button type="button" className={`${s.clear} ${anyFilter ? '' : s.hidden}`} tabIndex={anyFilter ? 0 : -1}
              onClick={() => setParam({ crew: null, addon: null, model: null })}>
              {U.clear}
            </button>
          </div>

          <section className={`${p.card} ${s.card} ${loading ? p.stale : ''}`}>
            <div className={p.tableWrap}>
              {matching === 0 && !summary.searches ? (
                <div className={s.empty}>{anyFilter ? U.emptyFiltered : U.empty}</div>
              ) : view === 'runs' ? (
                <RunTable runs={runs} oneDay={oneDay} onOpenConversation={openConversation} />
              ) : (
                <table className={`${p.table} ${s.table}`}>
                  <thead>
                    <tr>
                      <th>{U.colConvId}</th>
                      <th className={s.cStarted}>{U.colStarted}</th>
                      <th className={s.cDur}>{U.colInteractions}</th>
                      <th className={s.cDur}>{U.colCalls}</th>
                      <th className={s.cNum}>{U.colTokens}</th>
                      <th className={s.cNum}>{U.colCost}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(report.conversations || []).map((c: UsageConversation) => {
                      const id = c.id ?? UNLINKED;
                      const isOpen = opened.has(id);
                      return (
                        <Fragment key={id}>
                          <tr id={`usage-conv-${id}`} className={`${s.convRow} ${isOpen ? s.convOpen : ''}`} onClick={() => toggle(id)}>
                            <td>
                              <button type="button" className={s.link} aria-expanded={isOpen} onClick={e => { e.stopPropagation(); toggle(id); }}>
                                <span className={s.caret} aria-hidden>{isOpen ? '▾' : '◂'}</span>
                                {c.id ? `#${c.id}` : U.unlinkedCalls}
                              </button>
                              <span className={`${s.sub} ${s.subIndent}`}>{c.id ? (U.kind[c.kind || ''] || U.kindDefault) : U.unlinked}</span>
                            </td>
                            <td className={s.cStarted}>{c.id ? startedFmt.format(c.startedAt) : '—'}</td>
                            <td className={s.cDur}>{c.interactions ?? '—'}</td>
                            <td className={s.cDur}>
                              {int(c.calls)}
                              {c.searches ? <span className={s.sub}>{U.searches(c.searches)}</span> : null}
                            </td>
                            <td className={s.cNum} title={U.tokensTip(c.input, c.output)}><span className={s.ltr}>{compact(c.input)} / {compact(c.output)}</span></td>
                            <td className={s.cNum} title={c.unpriced ? U.unpricedMark(c.unpriced) : undefined}>
                              <span className={s.ltr}>{groupCost(c)}</span>{c.unpriced > 0 && c.unpriced < c.calls && <span className={s.mark}>*</span>}
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className={s.detailRow}>
                              <td colSpan={6}>
                                <div className={s.detail}><ConversationDetail state={details[id]} oneDay={oneDay} linked={!!c.id} /></div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            {(matching > 0 || !!summary.searches) && (
              <footer className={s.foot}>
                <span>
                  {view === 'runs' ? U.shown(Math.min(runs.length, total), total) : U.convCount((report.conversations || []).filter(c => c.id).length)}
                  {report.capped ? U.capped : ''}
                </span>
                {view === 'runs' && runs.length < total ? (
                  <button type="button" className={s.more} onClick={loadMore} disabled={loadingMore}>
                    {loadingMore ? U.loadingMore : U.more(Math.min(PAGE, total - runs.length))}
                  </button>
                ) : (
                  <span>{U.footNote}</span>
                )}
              </footer>
            )}
          </section>
        </>
      )}
    </div>
  );
}

// ─── Every agent ──────────────────────────────────────────────────────

function AllUsage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const period = periodFromParams(params);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [loaded, setLoaded] = useState<Loaded<ManageModelUsageOverview> | null>(null);
  const key = `${periodKey(period)}|${tick}`;

  useEffect(() => {
    let alive = true;
    manageService.getAllModelUsage(period)
      .then(data => { if (alive) { setLoaded({ key, data }); setNow(new Date()); } })
      .catch(error => { if (alive) setLoaded({ key, error }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = loaded && loaded.key === key ? loaded : null;
  const data = current?.data || loaded?.data;
  const loading = !current;
  const setPeriod = (x: ProblemPeriod) => setParams(periodToParams(x, params), { replace: true });
  const openAgent = (slug: string) => {
    const q = periodToParams(period).toString();
    navigate(`${scopePath(slug, 'model-usage')}${q ? `?${q}` : ''}`);
  };
  const sum = data?.summary;
  const rows = data ? [...data.agents.map(a => ({ ...a, other: false as const })), ...(data.other ? [{ ...data.other, slug: '', name: U.other, other: true as const }] : [])] : [];

  return (
    <div className={p.page}>
      <Header title={U.title} scopeName={COPY.allAgents} period={period} setPeriod={setPeriod} now={now}
        checkedAt={data?.checkedAt} loading={loading} onRefresh={() => setTick(n => n + 1)} />
      {current?.error && !data ? (
        <div className={p.message}>{COPY.loadFailed}</div>
      ) : !data || !sum ? (
        <div className={p.message}>{COPY.loading}</div>
      ) : (
        <>
          <Tiles items={[
            { label: U.calls, value: int(sum.calls), note: sum.searches ? U.callsSearches(sum.searches) : undefined },
            { label: U.conversations, value: int(sum.conversations) },
            { label: U.tokens, value: `${compact(sum.input)} / ${compact(sum.output)}`, title: U.tokensTip(sum.input, sum.output) },
            { label: U.cost, value: money(sum.cost), note: sum.unpriced ? U.unpricedNote(sum.unpriced) : U.costNote, title: U.costTip },
          ]} />
          <section className={`${p.card} ${s.card} ${loading ? p.stale : ''}`}>
            <header className={p.cardHead}><h2 className={p.cardTitle}>{U.byAgentTitle} <span className={p.count}>({rows.filter(r => !r.other).length})</span></h2></header>
            <div className={p.tableWrap}>
              {rows.length === 0 ? <div className={s.empty}>{U.emptyAll}</div> : (
                <table className={`${p.table} ${s.table}`}>
                  <thead>
                    <tr>
                      <th>{U.colAgent}</th>
                      <th className={s.cDur}>{U.colCalls}</th>
                      <th className={s.cDur}>{U.conversations}</th>
                      <th className={s.cNum}>{U.colTokens}</th>
                      <th className={s.cNum}>{U.colCost}</th>
                      <th className={p.cGo}><span className={p.srOnly}>{U.details}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.slug || 'other'}>
                        <td title={r.other ? U.otherTip((r as { names: string[] }).names) : undefined}>
                          <span className={`${s.main} ${r.other ? s.muted : ''}`} dir="auto">{r.name}</span>
                        </td>
                        <td className={s.cDur}>
                          {int(r.calls)}
                          {r.searches ? <span className={s.sub}>{U.searches(r.searches)}</span> : null}
                        </td>
                        <td className={s.cDur}>{int(r.conversations)}</td>
                        <td className={s.cNum} title={U.tokensTip(r.input, r.output)}><span className={s.ltr}>{compact(r.input)} / {compact(r.output)}</span></td>
                        <td className={s.cNum} title={r.unpriced ? U.unpricedMark(r.unpriced) : undefined}>
                          <span className={s.ltr}>{groupCost(r)}</span>{r.unpriced > 0 && r.unpriced < r.calls && <span className={s.mark}>*</span>}
                        </td>
                        <td className={p.cGo}>{!r.other && <button type="button" className={p.view} onClick={() => openAgent(r.slug)}>{U.details}</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <footer className={s.foot}><span /><span>{U.footNote}</span></footer>
          </section>
        </>
      )}
    </div>
  );
}

export function ModelUsagePage({ scope, agentSlug, me }: ManagePageProps) {
  if (scope === 'all') return <AllUsage />;
  const name = me.agents.find(a => a.slug === agentSlug)?.name || agentSlug || '';
  return <AgentUsage agentSlug={agentSlug || ''} scopeName={name} />;
}
