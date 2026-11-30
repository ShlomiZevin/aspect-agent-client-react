/**
 * Field setup (#1022) — what happens to a field after it was collected.
 *
 *   FieldSetupRow     one line in the field editor: what is set, and Edit
 *   FieldSetupModal   the window: three choices, one honest line, one example.
 *                     With several fields it moves between them; nothing is
 *                     written before Apply.
 *
 * The rules are state/fieldHandling.ts (the server's fieldHandling.js).
 */

import { useState } from 'react';
import { Modal } from '../Modal/Modal';
import {
  canHandle, canHide, choicesOf, handlingSummary, partOf, tidyHandling,
} from '../../state/fieldHandling';
import type { FieldDef, FieldHandling, ID } from '../../types';
import ws from '../WebSearch/WebSearchSetting.module.css';
import styles from './FieldSetup.module.css';

type Choices = Required<FieldHandling>;
export type SetupField = Pick<FieldDef, 'id' | 'name' | 'type' | 'source' | 'handling'>;

const STEPS: { value: Choices['steps']; label: string; meaning: string }[] = [
  { value: 'value',   label: 'The value',      meaning: 'As always.' },
  { value: 'part',    label: 'Part of it',     meaning: 'The first word, or the last 4 digits.' },
  { value: 'code',    label: 'A code instead', meaning: 'A code that stands for the value.' },
  { value: 'nothing', label: 'Nothing',        meaning: 'Only that it was collected.' },
];
const SAVE: { value: Choices['save']; label: string; meaning: string }[] = [
  { value: 'value', label: 'The value',               meaning: "As always: in the field's memory, in our database." },
  { value: 'steps', label: 'Only what the steps got', meaning: 'In the same place.' },
  { value: 'none',  label: 'Not saved',               meaning: 'Only that it was collected.' },
];
const MESSAGE: { value: Choices['message']; label: string; meaning: string }[] = [
  { value: 'keep',   label: 'Keep it',            meaning: 'As the customer wrote it.' },
  { value: 'hide',   label: 'Hide the value',     meaning: 'Where it is written exactly as collected. The rest stays.' },
  { value: 'remove', label: 'Remove the message', meaning: "Its whole text. If the value isn't found, this turn's message." },
];

const HIDE_WHY = 'Only an Explicit String or Integer: other values are not written in the message as they are saved.';

export function FieldSetupRow({ field, onEdit }: { field: SetupField; onEdit: () => void }) {
  const set = !!tidyHandling(choicesOf(field, field.handling));
  const able = canHandle(field);
  return (
    <div className={styles.row}>
      <span className={`${styles.summary} ${set ? '' : styles.summaryOff}`}>{handlingSummary(field, field.handling)}</span>
      <button type="button" className={ws.cancelBtn} onClick={onEdit} disabled={!able}>Edit</button>
    </div>
  );
}

export function FieldSetupModal({ fields, startId, onApply, onClose }: {
  /** The field, or every field the window may move between. */
  fields: SetupField[];
  startId: ID;
  /** Only the fields that changed; undefined = as always. */
  onApply: (changed: { id: ID; handling: FieldHandling | undefined }[]) => void;
  onClose: () => void;
}) {
  const able = fields.filter(canHandle);
  const [currentId, setCurrentId] = useState<ID>(startId);
  const [drafts, setDrafts] = useState<Record<ID, Choices>>({});
  const field = able.find(f => f.id === currentId) ?? able[0];
  if (!field) return null;
  const choices = drafts[field.id] ?? choicesOf(field, field.handling);
  const set = (patch: Partial<Choices>) => setDrafts(d => ({ ...d, [field.id]: { ...choices, ...patch } }));
  const hideable = canHide(field);

  const apply = () => {
    const changed = able
      .filter(f => drafts[f.id])
      .map(f => ({ id: f.id, handling: tidyHandling(drafts[f.id]) }))
      .filter(c => JSON.stringify(c.handling ?? null)
        !== JSON.stringify(tidyHandling(choicesOf(able.find(f => f.id === c.id)!, able.find(f => f.id === c.id)!.handling)) ?? null));
    if (changed.length) onApply(changed);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Field setup"
      badge={field.name}
      width={860}
      footer={
        <div className={ws.footer}>
          <button type="button" className={ws.cancelBtn} onClick={onClose}>Cancel</button>
          <span className={ws.footerSpacer} />
          <button type="button" className={ws.saveBtn} onClick={apply}>Apply</button>
        </div>
      }
    >
      <p className={styles.line}>
        The model reads the message when it arrives, to collect the field. These choices are for what happens after.
      </p>
      <div className={styles.fieldRow}>
        <strong>Field</strong>
        {able.map(f => (
          <button
            key={f.id}
            type="button"
            className={`${styles.fieldTab} ${f.id === field.id ? styles.fieldTabOn : ''}`}
            aria-pressed={f.id === field.id}
            onClick={() => setCurrentId(f.id)}
          >
            {f.name}
            {/* Always there: a change never moves the row. */}
            <span className={`${styles.dot} ${drafts[f.id] ? styles.dotOn : ''}`} aria-hidden />
          </button>
        ))}
      </div>

      <div className={styles.two}>
        <Group title="What the next steps get" name={`steps-${field.id}`} options={STEPS} value={choices.steps} onPick={steps => set({ steps })}
          tip="In prompts: {{field:…}}, {{memory}}, {{tag:…:values}}. Unless it is the value, {{dc:…}} of this field injects nothing. Rules, transitions and filters read what is saved." />
        <Group title="What we save" name={`save-${field.id}`} options={SAVE} value={choices.save} onPick={save => set({ save })}
          tip="The turn that collects the field has the value until it ends. After it, rules and transitions work only on what is saved; 'fields collected' holds either way." />
      </div>
      <Group wide title="The message that contained it" name={`message-${field.id}`} options={MESSAGE} value={choices.message} onPick={message => set({ message })}
        disabled={hideable ? undefined : { value: 'hide', why: HIDE_WHY }}
        tip="When the turn is over. The same words in the reply of that turn are hidden too, and that turn's run records are emptied. Replies of other turns, summaries and panels stay." />

      <Example field={field} choices={choices} />
    </Modal>
  );
}

function Group<T extends string>({ title, name, options, value, onPick, disabled, wide, tip }: {
  title: string;
  name: string;
  options: { value: T; label: string; meaning: string }[];
  value: T;
  onPick: (v: T) => void;
  disabled?: { value: T; why: string };
  wide?: boolean;
  tip: string;
}) {
  return (
    <fieldset className={`${styles.group} ${wide ? styles.wide : ''}`}>
      <legend title={tip}>{title}</legend>
      {options.map(o => {
        const off = disabled?.value === o.value;
        return (
          <label key={o.value} className={`${styles.option} ${off ? styles.disabled : ''}`} title={off ? disabled!.why : undefined}>
            <input type="radio" name={name} checked={value === o.value} disabled={off} onChange={() => onPick(o.value)} />
            <span>{o.label}</span>
            <span className={styles.meaning}>{off ? disabled!.why : o.meaning}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

const MARK = '[collected]';

/** What will really happen, on one made-up message. */
function Example({ field, choices }: { field: SetupField; choices: Choices }) {
  const number = field.type === 'int';
  const written = canHide(field);
  const value = number ? '12000' : field.type === 'boolean' ? 'true' : written ? 'Dana Levi' : 'family';
  const message = number ? 'About 12000 a month' : written ? 'Hi, it is Dana Levi' : 'We are five at home, what suits us?';
  const code = `${field.name.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase().slice(0, 16) || 'FIELD'}-4F2A9C`;
  const steps = choices.steps === 'value' ? value
    : choices.steps === 'part' ? (partOf(value) ?? MARK)
      : choices.steps === 'code' ? code : MARK;
  const saved = choices.save === 'value' ? value
    : choices.save === 'none' || steps === MARK ? 'only that it was collected' : steps;
  const after = choices.message === 'remove' ? '[message removed]'
    : choices.message === 'hide' && written ? message.replace(value, `[${field.name} hidden]`) : message;
  return (
    <dl className={styles.example} aria-label="Example">
      <dt>Customer wrote</dt><dd>{message}</dd>
      <dt>Next steps get</dt><dd>{steps}</dd>
      <dt>We save</dt><dd>{saved}</dd>
      <dt>Message</dt><dd>{after}</dd>
    </dl>
  );
}
