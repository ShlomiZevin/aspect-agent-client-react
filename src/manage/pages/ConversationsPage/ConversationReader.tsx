/**
 * One conversation, read turn by turn (task #1066) — Admin's conversation
 * reader on ONE page of the management center:
 *
 *   header   who · conversation number · channel · real / test · agent ·
 *            started · last activity · turns · the phase it is in now ·
 *            "פתיחה ב־Builder" (the Lybi team)
 *   right    the conversation in turns: the customer's message, the
 *            agent's reply with its response time (how long the customer
 *            waited — the reply's replyTiming; older replies show the
 *            steps' own time), the phase, failed steps, a phase change,
 *            and any problem of the management center under the message
 *            it happened on. A turn is picked by clicking it. On WhatsApp
 *            each agent message says where it got to (sent / delivered /
 *            read / failed, #1100), and the Lybi team can send an approved
 *            template from here ("שליחת תבנית", SendTemplateModal, #1101).
 *   left     the picked turn: what the agent did (every step in order,
 *            parallel ones grouped, what each concluded, its time, failed /
 *            skipped; a step opens to its result, what it saved, its input
 *            and the raw answer) and what the agent knew after it (the
 *            profile fields known, what was new in that turn, its thinking,
 *            and the Profiler panels after the last turn).
 *
 * Data: GET /api/manage/agents/:slug/conversations/:id/reader and …/runs/:runId
 * (builder/services/manageConversations.js → conversationReader.js — the
 * same engine as Admin). Turns: src/builder/conversationTurns.ts (shared
 * with Admin). Design: art-source/ui/manage-conversations-1066/b-timeline.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ConversationRunSummary, PersistedAddonRun } from '../../../builder/state/builderApi';
import {
  agentViewAt, buildTurns, humanize, isBad, isPlainObject, lastRunTurn, short, type Turn as TurnOf,
} from '../../../builder/conversationTurns';
import type { ManageConversationReader, ReaderMessage, WhatsAppDelivery } from '../../../types/manageConversations';
import { manageService } from '../../../services/manageService';
import { IconAlert, IconChecks, IconChevronDown, IconClock, IconExternal, IconSend } from '../../icons';
import { COPY } from '../../copy';
import { shortWhen } from '../../when';
import { builderConversationHref } from '../../links';
import { HandlingChip } from '../CustomerProblemsPage/ProblemParts';
import { ChannelMark } from './ChannelMark';
import { CONV_COPY, STEP_TYPE, WA_CONV, summaryLine } from './conversationsCopy';
import { SendTemplateModal } from './SendTemplateModal';
import s from './ConversationReader.module.css';

type Turn = TurnOf<ReaderMessage>;
type Problem = ManageConversationReader['problems'][number];

interface Props {
  agentSlug: string;
  conversationId: number;
  /** The Lybi team (every-agent grant) — sees "פתיחה ב־Builder". */
  canInvestigate: boolean;
  turn: number | null;
  onTurn: (n: number) => void;
  onBack: () => void;
}

/** "0.8 שנ׳" · "12 שנ׳" · "1:42 דק׳". */
function secs(ms: number): string {
  if (ms < 60000) {
    const v = ms / 1000;
    return `${v < 10 ? v.toFixed(1) : Math.round(v)} שנ׳`;
  }
  const m = Math.floor(ms / 60000);
  const r = Math.round((ms % 60000) / 1000);
  return `${m}:${String(r).padStart(2, '0')} דק׳`;
}

const clipText = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
const turnLabel = (n: number) => (n === 0 ? CONV_COPY.opening : CONV_COPY.turnNo(n));

export function ConversationReader({ agentSlug, conversationId, canInvestigate, turn, onTurn, onBack }: Props) {
  const [loaded, setLoaded] = useState<{ id: number; data?: ManageConversationReader; error?: unknown } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [tick, setTick] = useState(0);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let alive = true;
    manageService.getConversationReader(agentSlug, conversationId)
      .then(data => { if (alive) { setLoaded({ id: conversationId, data }); setNow(new Date()); } })
      .catch(error => { if (alive) setLoaded({ id: conversationId, error }); });
    return () => { alive = false; };
  }, [agentSlug, conversationId, tick]);

  const data = loaded?.id === conversationId ? loaded.data : undefined;
  const failed = loaded?.id === conversationId && !!loaded.error;
  const turns = useMemo(() => (data ? buildTurns(data.messages, data.runs) : []), [data]);
  const selected = turns.find(t => t.n === turn) ?? turns.find(t => t.user) ?? turns[0] ?? null;
  const idx = selected ? turns.indexOf(selected) : -1;
  const userTurns = turns.reduce((m, t) => Math.max(m, t.n), 0);
  const marks = useMemo(() => {
    const by = new Map<number | null, Problem[]>();
    for (const x of data?.problems || []) by.set(x.anchorMessageId, [...(by.get(x.anchorMessageId) || []), x]);
    return by;
  }, [data]);

  // Bring the picked turn into view: once when opened on a turn (a shared link), and on ‹ ›.
  const turnRefs = useRef(new Map<number, HTMLElement>());
  const scrolled = useRef(false);
  useEffect(() => {
    if (!data || turn === null || scrolled.current) return;
    scrolled.current = true;
    requestAnimationFrame(() => turnRefs.current.get(turn)?.scrollIntoView({ block: 'center' }));
  }, [data, turn]);
  const go = (n: number) => {
    onTurn(n);
    requestAnimationFrame(() => turnRefs.current.get(n)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  };

  const c = data?.conversation;
  const who = c ? (c.channel === 'simulation' && c.simulatedBy ? CONV_COPY.simulatedBy(c.simulatedBy)
    : c.ownerName || c.ownerPhone || COPY.customerNo(c.id)) : COPY.conversationNo(conversationId);

  return (
    <div className={s.page}>
      <header className={s.head}>
        <button type="button" className={s.back} onClick={onBack}>→ {CONV_COPY.back}</button>
        <div className={s.headMain}>
          <div className={s.titleRow}>
            <h1 className={s.title} dir="auto">{who}</h1>
            <span className={s.convNo}>{COPY.conversationNo(conversationId)}</span>
            {c && <ChannelMark channel={c.channel} />}
            {c && (c.audience === 'real' ? <span className={s.realTag}>{COPY.realCustomer}</span> : <span className={s.testTag}>{COPY.testConversation}</span>)}
            <span className={s.spacer} />
            {canInvestigate && c?.channel === 'whatsapp' && (
              <button type="button" className={s.sendBtn} onClick={() => setSending(true)} title={WA_CONV.sendBtnTip}>
                <IconSend size={14} />{WA_CONV.sendBtn}
              </button>
            )}
            {canInvestigate && (
              <a className={s.builderBtn} href={builderConversationHref(agentSlug, conversationId)} target="_blank" rel="noopener noreferrer"
                title={CONV_COPY.openInBuilderTitle}>
                <IconExternal size={14} />{CONV_COPY.openInBuilder}
              </a>
            )}
          </div>
          <dl className={s.facts}>
            <div><dt>{CONV_COPY.agent}</dt><dd dir="auto">{c?.agentName || '…'}</dd></div>
            <div><dt>{CONV_COPY.started}</dt><dd>{c ? shortWhen(c.createdAt, now) : '…'}</dd></div>
            <div><dt>{CONV_COPY.lastActivity}</dt><dd>{c ? shortWhen(c.lastActivityAt || c.createdAt, now) : '…'}</dd></div>
            <div><dt>{CONV_COPY.turns}</dt><dd>{c ? userTurns : '…'}</dd></div>
            <div><dt>{CONV_COPY.phaseNow}</dt><dd dir="auto">{c ? (c.crewName || '—') : '…'}</dd></div>
          </dl>
        </div>
      </header>

      {failed ? (
        <div className={s.message}>{CONV_COPY.failed}</div>
      ) : !data ? (
        <div className={s.message}>{CONV_COPY.loading}</div>
      ) : (
        <div className={s.body}>
          <section className={`${s.card} ${s.chat}`} aria-label={CONV_COPY.convTitle}>
            <h2 className={s.cardTitle}>{CONV_COPY.convTitle}</h2>
            <div className={s.scroll}>
              {turns.length === 0 && <p className={s.quiet}>{CONV_COPY.noMessages}</p>}
              {(marks.get(null) || []).map(x => <ProblemMark key={x.id} x={x} />)}
              {turns.map(t => (
                <TurnBlock key={t.n} t={t} on={t === selected} now={now} marks={marks} onPick={() => onTurn(t.n)}
                  setRef={el => { if (el) turnRefs.current.set(t.n, el); else turnRefs.current.delete(t.n); }} />
              ))}
            </div>
          </section>

          <div className={s.side}>
            <section className={s.card} aria-label={CONV_COPY.didTitle('')}>
              {selected ? (
                <StepsCard key={selected.n} agentSlug={agentSlug} t={selected} total={userTurns}
                  canPrev={idx > 0} canNext={idx >= 0 && idx < turns.length - 1}
                  onPrev={() => idx > 0 && go(turns[idx - 1].n)} onNext={() => idx < turns.length - 1 && go(turns[idx + 1].n)} />
              ) : <p className={s.quiet}>{CONV_COPY.pickTurn}</p>}
            </section>
            {selected && <AgentView data={data} turn={selected.n} />}
          </div>
        </div>
      )}
      {sending && (
        <SendTemplateModal agentSlug={agentSlug} conversationId={conversationId}
          onSent={() => { setSending(false); setTick(x => x + 1); }} onClose={() => setSending(false)} />
      )}
    </div>
  );
}

// ─── The conversation ──────────────────────────────────────────────

/** How long the customer waited for a turn's reply: the reply's own timing, else the steps' time. */
function waitOf(t: Turn): { ms: number; measured: boolean; firstMs: number | null } | null {
  const timed = t.replies.find(m => m.replyMs !== null);
  if (timed && timed.replyMs !== null) return { ms: timed.replyMs, measured: true, firstMs: timed.firstTextMs };
  return t.ms > 0 ? { ms: t.ms, measured: false, firstMs: null } : null;
}

function TurnBlock({ t, on, now, marks, onPick, setRef }: {
  t: Turn; on: boolean; now: Date; marks: Map<number | null, Problem[]>; onPick: () => void; setRef: (el: HTMLElement | null) => void;
}) {
  const wait = t.user ? waitOf(t) : null;
  return (
    <article ref={setRef} className={`${s.turn} ${on ? s.turnOn : ''}`} onClick={onPick} tabIndex={0} aria-pressed={on}
      onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) onPick(); }}>
      <div className={s.turnHead}>
        <span className={s.turnNum}>{t.n === 0 ? '·' : t.n}</span>
        <span className={s.turnName}>{turnLabel(t.n)}</span>
        {t.crew && <span className={s.crewChip} dir="auto">{t.crew}</span>}
        {t.moved && <span className={s.moveChip} dir="auto">← {CONV_COPY.movedTo(t.moved)}</span>}
        {t.failed > 0 && <span className={s.badChip}>{CONV_COPY.stepsFailed(t.failed)}</span>}
        <span className={s.spacer} />
        {wait && (
          <span className={`${s.wait} ${wait.ms > 60000 ? s.waitSlow : ''}`}
            title={wait.measured ? `${CONV_COPY.waitedTitle}${wait.firstMs !== null ? ` · ${CONV_COPY.firstWord(secs(wait.firstMs))}` : ''}` : CONV_COPY.stepsTimeTitle}>
            <IconClock size={12} />
            {wait.measured ? CONV_COPY.waited : CONV_COPY.stepsTime}: {secs(wait.ms)}
          </span>
        )}
      </div>
      {t.user && (
        <>
          <div className={s.msgCustomer}>
            <span className={s.msgWho}>{CONV_COPY.customer} · {shortWhen(t.user.createdAt, now)}</span>
            <p className={s.msgText} dir="auto">{t.user.content}</p>
          </div>
          {(marks.get(t.user.id) || []).map(x => <ProblemMark key={x.id} x={x} />)}
        </>
      )}
      {t.replies.map(m => (
        <div key={m.id}>
          <div className={s.msgAgent}>
            <span className={s.msgWho}>
              {m.whatsapp && <DeliveryMark d={m.whatsapp} now={now} />}
              {CONV_COPY.agentRole} · {shortWhen(m.createdAt, now)}
            </span>
            <p className={s.msgText} dir="auto">{m.content}</p>
          </div>
          {(marks.get(m.id) || []).map(x => <ProblemMark key={x.id} x={x} />)}
        </div>
      ))}
    </article>
  );
}

/**
 * Where a WhatsApp message got to (#1100) — design b-delivery-flare: a small
 * mark before the agent's "who · when" line; the hover says when, and for a
 * failed one Meta's reason (or why it never went out).
 */
function DeliveryMark({ d, now }: { d: WhatsAppDelivery; now: Date }) {
  const word = d.notSent ? WA_CONV.notSent : WA_CONV.state[d.state];
  const tip = [
    `${d.notSent ? WA_CONV.notSentTip : WA_CONV.stateTip[d.state]}${d.at ? ` · ${shortWhen(d.at, now)}` : ''}`,
    d.reason,
    d.template ? WA_CONV.asTemplate(d.template.name) : null,
    d.parts > 1 ? WA_CONV.inParts(d.parts) : null,
  ].filter(Boolean).join('\n');
  const cls = d.state === 'failed' ? s.dFailed : d.state === 'read' ? s.dRead : d.state === 'delivered' ? s.dDelivered : s.dSent;
  return (
    <span className={`${s.delivery} ${cls}`} title={tip}>
      {d.state === 'failed' ? <IconAlert size={12} /> : d.state === 'sent' ? <IconSend size={12} /> : <IconChecks size={13} />}
      {word}
    </span>
  );
}

/**
 * A problem of the management center, under the message it happened on (the
 * problems page's words) — with what it means and its handling status (#1065).
 */
function ProblemMark({ x }: { x: Problem }) {
  const act = x.action.tone === 'act';
  return (
    <div className={`${s.problem} ${act ? s.problemAct : ''}`}>
      <span className={s.problemHead}>
        <span className={s.problemKind}>{COPY.kind[x.type] || x.type}</span>
        <span className={s.problemTitle}>{x.title}</span>
      </span>
      {x.detail && <span className={s.problemDetail}>{x.detail}</span>}
      {x.explanation && <span className={s.problemDetail}>{COPY.fExplain}: {x.explanation.name} — {x.explanation.about}</span>}
      <span className={s.problemChips}>
        <span className={`${s.chip} ${act ? s.chipAct : s.chipOk}`}>{x.action.text}</span>
        {x.handling && <HandlingChip h={x.handling} now={new Date()} />}
      </span>
    </div>
  );
}

// ─── What the agent did in the picked turn ─────────────────────────

function statusOf(run: ConversationRunSummary): { label: string; cls: string } {
  if (run.error?.code === 'output_cut_off') return { label: CONV_COPY.stCut, cls: s.stBad };
  if (isBad(run)) return { label: CONV_COPY.stFailed, cls: s.stBad };
  if (run.status === 'skipped') return { label: CONV_COPY.stSkipped, cls: s.stSkip };
  if (run.status === 'running') return { label: CONV_COPY.stRunning, cls: s.stSkip };
  return { label: CONV_COPY.stDone, cls: s.stOk };
}

function StepsCard({ agentSlug, t, total, canPrev, canNext, onPrev, onNext }: {
  agentSlug: string; t: Turn; total: number; canPrev: boolean; canNext: boolean; onPrev: () => void; onNext: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const before = t.before.map((r, i) => ({ r, n: i + 1 }));
  const after = t.after.map((r, i) => ({ r, n: before.length + i + 1 }));
  // Consecutive steps with the same group number ran in parallel.
  const groups: { key: number; items: typeof before }[] = [];
  for (const it of before) {
    const last = groups[groups.length - 1];
    if (last && last.key === it.r.group) last.items.push(it); else groups.push({ key: it.r.group, items: [it] });
  }
  const talkerId = [...t.before].reverse().find(r => r.pluginId === 'talker')?.id ?? null;
  const replies = t.replies.map(m => (
    <div key={m.id} className={s.replyCard}>
      <span className={s.replyLabel}>{CONV_COPY.reply}</span>
      <p className={s.replyText} dir="auto">{clipText(m.content, 400)}</p>
    </div>
  ));
  const row = ({ r, n }: { r: ConversationRunSummary; n: number }) => (
    <StepRow key={r.id} agentSlug={agentSlug} run={r} num={n} open={open === r.id} onToggle={() => setOpen(o => (o === r.id ? null : r.id))} />
  );

  return (
    <>
      <div className={s.cardHeadRow}>
        <h2 className={s.cardTitle}>{CONV_COPY.didTitle(turnLabel(t.n))}</h2>
        {t.ms > 0 && <span className={s.totalTime} title={CONV_COPY.stepsTimeTitle}><IconClock size={12} />{secs(t.ms)}</span>}
        <span className={s.spacer} />
        <div className={s.turnNav}>
          <button type="button" className={s.navBtn} disabled={!canPrev} onClick={onPrev} aria-label={CONV_COPY.prevTurn} title={CONV_COPY.prevTurn}>›</button>
          <span className={s.navText}>{t.n} / {total}</span>
          <button type="button" className={s.navBtn} disabled={!canNext} onClick={onNext} aria-label={CONV_COPY.nextTurn} title={CONV_COPY.nextTurn}>‹</button>
        </div>
      </div>
      <div className={s.scroll}>
        {t.user && (
          <div className={s.trigger}>
            <span className={s.triggerLabel}>{CONV_COPY.trigger}</span>
            <span className={s.triggerText} dir="auto">“{clipText(t.user.content, 240)}”</span>
          </div>
        )}
        <div className={s.timeline}>
          {groups.length === 0 && <p className={s.quiet}>{CONV_COPY.noStepsBefore}</p>}
          {groups.map(g => (
            <div key={g.key} className={g.items.length > 1 ? s.parallel : undefined}>
              {g.items.length > 1 && <div className={s.parallelLabel}>{CONV_COPY.parallel}</div>}
              {g.items.map(it => (
                <div key={it.r.id}>
                  {row(it)}
                  {it.r.id === talkerId && replies}
                </div>
              ))}
            </div>
          ))}
          {!talkerId && replies}
        </div>
        {after.length > 0 && (
          <div className={s.after}>
            <div className={s.afterTitle}>{CONV_COPY.afterTitle} <span className={s.muted}>· {CONV_COPY.afterSub}</span></div>
            <div className={s.timeline}>{after.map(row)}</div>
          </div>
        )}
      </div>
    </>
  );
}

function StepRow({ agentSlug, run, num, open, onToggle }: {
  agentSlug: string; run: ConversationRunSummary; num: number; open: boolean; onToggle: () => void;
}) {
  const status = statusOf(run);
  const bad = isBad(run);
  const fields = run.writes.filter(w => w.kind !== 'thinking' && w.value !== null && w.value !== undefined && w.value !== '');
  const thinkingAreas = [...new Set(run.writes.filter(w => w.kind === 'thinking' && w.field).map(w => w.domain || 'thinking'))];
  return (
    <div className={`${s.step} ${open ? s.stepOpen : ''} ${bad ? s.stepBad : ''} ${run.status === 'skipped' ? s.stepSkip : ''}`}>
      <button type="button" className={s.stepHead} onClick={onToggle} aria-expanded={open}>
        <span className={`${s.stepNum} ${bad ? s.stepNumBad : ''}`}>{num}</span>
        <span className={s.stepMain}>
          <span className={s.stepTop}>
            <span className={s.stepName} dir="auto">{run.label}</span>
            <span className={s.stepType}>{STEP_TYPE[run.pluginId] || humanize(run.pluginId)}</span>
            <span className={`${s.stPill} ${status.cls}`}>{status.label}</span>
            {run.status !== 'skipped' && run.durationMs != null && <span className={s.stepTime}>{secs(run.durationMs)}</span>}
          </span>
          <span className={`${s.stepSummary} ${bad ? s.badText : ''}`} dir="auto">{summaryLine(run.summary || '—', run.transitionTo)}</span>
          {(fields.length > 0 || thinkingAreas.length > 0) && (
            <span className={s.chips}>
              {fields.slice(0, 4).map((w, i) => (
                <span key={i} className={s.fieldChip} dir="auto">{humanize(w.field)} = {clipText(short(w.value), 28)}</span>
              ))}
              {fields.length > 4 && <span className={s.moreChip}>+{fields.length - 4}</span>}
              {!fields.length && thinkingAreas.map(a => <span key={a} className={`${s.fieldChip} ${s.thinkChip}`}>{CONV_COPY.savedThinking} · {humanize(a)}</span>)}
            </span>
          )}
        </span>
        <IconChevronDown size={14} className={`${s.caret} ${open ? s.caretOpen : ''}`} />
      </button>
      {run.transitionTo && <div className={s.moveLine} dir="auto">{CONV_COPY.movedLine(run.transitionTo)}</div>}
      {open && <StepDetail agentSlug={agentSlug} run={run} />}
    </div>
  );
}

/** An opened step: its result read as a document, what it saved, then its input and raw answer folded. */
function StepDetail({ agentSlug, run }: { agentSlug: string; run: ConversationRunSummary }) {
  const [full, setFull] = useState<PersistedAddonRun | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    manageService.getConversationRun(agentSlug, run.id)
      .then(r => { if (alive) setFull(r); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [agentSlug, run.id]);
  const d = full?.runData;
  const parsed = d?.parsedOutput;
  const skipped = run.status === 'skipped';

  return (
    <div className={s.detail}>
      {run.modelLabel && <div className={s.detailModel}>{CONV_COPY.model}: {run.modelLabel.providerName} · {run.modelLabel.modelName}</div>}
      {run.error?.message && <div className={s.runError} dir="auto">{run.error.message}</div>}
      {d?.refusal && <div className={s.runError}>{CONV_COPY.refused}</div>}
      {skipped && <div className={s.skipNote} dir="auto">{CONV_COPY.skippedWhy(run.summary || '—')}</div>}

      {!full ? <p className={s.quiet}>{failed ? COPY.loadFailed : CONV_COPY.stepLoading}</p> : !skipped && (
        <section className={s.dSection}>
          <div className={s.dHead}><span className={s.dTitle}>{CONV_COPY.output}</span><span className={s.dSub}>{CONV_COPY.outputSub}</span></div>
          {parsed !== undefined && parsed !== null
            ? <ValueView value={parsed} />
            : <div className={s.textBlock} dir="auto">{d?.rawOutput ? <LongText text={d.rawOutput} /> : CONV_COPY.nothingNew}</div>}
        </section>
      )}

      {run.writes.length > 0 && (
        <section className={s.dSection}>
          <div className={s.dHead}><span className={s.dTitle}>{CONV_COPY.saved}</span><span className={s.dSub}>{CONV_COPY.savedSub}</span></div>
          <ol className={s.savedList}>
            {run.writes.map((w, i) => (
              <li key={i} className={s.savedItem}>
                <span className={s.savedKey} dir="auto">{humanize(w.field)}</span>
                <span className={s.savedVal} dir="auto">{clipText(short(w.value), 200)}</span>
                <span className={`${s.savedWhere} ${w.kind === 'thinking' ? s.thinkChip : ''}`}>
                  {w.kind === 'thinking' ? CONV_COPY.savedThink(humanize(w.domain || 'thinking')) : CONV_COPY.savedProfile}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {full && (
        <>
          <Fold title={CONV_COPY.input} sub={CONV_COPY.inputSub} copy={d?.prompt || ''}>
            <pre className={s.pre} dir="auto">{d?.prompt || CONV_COPY.notRecorded}</pre>
          </Fold>
          <Fold title={CONV_COPY.raw} sub={CONV_COPY.rawSub} copy={d?.rawOutput || ''}>
            <pre className={s.pre} dir="auto">{d?.rawOutput || CONV_COPY.notRecorded}</pre>
          </Fold>
        </>
      )}
    </div>
  );
}

function Fold({ title, sub, copy, children }: { title: string; sub: string; copy: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <section className={s.fold}>
      <div className={s.foldHead}>
        <button type="button" className={s.foldBtn} onClick={() => setOpen(o => !o)} aria-expanded={open}>
          <IconChevronDown size={13} className={`${s.caret} ${open ? s.caretOpen : ''}`} />
          <span className={s.dTitle}>{title}</span><span className={s.dSub}>{sub}</span>
        </button>
        {open && copy && (
          <button type="button" className={s.copyBtn}
            onClick={async () => { try { await navigator.clipboard.writeText(copy); setDone(true); setTimeout(() => setDone(false), 1400); } catch { /* refused */ } }}>
            {done ? CONV_COPY.copied : CONV_COPY.copy}
          </button>
        )}
      </div>
      {open && <div className={s.foldBody}>{children}</div>}
    </section>
  );
}

/** Any step result as a document: short values as facts, long ones as paragraphs, lists, nested parts. */
function ValueView({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined || value === '') return <span className={s.muted}>—</span>;
  if (typeof value === 'string') return <span dir="auto"><LongText text={value} /></span>;
  if (typeof value !== 'object') return <span>{value === true ? CONV_COPY.yes : value === false ? CONV_COPY.no : String(value)}</span>;
  if (Array.isArray(value)) return <ListView items={value} depth={depth} />;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (entries.length === 0) return <span className={s.muted}>{CONV_COPY.nothingNew}</span>;
  const facts = entries.filter(([, v]) => typeof v !== 'object' && String(v).length <= 90);
  const rest = entries.filter(([, v]) => !(typeof v !== 'object' && String(v).length <= 90));
  return (
    <div className={depth > 0 ? s.nested : s.outStack}>
      {facts.length > 0 && (
        <div className={s.factGrid}>
          {facts.map(([k, v]) => (
            <div key={k} className={s.fact}>
              <span className={s.factKey} dir="auto">{humanize(k)}</span>
              <span className={s.factVal} dir="auto"><ValueView value={v} depth={depth + 1} /></span>
            </div>
          ))}
        </div>
      )}
      {rest.map(([k, v]) => (
        <div key={k} className={s.para}>
          <div className={s.paraKey} dir="auto">
            {humanize(k)}{Array.isArray(v) && <span className={s.countPill}>{v.length}</span>}
          </div>
          <ValueView value={v} depth={depth + 1} />
        </div>
      ))}
    </div>
  );
}

function ListView({ items, depth }: { items: unknown[]; depth: number }) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return <span className={s.muted}>{CONV_COPY.none}</span>;
  if (items.every(x => !x || typeof x !== 'object')) {
    return <ul className={s.bullets}>{items.map((x, i) => <li key={i} dir="auto">{short(x)}</li>)}</ul>;
  }
  const shown = all ? items : items.slice(0, 3);
  return (
    <ol className={s.itemList}>
      {shown.map((x, i) => (
        <li key={i} className={s.item}>
          <span className={s.itemNum}>{i + 1}</span>
          <div className={s.itemBody}>{isPlainObject(x) ? <ValueView value={x} depth={depth + 1} /> : <span dir="auto">{short(x)}</span>}</div>
        </li>
      ))}
      {items.length > 3 && (
        <button type="button" className={s.linkBtn} onClick={() => setAll(v => !v)}>
          {all ? CONV_COPY.showLess : CONV_COPY.showMore(items.length - 3)}
        </button>
      )}
    </ol>
  );
}

function LongText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (text.length <= 320) return <>{text}</>;
  return (
    <>
      {open ? text : `${text.slice(0, 320)}…`}{' '}
      <button type="button" className={s.linkBtn} onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>{open ? CONV_COPY.less : CONV_COPY.more}</button>
    </>
  );
}

// ─── What the agent knew after the picked turn ─────────────────────

function AgentView({ data, turn }: { data: ManageConversationReader; turn: number }) {
  const { fields, panels } = data.profile;
  const { known, newNow, thinking } = useMemo(() => agentViewAt(data.runs, turn), [data.runs, turn]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof fields>();
    for (const f of fields) {
      const k = f.domain || '';
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(f);
    }
    return [...m.entries()]
      .map(([k, list]) => ({
        key: k,
        list: [...list].sort((a, b) => Number(known.has(b.name)) - Number(known.has(a.name))),
        knownCount: list.filter(f => known.has(f.name)).length,
      }))
      .sort((a, b) => b.knownCount - a.knownCount);
  }, [fields, known]);
  const filled = fields.filter(f => known.has(f.name)).length;
  const isLast = turn >= lastRunTurn(data.runs);

  return (
    <section className={`${s.card} ${s.viewCard}`}>
      <div className={s.cardHeadRow}>
        <h2 className={s.cardTitle}>{CONV_COPY.viewTitle(turnLabel(turn))}</h2>
        <span className={s.spacer} />
        <span className={s.muted}>{CONV_COPY.known(filled, fields.length)}</span>
        {newNow.size > 0 && <span className={s.newPill}>{CONV_COPY.newThisTurn(newNow.size)}</span>}
      </div>
      <div className={s.progress}><div className={s.progressFill} style={{ width: `${fields.length ? (filled / fields.length) * 100 : 0}%` }} /></div>
      <div className={s.scroll}>
        {groups.map(g => (
          <ViewGroup key={g.key || '_'} title={g.key ? humanize(g.key) : CONV_COPY.general} count={`${g.knownCount}/${g.list.length}`} startOpen={g.knownCount > 0}>
            {g.list.map(f => {
              const has = known.has(f.name);
              return (
                <div key={f.name} className={`${s.vRow} ${has ? '' : s.vRowEmpty}`}>
                  <span className={s.vKey} title={f.name} dir="auto">{humanize(f.name)}</span>
                  <span className={s.vVal} dir="auto">{has ? <KnownValue value={known.get(f.name)} /> : CONV_COPY.notYet}</span>
                  <span className={s.vMark}>{newNow.has(f.name) ? <span className={s.newPill}>{CONV_COPY.newTag}</span> : <span className={has ? s.dotKnown : s.dotEmpty} />}</span>
                </div>
              );
            })}
          </ViewGroup>
        ))}
        {thinking.size > 0 && (
          <ViewGroup title={CONV_COPY.thinking} count={CONV_COPY.areas(thinking.size)} startOpen tone="amber">
            {[...thinking.entries()].map(([dom, m]) => (
              <div key={dom} className={s.thinkArea}>
                <div className={s.thinkAreaTitle} dir="auto">{humanize(dom)}</div>
                {[...m.entries()].map(([k, v]) => (
                  <div key={k} className={s.vRow}>
                    <span className={s.vKey} dir="auto">{humanize(k)}</span>
                    <span className={s.vVal} dir="auto"><LongText text={short(v)} /></span>
                    <span className={s.vMark} />
                  </div>
                ))}
              </div>
            ))}
          </ViewGroup>
        )}
        {isLast && panels.map((p, i) => (
          <ViewGroup key={p.id || i} title={p.title} count={CONV_COPY.profiler} startOpen>
            {p.text !== undefined ? <div className={s.textBlock} dir="auto">{String(p.text)}</div> : <ValueView value={p.values} />}
          </ViewGroup>
        ))}
      </div>
    </section>
  );
}

function KnownValue({ value }: { value: unknown }) {
  if (value === true || value === 'true') return <span className={s.yes}>✓ {CONV_COPY.yes}</span>;
  if (value === false || value === 'false') return <span className={s.no}>✗ {CONV_COPY.no}</span>;
  const text = short(value);
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(text)) return <>{humanize(text)}</>;
  return <>{clipText(text, 160)}</>;
}

function ViewGroup({ title, count, startOpen, tone, children }: {
  title: string; count: string; startOpen: boolean; tone?: 'amber'; children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={`${s.vGroup} ${tone === 'amber' ? s.vGroupAmber : ''}`}>
      <button type="button" className={s.vGroupHead} onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className={s.vGroupTitle} dir="auto">{title}</span>
        <span className={s.muted}>{count}</span>
        <span className={s.spacer} />
        <IconChevronDown size={13} className={`${s.caret} ${open ? s.caretOpen : ''}`} />
      </button>
      {open && <div className={s.vGroupBody}>{children}</div>}
    </div>
  );
}
