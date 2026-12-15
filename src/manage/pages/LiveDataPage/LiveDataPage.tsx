/**
 * "מידע חי" (#1058) — information an agent collects by itself, on a schedule,
 * and uses in its conversations. A general mechanism: a source has a type
 * (today one; API / website / sheet types later) and inputs it reads.
 *
 * One agent (/lybi/manage/<slug>/live-data):
 *   every source as a card — its latest text as is (what the agent knows
 *   now), when it was updated, its state, what it reads (each input's last
 *   status) and "עדכון עכשיו"; then the runs (open one → the Builder's own
 *   run detail in a window). While anything runs the page looks again every
 *   few seconds. `?source=<key>` (from "all") brings that source into view.
 * Every agent (/lybi/manage/all/live-data, every-agent grant only):
 *   one verdict counting sources, a row per agent with a dot per source
 *   (opens that agent's page on the source), and the latest runs.
 * Nothing resizes: the notice line is reserved, a source's text and inputs
 * have a fixed height and scroll, buttons keep their width while running.
 * Setting sources up is the Builder's (and the MCP's), not this page's.
 * Data: /api/manage/…/live-data (liveData/service.js + executor.js).
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { LiveRun, LiveSource } from '../../../builder/types';
import type { ManageLiveDataResponse } from '../../../types/manage';
import { ManageApiError, manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import {
  IconAlert, IconApi, IconCheckCircle, IconData, IconFeed, IconFields, IconGlobe, IconLive, IconPlug, IconRefresh,
} from '../../icons';
import { COPY } from '../../copy';
import { agoText, shortWhen } from '../../when';
import { scopePath } from '../../links';
import { L, scheduleText, type SourceState } from './liveDataCopy';
import { LIVE_DATA_PATH, STATE_ORDER, inputRows, isRunning, readerKind, stateOf, type ReaderKind, type Starting } from './liveState';
import { LiveRunWindow, type RunRef } from './LiveRunWindow';
import { RunsTable } from './RunsTable';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import f from '../FieldsPage/FieldsPage.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import l from './LiveDataPage.module.css';

const POLL_MS = 3000;
const REFRESH_MS = 2 * 60 * 1000;

type Loaded = { key: string; data?: ManageLiveDataResponse; error?: unknown };
type Notice = { text: string; bad?: boolean };

const TONE: Record<SourceState, string> = {
  ok: l.toneOk, partial: l.tonePartial, failed: l.toneFailed, running: l.toneRunning, off: l.toneOff, never: l.toneNever,
};
const KIND_ICON: Record<ReaderKind, typeof IconFeed> = {
  feed: IconFeed, api: IconApi, web: IconGlobe, sheet: IconFields, data: IconData, other: IconPlug,
};

const loadError = (err: unknown) => (err instanceof ManageApiError && err.code === 'live_data_missing' ? L.notReady
  : err instanceof ManageApiError && err.code === 'no_agent' ? COPY.noAgentAccess : COPY.loadFailed);

const runRef = (r: LiveRun): RunRef => ({
  runId: r.id, sourceName: r.sourceName || r.sourceKey || '', agentName: r.agentName || null, startedAt: r.startedAt, seed: r,
});

/**
 * Loads one scope's live data; looks again every few seconds while `busy(data)`
 * says something runs, and every couple of minutes anyway.
 */
function useLiveData(key: string, load: () => Promise<ManageLiveDataResponse>, busy: (d: ManageLiveDataResponse) => boolean,
  onLoaded?: (next: ManageLiveDataResponse, before: ManageLiveDataResponse | undefined) => void) {
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [now, setNow] = useState(() => new Date());
  const before = useRef<ManageLiveDataResponse | undefined>(undefined);
  const k = `${key}|${tick}`;

  useEffect(() => {
    let alive = true;
    load()
      .then(data => {
        if (!alive) return;
        onLoaded?.(data, before.current);
        before.current = data;
        setLoaded({ key: k, data });
        setNow(new Date());
      })
      .catch(error => { if (alive) setLoaded(prev => ({ key: k, data: prev?.data, error })); });
    return () => { alive = false; };
    // `k` carries every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);

  const data = loaded?.data;
  const running = !!data && busy(data);
  useEffect(() => {
    const t = setTimeout(() => setTick(n => n + 1), running ? POLL_MS : REFRESH_MS);
    return () => clearTimeout(t);
  }, [running, data]);

  return { data, error: loaded?.error, loading: !loaded || loaded.key !== k, now, reload: () => setTick(n => n + 1) };
}

function Head({ scopeName, loading, data, now, onRefresh }: {
  scopeName: string; loading: boolean; data?: ManageLiveDataResponse; now: Date; onRefresh: () => void;
}) {
  return (
    <header className={p.head}>
      <div className={p.titleBlock}>
        <h1 className={p.title} title={L.titleTip}>{L.title}</h1>
        <span className={p.scopeName} dir="auto">{scopeName}</span>
      </div>
      <div className={p.controls}>
        <button type="button" className={p.refresh} onClick={onRefresh} title={COPY.refresh}>
          <IconRefresh size={14} className={loading ? p.spin : undefined} />
          <span>{COPY.updated} {data ? agoText(now.toISOString(), now) : '…'}</span>
        </button>
      </div>
    </header>
  );
}

// ─── One agent ─────────────────────────────────────────────────────

function InputList({ s }: { s: LiveSource }) {
  const rows = inputRows(s);
  return (
    <div className={l.inputs}>
      <div className={l.panelHead}>{L.inputs} <span className={p.count}>({rows.length})</span></div>
      <ul className={l.inputList}>
        {rows.length === 0 && <li className={l.faint}>{L.inputsNone}</li>}
        {rows.map(i => {
          const kind = readerKind(i.kind);
          const Icon = KIND_ICON[kind];
          return (
            <li key={i.id} className={l.input}>
              <span className={l.inputIcon} title={L.inputKind[kind]}><Icon size={14} /></span>
              <span className={l.inputName} dir="auto" title={i.url || i.name}>{i.name}</span>
              {i.status === 'failed' ? (
                <span className={`${l.inputState} ${l.inputBad}`} title={i.error || undefined}><IconAlert size={12} />{L.inputFailed}</span>
              ) : i.status === 'ok' ? (
                <span className={`${l.inputState} ${l.inputOk}`}>{L.inputItems(i.items)}</span>
              ) : (
                <span className={`${l.inputState} ${l.faint}`}>{L.inputNotYet}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SourceCard({ s, starting, busy, focus, now, onRun, onOpenRun }: {
  s: LiveSource; starting: Starting; busy: boolean; focus: boolean; now: Date;
  onRun: () => void; onOpenRun: () => void;
}) {
  const state = stateOf(s, starting);
  const running = state === 'running';
  const meta = [
    s.contentAt ? L.updatedAt(agoText(s.contentAt, now)) : L.noUpdateYet,
    scheduleText(s.schedule, s.enabled),
    s.nextRunAt ? L.next(shortWhen(s.nextRunAt, now)) : null,
  ].filter(Boolean).join(' · ');
  const keptOld = s.lastRun?.status === 'failed' && !!s.content;

  return (
    <section className={`${p.card} ${u.card} ${l.source} ${focus ? l.focus : ''}`} data-source={s.key}>
      <header className={l.sourceHead}>
        <span className={l.sourceIcon}><IconLive size={16} /></span>
        <div className={l.sourceTitle}>
          <h2 className={l.sourceName} dir="auto" title={s.name}>{s.name}</h2>
          <span className={l.sourceMeta} title={meta}>{meta}</span>
        </div>
        {s.lastRun ? (
          <button type="button" className={`${l.chip} ${l.chipBtn} ${TONE[state]}`} onClick={onOpenRun}
            title={s.lastRun.error && state === 'failed' ? s.lastRun.error : L.stateTip[state]}>
            {L.state[state]}
          </button>
        ) : (
          <span className={`${l.chip} ${TONE[state]}`} title={L.stateTip[state]}>{L.state[state]}</span>
        )}
        <button type="button" className={`${c.confirm} ${l.run}`} onClick={onRun} disabled={running || busy} title={L.runNowTip}>
          {running || busy ? <><IconRefresh size={13} className={p.spin} />{L.running}</> : L.runNow}
        </button>
      </header>
      <div className={l.sourceBody}>
        <div className={l.knows}>
          <div className={l.panelHead}>
            <span>{L.knows}</span>
            {s.contentChars > 0 && <span className={p.count}>{L.chars(s.contentChars)}</span>}
            {s.truncated && <span className={l.cut} title={L.cutTip(s.truncated.from, s.truncated.to)}>{L.cut}</span>}
            {keptOld && <span className={l.kept} title={s.lastRun?.error || undefined}>{L.keptOld}</span>}
          </div>
          {s.content ? (
            <pre className={l.text} dir="auto">{s.content}</pre>
          ) : (
            <div className={`${l.text} ${l.textEmpty}`}>{L.noText}</div>
          )}
        </div>
        <InputList s={s} />
      </div>
    </section>
  );
}

function AgentLiveData({ agentSlug, me }: { agentSlug: string; me: ManagePageProps['me'] }) {
  const [params] = useSearchParams();
  const focus = params.get('source');
  const [starting, setStarting] = useState<Starting>({});
  const startingRef = useRef<Starting>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [open, setOpen] = useState<RunRef | null>(null);
  const scrolled = useRef(false);

  const { data, error, loading, now, reload } = useLiveData(
    `agent|${agentSlug}`,
    () => manageService.getAgentLiveData(agentSlug),
    d => d.sources.some(s => isRunning(s, startingRef.current)),
    (next, before) => {
      // A run that was going and is over now: say how it ended.
      if (!before) return;
      for (const s of next.sources) {
        const was = before.sources.find(b => b.id === s.id);
        if (was && isRunning(was, startingRef.current) && !isRunning(s, startingRef.current)) {
          const failed = s.lastRun?.status === 'failed';
          setNotice({ text: failed ? L.runEndedFailed(s.name) : L.runEnded(s.name), bad: failed });
        }
      }
    },
  );

  // From "all": bring the chosen source into view once.
  useEffect(() => {
    if (!data || !focus || scrolled.current) return;
    const el = document.querySelector<HTMLElement>(`[data-source="${CSS.escape(focus)}"]`);
    if (!el) return;
    scrolled.current = true;
    // Scroll only the area that scrolls (the shell's main area, or the page on a phone) — never the frame.
    let box = el.parentElement;
    while (box && !(/(auto|scroll)/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement;
    if (box) box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 12, behavior: 'smooth' });
    else window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 12, behavior: 'smooth' });
  }, [data, focus]);

  const runNow = async (s: LiveSource) => {
    setBusy(s.key);
    setNotice(null);
    try {
      const r = await manageService.runLiveSource(agentSlug, s.key);
      startingRef.current = { ...startingRef.current, [s.key]: r.runId };
      setStarting(startingRef.current);
      setNotice({ text: r.alreadyRunning ? L.runAlready(s.name) : L.runStarted(s.name) });
      reload();
    } catch {
      setNotice({ text: L.runFailed, bad: true });
    } finally {
      setBusy(null);
    }
  };

  const scopeName = data?.agent?.name || me.agents.find(a => a.slug === agentSlug)?.name || agentSlug;
  const names = useMemo(() => new Map((data?.sources || []).map(s => [s.id, s.name])), [data]);

  return (
    <div className={u.page}>
      <Head scopeName={scopeName} loading={loading} data={data} now={now} onRefresh={() => { setNotice(null); reload(); }} />

      {!data ? (
        <div className={p.message}>{error ? loadError(error) : COPY.loading}</div>
      ) : data.sources.length === 0 ? (
        <div className={`${p.message} ${l.empty}`} title={L.emptyTip}><IconLive size={16} />{L.emptyAgent}</div>
      ) : (
        <>
          <p className={`${f.notice} ${notice?.bad ? f.noticeBad : ''} ${l.notice}`} role="status">{notice?.text || ' '}</p>
          <div className={u.sections}>
            {data.sources.map(s => (
              <SourceCard key={s.id} s={s} starting={starting} busy={busy === s.key} focus={focus === s.key} now={now}
                onRun={() => runNow(s)}
                onOpenRun={() => s.lastRun && setOpen({ runId: s.running?.runId || s.lastRun.id, sourceName: s.name, agentName: null, startedAt: s.running?.since || s.lastRun.startedAt })} />
            ))}

            <section className={`${p.card} ${u.card}`}>
              <header className={p.cardHead}>
                <h2 className={p.cardTitle}>{L.runsTitle} <span className={p.count}>({data.runs.length})</span></h2>
              </header>
              <RunsTable runs={data.runs.map(r => (r.sourceName ? r : { ...r, sourceName: names.get(r.sourceId) }))} showAgent={false} now={now}
                onOpen={r => setOpen(runRef(r))} />
            </section>
          </div>
        </>
      )}

      {open && <LiveRunWindow run={open} now={now} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ─── Every agent ───────────────────────────────────────────────────

interface AgentGroup { slug: string; name: string; sources: LiveSource[] }

function AllLiveData() {
  const [open, setOpen] = useState<RunRef | null>(null);
  const { data, error, loading, now, reload } = useLiveData(
    'all',
    () => manageService.getAllLiveData(),
    d => d.sources.some(s => isRunning(s)),
  );

  const groups = useMemo(() => {
    const by = new Map<string, AgentGroup>();
    for (const s of data?.sources || []) {
      const slug = s.agentSlug || '';
      const g = by.get(slug) || { slug, name: s.agentName || slug, sources: [] };
      g.sources.push(s);
      by.set(slug, g);
    }
    return [...by.values()];
  }, [data]);

  const counts = useMemo(() => {
    const n: Record<SourceState, number> = { ok: 0, partial: 0, failed: 0, running: 0, off: 0, never: 0 };
    for (const s of data?.sources || []) n[stateOf(s)] += 1;
    return n;
  }, [data]);
  const total = data?.sources.length || 0;
  const verdictTone = counts.failed ? l.verdictBad : counts.partial ? l.verdictWarn : l.verdictOk;
  const verdict = counts.ok === total ? L.verdictAllOk(total)
    : (['ok', 'failed', 'partial', 'running', 'never', 'off'] as SourceState[]).filter(k => counts[k]).map(k => L.verdictPart[k](counts[k])).join(', ');

  return (
    <div className={u.page}>
      <Head scopeName={COPY.allAgents} loading={loading} data={data} now={now} onRefresh={reload} />

      {!data ? (
        <div className={p.message}>{error ? loadError(error) : COPY.loading}</div>
      ) : total === 0 ? (
        <div className={`${p.message} ${l.empty}`} title={L.emptyTip}><IconLive size={16} />{L.emptyAll}</div>
      ) : (
        <div className={u.sections}>
          <div className={`${l.verdict} ${verdictTone}`} role="status">
            {counts.failed || counts.partial ? <IconAlert size={18} /> : <IconCheckCircle size={18} />}
            <span>{verdict}</span>
          </div>

          <section className={`${p.card} ${u.card}`}>
            <header className={p.cardHead}>
              <h2 className={p.cardTitle}>{L.agentsTitle} <span className={p.count}>({groups.length})</span></h2>
            </header>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${l.agents}`}>
                <thead>
                  <tr>
                    <th className={l.cAgentName}>{L.colAgent}</th>
                    <th>{L.colSources}</th>
                    <th className={l.cUpdated}>{L.colUpdated}</th>
                    <th className={l.cAgentState}>{L.colStatus}</th>
                    <th className={l.cGo}><span className={p.srOnly}>{L.open}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map(g => <AgentRow key={g.slug} g={g} now={now} />)}
                </tbody>
              </table>
            </div>
          </section>

          <section className={`${p.card} ${u.card}`}>
            <header className={p.cardHead}>
              <h2 className={p.cardTitle}>{L.recentRuns}</h2>
            </header>
            <RunsTable runs={data.runs.slice(0, 50)} showAgent now={now} onOpen={r => setOpen(runRef(r))} />
          </section>
        </div>
      )}

      {open && <LiveRunWindow run={open} now={now} onClose={() => setOpen(null)} />}
    </div>
  );
}

function AgentRow({ g, now }: { g: AgentGroup; now: Date }) {
  const states = g.sources.map(s => stateOf(s));
  const worst = STATE_ORDER.find(x => states.includes(x)) || 'ok';
  const failed = states.filter(x => x === 'failed').length;
  const latest = g.sources.map(s => s.contentAt).filter((x): x is string => !!x).sort().pop() || null;
  const href = scopePath(g.slug, LIVE_DATA_PATH);
  const label = worst === 'failed' ? L.agentNeeds(failed)
    : worst === 'partial' ? L.agentPartial
      : states.every(x => x === 'off') ? L.agentOff
        : states.some(x => x === 'running') ? L.state.running
          : states.every(x => x === 'never') ? L.state.never : L.agentOk;
  const tone = worst === 'failed' || worst === 'partial' ? TONE[worst]
    : states.every(x => x === 'off') ? TONE.off : states.some(x => x === 'running') ? TONE.running
      : states.every(x => x === 'never') ? TONE.never : TONE.ok;
  return (
    <tr>
      <td className={l.cAgentName} data-label={L.colAgent}>
        <Link to={href} className={`${p.agentLink} ${u.clip}`} dir="auto" title={L.openTip}>{g.name}</Link>
      </td>
      <td data-label={L.colSources}>
        <span className={l.dots}>
          {g.sources.map((s, i) => (
            <Link key={s.id} to={`${href}?source=${encodeURIComponent(s.key)}`} className={`${l.dot} ${TONE[states[i]]}`}
              title={L.dotTip(s.name, L.state[states[i]])} aria-label={L.dotTip(s.name, L.state[states[i]])} />
          ))}
        </span>
      </td>
      <td className={l.cUpdated} data-label={L.colUpdated}>{latest ? agoText(latest, now) : '—'}</td>
      <td className={l.cAgentState} data-label={L.colStatus}><span className={`${l.chip} ${tone}`}>{label}</span></td>
      <td className={l.cGo}><Link to={href} className={`${p.view} ${l.openLink}`} title={L.openTip}>{L.open}</Link></td>
    </tr>
  );
}

export function LiveDataPage({ scope, agentSlug, me }: ManagePageProps) {
  return scope === 'all' ? <AllLiveData /> : <AgentLiveData agentSlug={agentSlug || ''} me={me} />;
}
