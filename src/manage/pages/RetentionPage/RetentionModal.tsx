/** Editing one kind's period (data retention) — the management center's own window frame. */

import { useEffect, useState } from 'react';
import type { RetentionKind, RetentionPeriod } from '../../../types/manage';
import { IconClose } from '../../icons';
import m from '../../components/ConversationModal/ConversationModal.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import f from '../FieldsPage/FieldsPage.module.css';
import { KIND, R, periodLabel } from './retentionCopy';
import s from './RetentionPage.module.css';

export function RetentionModal({ kind, current, choices, onSave, onClose }: {
  kind: RetentionKind;
  current: RetentionPeriod;
  choices: number[];
  /** An error to show, or null when the window is done. */
  onSave: (period: RetentionPeriod) => Promise<string | null>;
  onClose: () => void;
}) {
  const [value, setValue] = useState<RetentionPeriod>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const submit = async () => {
    setBusy(true);
    const problem = await onSave(value);
    if (problem) { setError(problem); setBusy(false); }
  };

  const options: RetentionPeriod[] = [null, ...choices];

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={`${m.dialog} ${s.dialog}`} role="dialog" aria-modal="true" aria-label={KIND[kind].label}>
        <header className={m.head}>
          <div className={m.headText}>
            <h2 className={m.title}>{KIND[kind].label}</h2>
            <div className={m.headMeta}><span>{KIND[kind].sub}</span></div>
          </div>
          <button type="button" className={m.close} onClick={onClose} disabled={busy} aria-label={R.close}><IconClose size={16} /></button>
        </header>
        <div className={m.body}>
          <fieldset className={f.group}>
            <legend>{R.colPeriod}</legend>
            {options.map(o => (
              <label key={String(o)} className={`${f.option} ${s.option}`}>
                <input type="radio" name="period" checked={value === o} disabled={busy} onChange={() => { setValue(o); setError(null); }} />
                <span className={f.optionLabel}>{periodLabel(o)}</span>
                <span className={f.optionMeaning}>{o ? R.meaningDays(o) : R.meaningKeep}</span>
              </label>
            ))}
          </fieldset>
          {/* Reserved line: a failure never resizes the window. */}
          <p className={c.error} role="status">{error || ' '}</p>
        </div>
        <footer className={m.foot}>
          <button type="button" className={m.closeBtn} onClick={onClose} disabled={busy}>{R.cancel}</button>
          <button type="button" className={c.confirm} onClick={submit} disabled={busy || value === current}>{busy ? R.working : R.save}</button>
        </footer>
      </div>
    </div>
  );
}
