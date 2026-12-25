/**
 * What sits next to every problem (#1065, Noa: "איפה הפירוט על התקלה עצמה?"),
 * on the problems page, the conversations page and the error center's cases:
 *   ExplainCell   "מה זה אומר" — the problem's type chip, the kind's name when
 *                 it says more than the chip, and one line on what it means
 *                 (the server's words: the error registry for errors)
 *   HandlingChip  "סטטוס טיפול" — as decided in Admin → Errors: לא טופל ·
 *                 בטיפול · טופל · חזר אחרי טיפול; the note, who and when in
 *                 its tooltip; "—" where nobody tracks it (no / slow reply)
 * Design: lybi-website/art-source/ui/error-details-1065 (A, sunburst).
 */

import type { CustomerProblem, HandlingStatus, ProblemHandling } from '../../../types/manage';
import { IconAlert, IconCheckCircle, IconClock, IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { shortWhen } from '../../when';
import s from './CustomerProblemsPage.module.css';

export const KIND_CLASS: Record<string, string> = { error: s.kindError, no_reply: s.kindNoReply, slow_reply: s.kindSlow };

/** "מה זה אומר" — the type chip (+ the kind's name) and what it means. */
export function ExplainCell({ p }: { p: Pick<CustomerProblem, 'type' | 'explanation'> }) {
  const chip = COPY.kind[p.type] || p.type;
  const x = p.explanation;
  return (
    <>
      <span className={s.explainHead}>
        <span className={`${s.kind} ${KIND_CLASS[p.type] || ''}`}>{chip}</span>
        {x && x.name !== chip && <span className={s.explainName} title={x.name}>{x.name}</span>}
      </span>
      {x && <span className={s.explainAbout} title={x.about}>{x.about}</span>}
    </>
  );
}

const HANDLING_CLASS: Record<HandlingStatus, string> = {
  new: s.handNew, back: s.handBack, looking: s.handLooking, handled: s.handDone, ignored: s.handIgnored,
};

function HandlingIcon({ status }: { status: HandlingStatus }) {
  if (status === 'handled') return <IconCheckCircle size={12} />;
  if (status === 'looking') return <IconRefresh size={12} />;
  if (status === 'back') return <IconAlert size={12} />;
  return <IconClock size={12} />;
}

/** The tooltip: the decision's note, who and when. */
function handlingTitle(h: ProblemHandling, now: Date): string | undefined {
  const lines = [h.note, h.by ? `${COPY.handlingBy(h.by)}${h.at ? ` · ${shortWhen(h.at, now)}` : ''}` : null].filter(Boolean);
  return lines.length ? lines.join('\n') : undefined;
}

/** "סטטוס טיפול" — a chip, or "—" where nobody tracks it. */
export function HandlingChip({ h, now }: { h: ProblemHandling | null; now: Date }) {
  if (!h) return <span className={s.handNone} title={COPY.handlingNoneTitle}>{COPY.handlingNone}</span>;
  return (
    <span className={`${s.hand} ${HANDLING_CLASS[h.status] || ''}`} title={handlingTitle(h, now)}>
      <HandlingIcon status={h.status} />
      {h.name}
    </span>
  );
}
