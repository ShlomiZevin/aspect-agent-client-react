/**
 * Voice in the chats (board #1072) — the Builder's controls, built only from
 * existing Builder pieces (the Data protection row and modal):
 *
 *   VoiceRow    the agent setting in the agent page's Setup card, under Data
 *               protection — the same segmented Off/On, a summary, "Edit".
 *   VoiceModal  the settings: on/off, the microphone and Listen each on their
 *               own, the voice (ElevenLabs id) and language, the pronunciation
 *               table, and "Try the voice" — hear the unsaved settings.
 *
 * Edits go to the working copy (Save in the top bar makes the version), like
 * the rows around it. The Builder chat follows the working copy at once; the
 * customer chat follows the published version. Every rule (defaults, checks,
 * the stored form) is the shared builder/voice/voiceSettings.mjs (@voice).
 */
import { useMemo, useRef, useState } from 'react';
import {
  DEFAULT_VOICE_ID, DEFAULT_VOICE_NAME, MAX_SAY_ENTRIES, MAX_SAY_SPOKEN, MAX_SAY_WORD, VOICE_MODEL,
  resolveVoice, tidyVoice, voiceProblems,
} from '@voice/voiceSettings.mjs';
import { useBuilder } from '../../state/BuilderContext';
import { Modal } from '../Modal/Modal';
import { ListenButton } from '../../../voice/VoiceControls';
import { openVoiceTry } from '../../../voice/voiceApi';
import type { AgentDoc, VoiceSettings } from '../../types';
import rowStyles from '../Canvas/AgentSetupArea.module.css';
import ws from '../WebSearch/WebSearchSetting.module.css';
import vs from './VoiceSetting.module.css';

const ROW_TIP = 'A microphone in the chat (a recording is written out and sent as the message) and "Listen" on every answer (read aloud). Not live voice.';
const TRY_TEXT = 'שלום, אני ליבי. איך אפשר לעזור לך היום?';
const LISTEN_LABELS = { listen: 'Listen', stop: 'Stop', loading: 'Loading…', failed: 'Could not play' };

function summaryOf(v: VoiceSettings | undefined): string {
  const r = resolveVoice({ ...(v ?? { enabled: false }), enabled: true });
  const parts = [r.record ? 'microphone' : null, r.readAloud ? 'Listen' : null].filter(Boolean);
  const words = Object.keys(r.say).length;
  return `${parts.join(' · ') || 'nothing on'} · ${r.voiceId === DEFAULT_VOICE_ID ? DEFAULT_VOICE_NAME : 'own voice'}${words ? ` · ${words} word${words === 1 ? '' : 's'}` : ''}`;
}

export function VoiceRow({ agent }: { agent: AgentDoc }) {
  const { updateAgent } = useBuilder();
  const [open, setOpen] = useState(false);
  const on = resolveVoice(agent.voice).enabled;
  const setOn = (next: boolean) => {
    if (next === on) return;
    updateAgent(agent.id, { voice: tidyVoice({ ...(agent.voice ?? { enabled: false }), enabled: next }) as VoiceSettings | undefined });
  };
  return (
    <div className={rowStyles.route}>
      <span className={rowStyles.routeLabel} title={ROW_TIP}>Voice</span>
      <div className={rowStyles.routeSeg} role="radiogroup" aria-label="Voice">
        <button type="button" role="radio" aria-checked={!on}
          className={`${rowStyles.routeOpt} ${!on ? rowStyles.routeOptOn : ''}`}
          onClick={() => setOn(false)} title="No microphone, no Listen (default)">Off</button>
        <button type="button" role="radio" aria-checked={on}
          className={`${rowStyles.routeOpt} ${on ? rowStyles.routeOptOn : ''}`}
          onClick={() => setOn(true)} title={`Turn on: ${summaryOf(agent.voice)}`}>On</button>
      </div>
      <span className={`${ws.summary} ${on ? '' : ws.summaryOff}`}>{summaryOf(agent.voice)}</span>
      <button type="button" className={ws.editBtn} onClick={() => setOpen(true)} title="The voice, the pronunciation table, try it">Edit</button>
      {open && <VoiceModal agent={agent} onClose={() => setOpen(false)} />}
    </div>
  );
}

interface SayRow { id: number; word: string; spoken: string }

export function VoiceModal({ agent, onClose }: { agent: AgentDoc; onClose: () => void }) {
  const { updateAgent } = useBuilder();
  const start = agent.voice;
  const [enabled, setEnabled] = useState(start?.enabled === true);
  const [record, setRecord] = useState(start?.record !== false);
  const [readAloud, setReadAloud] = useState(start?.readAloud !== false);
  const [voiceId, setVoiceId] = useState(start?.voiceId ?? '');
  const [language, setLanguage] = useState<'he' | 'en'>(start?.language === 'en' ? 'en' : 'he');
  const [rows, setRows] = useState<SayRow[]>(() => Object.entries(start?.say ?? {}).map(([word, spoken], id) => ({ id, word, spoken })));
  const nextId = useRef(Object.keys(start?.say ?? {}).length);
  const [tryText, setTryText] = useState(TRY_TEXT);

  const draft: VoiceSettings = useMemo(() => {
    const say: Record<string, string> = {};
    for (const r of rows) if (r.word.trim() && r.spoken.trim()) say[r.word.trim()] = r.spoken.trim();
    return {
      enabled, record, readAloud, language,
      ...(voiceId.trim() ? { voiceId: voiceId.trim() } : {}),
      ...(Object.keys(say).length ? { say } : {}),
    };
  }, [enabled, record, readAloud, voiceId, language, rows]);
  const problems = voiceProblems(draft);
  const words = rows.map(r => r.word.trim()).filter(Boolean);
  const twice = words.find((w, i) => words.indexOf(w) !== i);
  const halfRow = rows.some(r => !!r.word.trim() !== !!r.spoken.trim());
  const blocked = problems.length > 0 || !!twice || halfRow;

  const save = () => {
    updateAgent(agent.id, { voice: tidyVoice(draft) as VoiceSettings | undefined });
    onClose();
  };
  const setRow = (id: number, patch: Partial<SayRow>) => setRows(rs => rs.map(r => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <Modal
      open
      onClose={onClose}
      title="🔊 Voice"
      badge="Agent"
      width={640}
      footer={
        <div className={ws.footer}>
          <button type="button" className={ws.cancelBtn} onClick={onClose}>Cancel</button>
          <span className={ws.footerSpacer} />
          <button type="button" className={ws.saveBtn} onClick={save} disabled={blocked}>Apply</button>
        </div>
      }
    >
      <div className={ws.body}>
        <p className={ws.permLine}>Turn by turn, not live. The Builder chat uses these settings at once; customers get them once the version is published.</p>
        <div className={ws.row}>
          <Toggle on={enabled} onChange={setEnabled} label="Voice on" />
          <span className={`${ws.summary} ${enabled ? '' : ws.summaryOff}`}>{enabled ? 'On' : 'Off — no microphone, no Listen'}</span>
        </div>
        <div className={`${vs.parts} ${enabled ? '' : vs.dim}`}>
          <div className={ws.row} title="The person records; the recording is written out and sent as their message.">
            <Toggle on={record} onChange={setRecord} label="Microphone" />
            <span className={ws.summary}>Microphone — record a message</span>
          </div>
          <div className={ws.row} title="A Listen button on every answer of the agent.">
            <Toggle on={readAloud} onChange={setReadAloud} label="Listen" />
            <span className={ws.summary}>Listen — read answers aloud</span>
          </div>
        </div>

        <div className={vs.voiceLine}>
          <label className={ws.field}>
            <span className={ws.label} title={`ElevenLabs voice id. Empty = ${DEFAULT_VOICE_NAME}, a native Hebrew voice. Model: ${VOICE_MODEL} (the fast model that speaks Hebrew).`}>Voice (ElevenLabs id)</span>
            <input className={ws.select} value={voiceId} placeholder={`${DEFAULT_VOICE_ID} — ${DEFAULT_VOICE_NAME}`} onChange={e => setVoiceId(e.target.value)} spellCheck={false} />
          </label>
          <label className={`${ws.field} ${vs.lang}`}>
            <span className={ws.label}>Language</span>
            <select className={ws.select} value={language} onChange={e => setLanguage(e.target.value === 'en' ? 'en' : 'he')}>
              <option value="he">Hebrew</option>
              <option value="en">English</option>
            </select>
          </label>
        </div>

        <div className={ws.field}>
          <div className={vs.sayHead}>
            <span className={ws.label} title="Words the voice says wrong: how they are written → how the voice should get them (another spelling, niqqud, or Latin letters). Whole words, also after ו/ב/כ/ל/מ/ש/ה; a phrase wins over a word inside it.">
              Pronunciation
            </span>
            <span className={ws.note}>{words.length}/{MAX_SAY_ENTRIES}</span>
          </div>
          {rows.map(r => (
            <div key={r.id} className={vs.sayRow}>
              <input className={ws.select} dir="auto" value={r.word} maxLength={MAX_SAY_WORD} placeholder="Written (עידו)" onChange={e => setRow(r.id, { word: e.target.value })} />
              <span className={vs.arrow} aria-hidden>→</span>
              <input className={ws.select} dir="auto" value={r.spoken} maxLength={MAX_SAY_SPOKEN} placeholder="Said as (אידו)" onChange={e => setRow(r.id, { spoken: e.target.value })} />
              <button type="button" className={vs.remove} onClick={() => setRows(rs => rs.filter(x => x.id !== r.id))} title="Remove" aria-label="Remove">×</button>
            </div>
          ))}
          <button type="button" className={vs.add} onClick={() => setRows(rs => [...rs, { id: nextId.current++, word: '', spoken: '' }])} disabled={rows.length >= MAX_SAY_ENTRIES}>
            + Add a word
          </button>
          <span className={`${ws.note} ${blocked ? ws.noteBad : ''}`}>
            {twice ? `"${twice}" is in the table twice.` : halfRow ? 'Fill both sides of every row, or remove it.' : problems[0] ?? ' '}
          </span>
        </div>

        <div className={ws.field}>
          <span className={ws.label} title="Hear these settings before applying them — the table included.">Try the voice</span>
          <div className={vs.tryRow}>
            <textarea className={ws.textarea} rows={2} dir="auto" value={tryText} maxLength={600} onChange={e => setTryText(e.target.value)} />
            <ListenButton
              speechKey={`try:${agent.slug}`}
              labels={LISTEN_LABELS}
              open={signal => openVoiceTry({ agentSlug: agent.slug, voice: { ...draft, enabled: true, readAloud: true }, text: tryText, signal })}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className={`${ws.toggle} ${on ? ws.toggleOn : ''}`}>
      <input type="checkbox" className={ws.toggleInput} checked={on} onChange={e => onChange(e.target.checked)} aria-label={label} />
      <span className={ws.toggleKnob} />
    </span>
  );
}
