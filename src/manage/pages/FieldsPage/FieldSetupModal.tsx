/** Editing one field's setup (#1022) — the management center's own window frame. */

import { useEffect, useState } from 'react';
import type { FieldSetupChoices, FieldSetupField } from '../../../types/manage';
import { IconClose } from '../../icons';
import m from '../../components/ConversationModal/ConversationModal.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import { F, MESSAGE, SAVE, STEPS } from './fieldsCopy';
import s from './FieldsPage.module.css';

export function FieldSetupModal({ field, onSave, onClose }: {
  field: FieldSetupField;
  /** An error to show, or null when the window is done. */
  onSave: (handling: FieldSetupChoices) => Promise<string | null>;
  onClose: () => void;
}) {
  const [choices, setChoices] = useState<FieldSetupChoices>(field.handling);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const pick = (patch: Partial<FieldSetupChoices>) => { setChoices(x => ({ ...x, ...patch })); setError(null); };
  const changed = (['steps', 'save', 'message'] as const).some(k => choices[k] !== field.handling[k]);
  const submit = async () => {
    setBusy(true);
    const problem = await onSave(choices);
    if (problem) { setError(problem); setBusy(false); }
  };

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={m.dialog} role="dialog" aria-modal="true" aria-label={field.field}>
        <header className={m.head}>
          <div className={m.headText}>
            <h2 className={m.title}><bdi>{field.field}</bdi></h2>
            <div className={m.headMeta}>
              {field.crewName && <span>{F.crew(field.crewName)}</span>}
              <span>{field.live === 'at_once' ? F.atOnce : F.afterPublish}</span>
            </div>
          </div>
          <button type="button" className={m.close} onClick={onClose} disabled={busy} aria-label={F.close}><IconClose size={16} /></button>
        </header>
        <div className={m.body}>
          <Group title={F.colSteps} name="steps" options={STEPS} value={choices.steps} onPick={steps => pick({ steps })} busy={busy} />
          <Group title={F.colSave} name="save" options={SAVE} value={choices.save} onPick={save => pick({ save })} busy={busy} />
          <Group title={F.colMessage} name="message" options={MESSAGE} value={choices.message} onPick={message => pick({ message })} busy={busy}
            off={field.canHide ? null : 'hide'} />
          {/* Reserved line: a failure never resizes the window. */}
          <p className={c.error} role="status">{error || ' '}</p>
        </div>
        <footer className={m.foot}>
          <button type="button" className={m.closeBtn} onClick={onClose} disabled={busy}>{F.cancel}</button>
          <button type="button" className={c.confirm} onClick={submit} disabled={busy || !changed}>{busy ? F.working : F.save}</button>
        </footer>
      </div>
    </div>
  );
}

function Group<T extends string>({ title, name, options, value, onPick, busy, off = null }: {
  title: string; name: string; options: { value: T; label: string; meaning: string }[];
  value: T; onPick: (v: T) => void; busy: boolean; off?: T | null;
}) {
  return (
    <fieldset className={s.group}>
      <legend>{title}</legend>
      {options.map(o => (
        <label key={o.value} className={`${s.option} ${o.value === off ? s.optionOff : ''}`}>
          <input type="radio" name={name} checked={value === o.value} disabled={busy || o.value === off} onChange={() => onPick(o.value)} />
          <span className={s.optionLabel}>{o.label}</span>
          <span className={s.optionMeaning}>{o.value === off ? F.hideWhy : o.meaning}</span>
        </label>
      ))}
    </fieldset>
  );
}
