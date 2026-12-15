/**
 * One live-data run in a management-center window: the Builder's own
 * LiveRunDetail (facts, log, the text it wrote) in the center's words and
 * through the manage API (GET /api/manage/live-data/runs/:id). A fixed-height
 * window: loading → the full run never resizes it; the body scrolls.
 */

import { useEffect, useRef } from 'react';
import type { LiveRun } from '../../../builder/types';
import { LiveRunDetail } from '../../../builder/components/LiveDataScreen/LiveRunDetail';
import { manageService } from '../../../services/manageService';
import { IconClose } from '../../icons';
import { COPY } from '../../copy';
import { shortWhen } from '../../when';
import { RUN_TEXT_HE } from './liveDataCopy';
import s from '../../components/ConversationModal/ConversationModal.module.css';
import l from './LiveDataPage.module.css';

/** Which run, and what is known before it loads. */
export interface RunRef {
  runId: string;
  sourceName: string;
  agentName: string | null;
  startedAt: string | null;
  /** A list row — shows its facts at once. */
  seed?: LiveRun | null;
}

export function LiveRunWindow({ run, now, onClose }: { run: RunRef; now: Date; onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className={s.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`${s.dialog} ${s.dialogTall} ${l.runDialog}`} role="dialog" aria-modal="true" aria-labelledby="manage-live-run-title">
        <header className={s.head}>
          <div className={s.headText}>
            <h2 id="manage-live-run-title" className={s.title} dir="auto">{run.sourceName}</h2>
            <div className={s.headMeta}>
              {run.agentName && <span dir="auto">{run.agentName}</span>}
              {run.startedAt && <span>{shortWhen(run.startedAt, now)}</span>}
            </div>
          </div>
          <button ref={closeBtn} type="button" className={s.close} onClick={onClose} aria-label={COPY.close}>
            <IconClose size={16} />
          </button>
        </header>
        <div className={s.body}>
          <LiveRunDetail runId={run.runId} seed={run.seed} text={RUN_TEXT_HE} load={manageService.getLiveRun} />
        </div>
        <footer className={s.foot}>
          <button type="button" className={s.closeBtn} onClick={onClose}>{COPY.close}</button>
        </footer>
      </div>
    </div>
  );
}
