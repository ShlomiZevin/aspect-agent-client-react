/**
 * The cases behind one row's count (#1065, Noa: a click on an error type
 * shows where it really happened; #1118: also an add-on, a trigger, "no
 * reply"). Every time it happened in the page's period, the whole
 * environment, newest first (the server gives 100):
 *   מתי · סוכן · איפה (a real / test customer conversation, the Builder's test
 *   chat, a simulation, or no conversation) · מה השתבש (the problems page's
 *   detail line) · סטטוס הטיפול (Admin → Errors' decision) · מה נעשה בפועל (its
 *   note, who and when) · open the conversation:
 *   a customer conversation in the "צפייה" window, any other in the Builder.
 * A fixed-height window: the list scrolls inside, loading never resizes it.
 * Data: GET /api/manage/error-center/{kinds/:kind/cases, addon-cases, trigger-cases} (errorCenterOverview).
 * Design: lybi-website/art-source/ui/error-details-1065 (B, sunburst — as a window).
 */

import { useEffect, useRef, useState } from 'react';
import type { ErrorCase, ErrorCasesResponse, ErrorCenterResponse, ErrorSeverity, ProblemPeriod } from '../../../types/manage';
import { manageService, type ErrorCasesOf } from '../../../services/manageService';
import { COPY } from '../../copy';
import { periodLabel } from '../../period';
import { IconClose, IconExternal } from '../../icons';
import { shortWhen } from '../../when';
import { builderConversationHref } from '../../links';
import { ConversationModal, type ConversationRef } from '../../components/ConversationModal/ConversationModal';
import { HandlingChip } from '../CustomerProblemsPage/ProblemParts';
import { SeverityChip } from './SeverityChip';
import { ERROR_CENTER_COPY as C } from './errorCenterCopy';
import m from '../../components/ConversationModal/ConversationModal.module.css';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import e from './ErrorCenterPage.module.css';

type Loaded = { data?: ErrorCasesResponse; error?: boolean };

/** Where it happened, as a small tag. */
function WhereTag({ c }: { c: ErrorCase }) {
  if (c.source === 'customer') {
    return c.audience === 'real'
      ? <span className={`${e.src} ${e.srcReal}`}>{C.srcReal}</span>
      : <span className={`${e.src} ${e.srcTest}`}>{C.srcTest}</span>;
  }
  if (c.source === 'builder') return <span className={`${e.src} ${e.srcBuilder}`}>{C.srcBuilder}</span>;
  if (c.source === 'simulation') return <span className={`${e.src} ${e.srcBuilder}`}>{C.srcSimulation}</span>;
  return <span className={`${e.src} ${e.srcNone}`}>{C.srcNone}</span>;
}

/** The note kept with the decision, who and when — or "—" when nothing was written down. */
function WhatWasDone({ c, now }: { c: ErrorCase; now: Date }) {
  const h = c.handling;
  if (!h || !h.note) return <span className={e.muted}>—</span>;
  const who = h.by ? `${COPY.handlingBy(h.by)}${h.at ? ` · ${shortWhen(h.at, now)}` : ''}` : '';
  return <span className={e.done} dir="auto" title={[h.note, who].filter(Boolean).join('\n')}>{h.note}</span>;
}

/** The row the window opens for. */
export interface CasesRow {
  of: ErrorCasesOf;
  name: string;
  about: string;
  total: number | null;
  severity?: ErrorSeverity;
}

export function KindCasesModal({ row, period, data: overview, now, onClose }: {
  row: CasesRow;
  period: ProblemPeriod;
  data: ErrorCenterResponse;
  now: Date;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [conv, setConv] = useState<ConversationRef | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    manageService.getErrorCases(row.of, period)
      .then(data => { if (alive) setLoaded({ data }); })
      .catch(() => { if (alive) setLoaded({ error: true }); });
    return () => { alive = false; };
    // The window lives on one row and one period (the page behind it is covered).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!conv) closeBtn.current?.focus();
    // While the conversation window is open on top, Escape is its own.
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !conv) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, conv]);

  const d = loaded?.data;
  const total = d ? d.total : row.total ?? 0;

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={ev => { if (ev.target === ev.currentTarget && !conv) onClose(); }}>
      <div className={`${m.dialog} ${m.dialogTall} ${e.casesDialog}`} role="dialog" aria-modal="true" aria-labelledby="manage-cases-title">
        <header className={m.head}>
          <div className={m.headText}>
            <h2 id="manage-cases-title" className={m.title} dir="auto">{row.name}</h2>
            <div className={m.headMeta}>
              {row.severity && <SeverityChip id={row.severity} data={overview} />}
              <span>{C.casesCount(total, periodLabel(period, now))}</span>
              <span className={e.casesAbout} title={row.about}>{row.about}</span>
            </div>
          </div>
          <button ref={closeBtn} type="button" className={m.close} onClick={onClose} aria-label={C.close}>
            <IconClose size={16} />
          </button>
        </header>

        <div className={`${m.body} ${e.casesBody}`}>
          {!loaded ? (
            <p className={m.quiet}>{C.casesLoading}</p>
          ) : loaded.error || !d ? (
            <p className={m.quiet}>{C.casesFailed}</p>
          ) : !d.cases.length ? (
            <p className={m.quiet}>{C.casesEmpty}</p>
          ) : (
            <table className={`${p.table} ${e.casesTable}`}>
              <thead>
                <tr>
                  <th className={e.kcWhen}>{C.colWhen}</th>
                  <th className={e.kcAgent}>{C.colAgent}</th>
                  <th className={e.kcWhere}>{C.colCaseWhere}</th>
                  <th>{C.colWhy}</th>
                  <th className={e.kcHandling}>{C.colHandling}</th>
                  <th className={e.kcDone}>{C.colDone}</th>
                  <th className={e.kcGo}><span className={p.srOnly}>{C.view}</span></th>
                </tr>
              </thead>
              <tbody>
                {d.cases.map(c => (
                  <tr key={c.id}>
                    <td className={e.kcWhen}>{shortWhen(c.at, now)}</td>
                    <td className={e.kcAgent}><span className={p.clip} dir="auto" title={c.agentName || C.noAgent}>{c.agentName || C.noAgent}</span></td>
                    <td className={e.kcWhere}><WhereTag c={c} /></td>
                    <td className={e.kcWhy}><span className={p.clip} title={c.detail}>{c.detail}</span></td>
                    <td className={e.kcHandling}><HandlingChip h={c.handling} now={now} /></td>
                    <td className={e.kcDone}><WhatWasDone c={c} now={now} /></td>
                    <td className={e.kcGo}>
                      {c.conversationId && c.agentSlug && c.source === 'customer' ? (
                        <button type="button" className={p.view}
                          onClick={() => setConv({ agentSlug: c.agentSlug as string, agentName: c.agentName || '', conversationId: c.conversationId, customerName: null, audience: c.audience })}>
                          {C.view}
                        </button>
                      ) : c.conversationId && c.agentSlug ? (
                        <a className={`${p.view} ${e.casesLink}`} href={builderConversationHref(c.agentSlug, c.conversationId)}
                          target="_blank" rel="noopener noreferrer" title={C.investigateTitle}>
                          <IconExternal size={12} />{C.investigate}
                        </a>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <footer className={m.foot}>
          {/* Reserved line: the note never resizes the window. */}
          <span className={e.casesNote}>{d && d.total > d.cases.length ? C.casesShown(d.cases.length, d.total) : ' '}</span>
          <button type="button" className={m.closeBtn} onClick={onClose}>{C.close}</button>
        </footer>
      </div>

      {conv && <ConversationModal conversation={conv} canInvestigate now={now} onClose={() => setConv(null)} />}
    </div>
  );
}
