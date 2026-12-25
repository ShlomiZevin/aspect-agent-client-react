/**
 * The cases behind one kind's count (#1065, Noa: a click on an error type
 * shows where it really happened). Every time the kind happened in the kept
 * month, the whole environment, newest first (the server keeps 100):
 *   מתי · סוכן · איפה (a real / test customer conversation, the Builder's test
 *   chat, a simulation, or no conversation) · מה נכשל ולמה (the problems page's
 *   detail line) · סטטוס טיפול (Admin → Errors' decision) · open the conversation:
 *   a customer conversation in the "צפייה" window, any other in the Builder.
 * A fixed-height window: the list scrolls inside, loading never resizes it.
 * Data: GET /api/manage/error-center/kinds/:kind/cases (errorCenterOverview.kindCases).
 * Design: lybi-website/art-source/ui/error-details-1065 (B, sunburst — as a window).
 */

import { useEffect, useRef, useState } from 'react';
import type { ErrorCase, ErrorCasesResponse, ErrorCenterKind, ErrorCenterResponse } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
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

export function KindCasesModal({ kind, data: overview, now, onClose }: {
  kind: ErrorCenterKind;
  data: ErrorCenterResponse;
  now: Date;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [conv, setConv] = useState<ConversationRef | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    manageService.getErrorCases(kind.id)
      .then(data => { if (alive) setLoaded({ data }); })
      .catch(() => { if (alive) setLoaded({ error: true }); });
    return () => { alive = false; };
  }, [kind.id]);

  useEffect(() => {
    if (!conv) closeBtn.current?.focus();
    // While the conversation window is open on top, Escape is its own.
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !conv) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, conv]);

  const d = loaded?.data;
  const total = d ? d.total : kind.counts?.total ?? 0;
  const days = d ? d.days : overview.days;

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={ev => { if (ev.target === ev.currentTarget && !conv) onClose(); }}>
      <div className={`${m.dialog} ${m.dialogTall} ${e.casesDialog}`} role="dialog" aria-modal="true" aria-labelledby="manage-cases-title">
        <header className={m.head}>
          <div className={m.headText}>
            <h2 id="manage-cases-title" className={m.title}>{kind.name}</h2>
            <div className={m.headMeta}>
              <SeverityChip id={kind.severity} data={overview} />
              <span>{C.casesCount(total, days)}</span>
              <span className={e.casesAbout} title={kind.about}>{kind.about}</span>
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
            <p className={m.quiet}>{C.casesEmpty(d.days)}</p>
          ) : (
            <table className={`${p.table} ${e.casesTable}`}>
              <thead>
                <tr>
                  <th className={e.kcWhen}>{C.colWhen}</th>
                  <th className={e.kcAgent}>{C.colAgent}</th>
                  <th className={e.kcWhere}>{C.colCaseWhere}</th>
                  <th>{C.colWhy}</th>
                  <th className={e.kcHandling}>{C.colHandling}</th>
                  <th className={e.kcGo}><span className={p.srOnly}>{C.view}</span></th>
                </tr>
              </thead>
              <tbody>
                {d.cases.map(c => (
                  <tr key={c.id}>
                    <td className={e.kcWhen}>{shortWhen(c.at, now)}</td>
                    <td className={e.kcAgent}><span className={p.clip} dir="auto" title={c.agentName || C.noAgent}>{c.agentName || C.noAgent}</span></td>
                    <td className={e.kcWhere}><WhereTag c={c} /></td>
                    <td><span className={p.clip} title={c.detail}>{c.detail}</span></td>
                    <td className={e.kcHandling}><HandlingChip h={c.handling} now={now} /></td>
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
