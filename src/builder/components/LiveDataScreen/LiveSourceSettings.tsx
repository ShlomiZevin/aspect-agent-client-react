/**
 * LiveSourceSettings — create / edit one live source, in the Builder's
 * config-modal shape (TriggerEditor's groups, rows and footer).
 *
 * The type's settings form is GENERIC: it is drawn from `type.settings`
 * (the server's descriptor, liveData/types/<typeId>/type.json) by field
 * kind — inputs | number | model | prompt | text — so a new source type
 * needs no client code. Help text lives in the row label's tooltip.
 *
 * Unlike the agent document, a source is saved explicitly (Save → POST or
 * PATCH): it lives in its own table, outside versions.
 */

import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Modal } from '../Modal/Modal';
import { useConfirm } from '../Confirm/Confirm';
import { ModelPicker } from '../ModelPicker/ModelPicker';
import { useModels } from '../../registry/useModels';
import { TriggerRow } from '../../triggers/TriggerRow';
import { rowStyles as s } from '../../triggers/triggerRowStyles';
import { groupedTimezones, shortZoneLabel } from '../../triggers/timezones';
import {
  LIVE_EVERY_MINUTES, LIVE_MAX_CHARS, createLiveSource, deleteLiveSource, updateLiveSource,
} from '../../state/liveDataApi';
import type {
  LiveReaderKind, LiveSettingField, LiveSource, LiveSourceInput, LiveSourceSchedule, LiveSourceType, ModelRef,
} from '../../types';
import { everyLabel } from './liveFormat';
import { autoDir } from '../../../utils/textDirection';
import trg from '../TriggersScreen/TriggersScreen.module.css';
import styles from './LiveDataScreen.module.css';

interface Props {
  agentSlug: string;
  type: LiveSourceType;
  readers: LiveReaderKind[];
  /** null = creating. */
  source: LiveSource | null;
  /** Keys already used on this agent — the auto key avoids them. */
  takenKeys: string[];
  onSaved: (source: LiveSource) => void;
  onDeleted: (key: string) => void;
  onClose: () => void;
}

type InputDraft = LiveSourceInput & { _k: string };

let rowSeq = 0;
const rowKey = () => `in${++rowSeq}`;

/** Same rule as the server's auto key (service.createSource), kept unique. */
function autoKey(name: string, fallback: string, taken: string[]): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || fallback;
  let k = base;
  for (let i = 2; taken.includes(k); i++) k = `${base}-${i}`;
  return k;
}

export function LiveSourceSettings({ agentSlug, type, readers, source, takenKeys, onSaved, onDeleted, onClose }: Props) {
  const confirm = useConfirm();
  const creating = !source;

  const [name, setName] = useState(source?.name ?? type.displayName);
  const [keyTouched, setKeyTouched] = useState(false);
  const [keyText, setKeyText] = useState(source?.key ?? autoKey(type.displayName, type.typeId, takenKeys));
  const key = creating && !keyTouched ? autoKey(name, type.typeId, takenKeys) : keyText;

  // Only the type's own fields — the server refuses unknown keys.
  const [settings, setSettings] = useState<Record<string, unknown>>(() => {
    const from = (source?.settings ?? type.defaults) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const f of type.settings) {
      const v = from[f.key] ?? type.defaults[f.key];
      if (v !== undefined) out[f.key] = structuredClone(v);
    }
    return out;
  });
  const [inputs, setInputs] = useState<InputDraft[]>(() => {
    const list = ((source?.settings ?? type.defaults) as { inputs?: LiveSourceInput[] }).inputs ?? [];
    return list.map(i => ({ ...i, _k: rowKey() }));
  });
  const [schedule, setSchedule] = useState<LiveSourceSchedule>(() => ({ ...(source?.schedule ?? type.defaultSchedule) }));
  const [maxChars, setMaxChars] = useState<number>(source?.maxChars ?? type.defaultMaxChars ?? 6000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const tzGroups = useMemo(() => groupedTimezones(schedule.timezone), [schedule.timezone]);
  const setSetting = (k: string, v: unknown) => setSettings(prev => ({ ...prev, [k]: v }));

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    const hasInputs = type.settings.some(f => f.kind === 'inputs');
    const outSettings: Record<string, unknown> = { ...settings };
    if (hasInputs) {
      const inputsKey = type.settings.find(f => f.kind === 'inputs')!.key;
      outSettings[inputsKey] = inputs.map(({ _k, ...i }) => {
        void _k;
        const needsUrl = readers.find(r => r.id === i.kind)?.needsUrl ?? true;
        return {
          ...(i.id ? { id: i.id } : {}),
          kind: i.kind,
          name: i.name.trim(),
          ...(needsUrl ? { url: (i.url ?? '').trim() } : {}),
        };
      });
    }
    try {
      const saved = creating
        ? await createLiveSource(agentSlug, {
            typeId: type.typeId, name: name.trim(), key, settings: outSettings, schedule, maxChars,
          })
        : await updateLiveSource(agentSlug, source.key, {
            name: name.trim(), settings: outSettings, schedule, maxChars,
          });
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!source) return;
    const ok = await confirm({
      title: 'Delete this live source?',
      message: `"${source.name}" and its runs are deleted. Prompts that use ${source.token} will show the token as written.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteLiveSource(agentSlug, source.key);
      onDeleted(source.key);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const active = !!schedule.activeFrom;

  return (
    <Modal
      open
      onClose={onClose}
      width={760}
      title={creating ? 'New live source' : source.name}
      badge={type.displayName}
      footer={
        <div className={trg.footer}>
          {!creating && <button type="button" className={trg.dangerBtn} onClick={() => void remove()}>Delete</button>}
          <span className={styles.formError} title={error}>{error}</span>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>Cancel</button>
          <button type="button" className={trg.primaryBtn} disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : creating ? 'Add' : 'Save'}
          </button>
        </div>
      }
    >
      <div className={trg.editor}>
        <div className={trg.group}>
          <TriggerRow label="Name" htmlFor="ls-name">
            <input id="ls-name" className={s.input} dir="auto" value={name}
              placeholder="Name this source" onChange={e => setName(e.target.value)} />
          </TriggerRow>
          <TriggerRow label="Key" htmlFor="ls-key"
            hint={creating ? 'Lowercase letters, digits and dashes. It can never change later — prompts name it.' : 'The key never changes — prompts name it.'}>
            <div className={s.inline}>
              <input id="ls-key" className={`${s.input} ${styles.keyInput}`} value={key} disabled={!creating}
                onChange={e => { setKeyTouched(true); setKeyText(e.target.value.toLowerCase()); }} />
              <span className={`${s.trail} ${styles.tokenTrail}`}>{`{{live:${key || 'KEY'}}}`}</span>
            </div>
          </TriggerRow>
          <TriggerRow label="Max length" htmlFor="ls-max"
            hint="The most text the agent gets, in characters. A longer text is cut and marked.">
            <div className={s.inline}>
              <input id="ls-max" className={`${s.number} ${styles.wideNumber}`} type="number"
                min={LIVE_MAX_CHARS.min} max={LIVE_MAX_CHARS.max} step={500} value={maxChars}
                onChange={e => setMaxChars(Number(e.target.value) || 0)} />
              <span className={s.trail}>characters</span>
            </div>
          </TriggerRow>
        </div>

        <div className={trg.groupTitle}>{type.displayName}</div>
        <div className={trg.group}>
          {type.settings.map(f => (
            <SettingField
              key={f.key}
              field={f}
              type={type}
              value={settings[f.key]}
              onChange={v => setSetting(f.key, v)}
              inputs={inputs}
              setInputs={setInputs}
              readers={readers}
              source={source}
            />
          ))}
        </div>

        <div className={trg.groupTitle}>Schedule</div>
        <div className={trg.group}>
          <TriggerRow label="Runs" htmlFor="ls-every">
            <select id="ls-every" className={s.selectAuto} value={schedule.everyMinutes}
              onChange={e => setSchedule(p => ({ ...p, everyMinutes: Number(e.target.value) }))}>
              {LIVE_EVERY_MINUTES.map(m => <option key={m} value={m}>{everyLabel(m)}</option>)}
            </select>
          </TriggerRow>
          <TriggerRow label="Active hours">
            <div className={`${s.inline} ${styles.timeRow}`}>
              <label className={s.switchWrap} title={active ? 'Run around the clock instead' : 'Run only between set hours'}>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={e => setSchedule(p => e.target.checked
                    ? { ...p, activeFrom: '07:00', activeTo: '23:00' }
                    : { ...p, activeFrom: null, activeTo: null })}
                />
                <span className={s.switchTrack} />
              </label>
              {active ? (
                <>
                  <span className={s.trail}>Only between</span>
                  <input className={s.time} type="time" value={schedule.activeFrom ?? ''}
                    onChange={e => setSchedule(p => ({ ...p, activeFrom: e.target.value }))} />
                  <span className={s.trail}>and</span>
                  <input className={s.time} type="time" value={schedule.activeTo ?? ''}
                    onChange={e => setSchedule(p => ({ ...p, activeTo: e.target.value }))} />
                </>
              ) : (
                <span className={s.trail}>Off — around the clock</span>
              )}
            </div>
          </TriggerRow>
          <TriggerRow label="Timezone" htmlFor="ls-tz" hint="The zone the active hours are read in.">
            <select id="ls-tz" className={s.selectAuto} value={schedule.timezone} disabled={!active}
              onChange={e => setSchedule(p => ({ ...p, timezone: e.target.value }))}>
              {tzGroups.map(g => (
                <optgroup key={g.region} label={g.region}>
                  {g.zones.map(z => <option key={z} value={z}>{shortZoneLabel(z)}</option>)}
                </optgroup>
              ))}
            </select>
          </TriggerRow>
        </div>
      </div>
    </Modal>
  );
}

// ─── One generic field ─────────────────────────────────────────────

interface FieldProps {
  field: LiveSettingField;
  type: LiveSourceType;
  value: unknown;
  onChange: (v: unknown) => void;
  inputs: InputDraft[];
  setInputs: Dispatch<SetStateAction<InputDraft[]>>;
  readers: LiveReaderKind[];
  source: LiveSource | null;
}

function SettingField({ field, type, value, onChange, inputs, setInputs, readers, source }: FieldProps) {
  const id = `ls-f-${field.key}`;
  switch (field.kind) {
    case 'inputs':
      return (
        <div className={styles.block}>
          <span className={s.label} title={field.help}>{field.label}</span>
          <InputsEditor inputs={inputs} setInputs={setInputs} readers={readers} source={source} />
        </div>
      );
    case 'number':
      return (
        <TriggerRow label={field.label} htmlFor={id} hint={field.help}>
          <div className={s.inline}>
            <input id={id} className={s.number} type="number" min={field.min} max={field.max}
              value={typeof value === 'number' ? value : ''}
              onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
            {field.min != null && field.max != null && <span className={s.trail}>{field.min}–{field.max}</span>}
          </div>
        </TriggerRow>
      );
    case 'model':
      return (
        <TriggerRow label={field.label} hint={field.help}>
          <ModelField value={typeof value === 'string' ? value : ''} onChange={onChange} />
        </TriggerRow>
      );
    case 'prompt':
      return <PromptField field={field} type={type} value={typeof value === 'string' ? value : ''} onChange={onChange} />;
    case 'text':
    default:
      return (
        <TriggerRow label={field.label} htmlFor={id} hint={field.help}>
          <input id={id} className={s.input} dir="auto" value={typeof value === 'string' ? value : ''}
            onChange={e => onChange(e.target.value)} />
        </TriggerRow>
      );
  }
}

/** The settings store a bare model id; the picker speaks ModelRef. */
function ModelField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { providers } = useModels();
  const providerId = providers.find(p => p.models.some(m => m.id === value))?.id ?? providers[0]?.id ?? '';
  const ref: ModelRef = { providerId, modelId: value };
  return <ModelPicker value={ref} onChange={next => onChange(next.modelId)} />;
}

function PromptField({ field, type, value, onChange }: {
  field: LiveSettingField; type: LiveSourceType; value: string; onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (token: string) => {
    const el = ref.current;
    if (!el) { onChange(value + token); return; }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };
  return (
    <div className={styles.block}>
      <div className={styles.blockHead}>
        <span className={s.label} title={field.help}>{field.label}</span>
        <span className={styles.promptTokens}>
          {(type.promptTokens ?? []).map(t => (
            <button key={t.token} type="button" className={styles.promptToken} title={`${t.what}\nClick to insert.`}
              onClick={() => insert(t.token)}>
              {t.token}
            </button>
          ))}
        </span>
      </div>
      {/* One direction for the whole prompt, from its text — like the
          Builder's prompt boxes (dir="auto" would flip single lines). */}
      <textarea ref={ref} className={`${s.textarea} ${styles.promptArea}`} rows={14} dir={autoDir(value)}
        value={value} onChange={e => onChange(e.target.value)} spellCheck={false} />
    </div>
  );
}

function InputsEditor({ inputs, setInputs, readers, source }: {
  inputs: InputDraft[];
  setInputs: Dispatch<SetStateAction<InputDraft[]>>;
  readers: LiveReaderKind[];
  source: LiveSource | null;
}) {
  const patch = (k: string, p: Partial<InputDraft>) =>
    setInputs(prev => prev.map(i => (i._k === k ? { ...i, ...p } : i)));
  const add = () => setInputs(prev => [...prev, { _k: rowKey(), id: '', kind: readers[0]?.id ?? 'rss', name: '', url: '' }]);

  return (
    <div className={styles.inputs}>
      {inputs.length === 0 && <div className={styles.inputsEmpty}>No inputs — add one.</div>}
      {inputs.map(i => {
        const reader = readers.find(r => r.id === i.kind);
        const needsUrl = reader?.needsUrl ?? true;
        const st = i.id ? source?.inputs?.[i.id] : undefined;
        return (
          <div key={i._k} className={styles.inputRow}>
            {st ? (
              st.status === 'ok'
                ? <span className={`${styles.inStatus} ${styles.inOk}`}
                    title={`Read ${new Date(st.at).toLocaleString()} · ${st.items} item${st.items === 1 ? '' : 's'}`}>✓ {st.items}</span>
                : <span className={`${styles.inStatus} ${styles.inBad}`}
                    title={`Failed ${new Date(st.at).toLocaleString()}\n${st.error || ''}`}>✕</span>
            ) : (
              <span className={`${styles.inStatus} ${styles.inNone}`} title="Not read yet">—</span>
            )}
            <input className={s.input} dir="auto" value={i.name} placeholder="Name"
              onChange={e => patch(i._k, { name: e.target.value })} />
            <select className={s.selectFull} value={i.kind} onChange={e => patch(i._k, { kind: e.target.value })}>
              {readers.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              {!reader && <option value={i.kind}>{i.kind}</option>}
            </select>
            <input className={s.input} dir="ltr" value={needsUrl ? (i.url ?? '') : ''} disabled={!needsUrl}
              placeholder={needsUrl ? 'https://…' : 'No address needed'}
              onChange={e => patch(i._k, { url: e.target.value })} />
            <button type="button" className={styles.inRemove} title="Remove this input"
              onClick={() => setInputs(prev => prev.filter(x => x._k !== i._k))}>×</button>
          </div>
        );
      })}
      <button type="button" className={styles.inAdd} onClick={add}>+ Add input</button>
    </div>
  );
}
