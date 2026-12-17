/**
 * The WhatsApp page's two windows (#1037), in the management center's own
 * frame (ConversationModal.module.css):
 *   PickAgentModal      which agent answers a number, or none (the default
 *                       reply). Save sends at once; the server decides
 *                       whether it needs a confirmation (409 confirm_needed).
 *   SwitchConfirmModal  that confirmation — design modal-switch-flare: an
 *                       icon, the question, one line on today, then the
 *                       server's own warning in "מה יקרה עכשיו".
 * Both keep a reserved error line: a refusal never resizes the window.
 */

import { useEffect, useRef, useState } from 'react';
import type { WhatsAppNumber } from '../../../types/manage';
import { IconClose, IconInfo, IconSwap, IconAutoReply } from '../../icons';
import { COPY } from '../../copy';
import m from '../../components/ConversationModal/ConversationModal.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import f from '../FieldsPage/FieldsPage.module.css';
import { WA, numberName } from './whatsAppCopy';
import w from './WhatsAppPage.module.css';

function useEscape(onClose: () => void, busy: boolean) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);
}

export function PickAgentModal({ number, agents, onSave, onClose }: {
  number: WhatsAppNumber;
  agents: { id: string; name: string }[];
  /** An error to show, or null when the window is done (closed by the page). */
  onSave: (agentId: string | null) => Promise<string | null>;
  onClose: () => void;
}) {
  const current = number.agent?.id ?? null;
  const [value, setValue] = useState<string | null>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEscape(onClose, busy);

  // An archived agent still holding the number: shown (checked, not choosable).
  const archived = number.agent && !agents.some(a => a.id === number.agent?.id) ? number.agent : null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const problem = await onSave(value);
    if (problem) { setError(problem); setBusy(false); }
  };

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={`${m.dialog} ${w.pickDialog}`} role="dialog" aria-modal="true" aria-labelledby="wa-pick-title">
        <header className={m.head}>
          <div className={m.headText}>
            <h2 id="wa-pick-title" className={m.title}>{WA.pickTitle}</h2>
            <div className={m.headMeta}><span>{numberName(number.name, number.displayPhone, number.phoneNumberId)}</span></div>
          </div>
          <button type="button" className={m.close} onClick={onClose} disabled={busy} aria-label={COPY.close}><IconClose size={16} /></button>
        </header>
        <div className={`${m.body} ${w.pickBody}`}>
          <fieldset className={`${f.group} ${w.pickGroup}`}>
            <legend className={w.srOnly}>{WA.pickLegend}</legend>
            {agents.map(a => (
              <label key={a.id} className={`${f.option} ${w.option}`}>
                <input type="radio" name="wa-agent" checked={value === a.id} disabled={busy} onChange={() => { setValue(a.id); setError(null); }} />
                <span className={`${f.optionLabel} ${w.optionName}`} dir="auto" title={a.name}>{a.name}</span>
                <span className={w.optionTag}>{a.id === current ? WA.nowTag : ''}</span>
              </label>
            ))}
            {archived && (
              <label className={`${f.option} ${f.optionOff} ${w.option}`} title={WA.archivedTip}>
                <input type="radio" name="wa-agent" checked={value === archived.id} disabled />
                <span className={`${f.optionLabel} ${w.optionName}`} dir="auto">{archived.name}</span>
                <span className={w.optionTag}>{WA.archived}</span>
              </label>
            )}
            <label className={`${f.option} ${w.option} ${w.optionNone}`}>
              <input type="radio" name="wa-agent" checked={value === null} disabled={busy} onChange={() => { setValue(null); setError(null); }} />
              <span className={`${f.optionLabel} ${w.optionName}`}><IconAutoReply size={14} />{WA.none}</span>
              <span className={w.optionTag}>{current === null ? WA.nowTag : ''}</span>
            </label>
          </fieldset>
          <p className={c.error} role="status">{error || ' '}</p>
        </div>
        <footer className={m.foot}>
          <button type="button" className={m.closeBtn} onClick={onClose} disabled={busy}>{COPY.cancel}</button>
          <button type="button" className={c.confirm} onClick={submit} disabled={busy || value === current}>{busy ? COPY.working : WA.save}</button>
        </footer>
      </div>
    </div>
  );
}

export function SwitchConfirmModal({ kind, number, currentAgent, warning, onConfirm, onClose, failText }: {
  kind: 'switch' | 'disconnect';
  number: WhatsAppNumber;
  /** Who answers today — the server's `current`. */
  currentAgent: string;
  /** The server's warning (warning.he), shown as is. */
  warning: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  failText: (err: unknown) => string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keepBtn = useRef<HTMLButtonElement>(null);
  useEscape(onClose, busy);
  useEffect(() => { keepBtn.current?.focus(); }, []);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (err) {
      setError(failText(err));
      setBusy(false);
    }
  };

  const disconnect = kind === 'disconnect';
  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={`${m.dialog} ${w.confirmDialog}`} role="alertdialog" aria-modal="true" aria-labelledby="wa-confirm-title" aria-describedby="wa-confirm-warning">
        <button type="button" className={`${m.close} ${w.confirmClose}`} onClick={onClose} disabled={busy} aria-label={COPY.close}>
          <IconClose size={16} />
        </button>
        <div className={w.confirmBody}>
          <span className={`${w.confirmIcon} ${disconnect ? w.confirmIconOff : ''}`} aria-hidden>
            {disconnect ? <IconAutoReply size={26} /> : <IconSwap size={26} />}
          </span>
          <h2 id="wa-confirm-title" className={w.confirmTitle}>{disconnect ? WA.disconnectTitle : WA.switchTitle}</h2>
          <p className={w.confirmLine}>{WA.answersToday(numberName(number.name, number.displayPhone, number.phoneNumberId), currentAgent)}</p>
          <div className={w.whatNow}>
            <IconInfo size={18} />
            <div>
              <div className={w.whatNowTitle}>{WA.whatNow}</div>
              <p id="wa-confirm-warning" className={w.whatNowText}>{warning}</p>
            </div>
          </div>
          <p className={`${c.error} ${w.confirmError}`} role="status">{error || ' '}</p>
        </div>
        <footer className={w.confirmFoot}>
          <button type="button" className={`${c.confirm} ${disconnect ? c.danger : ''} ${w.confirmBtn}`} onClick={run} disabled={busy}>
            {busy ? COPY.working : disconnect ? WA.yesDisconnect : WA.yesSwitch}
          </button>
          <button ref={keepBtn} type="button" className={`${m.closeBtn} ${w.confirmBtn}`} onClick={onClose} disabled={busy}>{WA.keep}</button>
        </footer>
      </div>
    </div>
  );
}

/** Our team's phones (#1077): one per line. The server normalizes and checks each; a refusal shows in the reserved line. */
export function TeamPhonesModal({ phones, onSave, onClose }: {
  phones: string[];
  /** An error to show, or null when saved (the page closes the window). */
  onSave: (phones: string[]) => Promise<string | null>;
  onClose: () => void;
}) {
  const [text, setText] = useState(phones.map(p => `+${p}`).join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEscape(onClose, busy);
  useEffect(() => { input.current?.focus(); }, []);

  const submit = async () => {
    const list = text.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
    const bad = list.find(x => !/^\+?[\d\s().-]{8,22}$/.test(x));
    if (bad) { setError(WA.teamBad(bad)); return; }
    setBusy(true);
    setError(null);
    const problem = await onSave(list);
    if (problem) { setError(problem); setBusy(false); }
  };

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={`${m.dialog} ${w.pickDialog}`} role="dialog" aria-modal="true" aria-labelledby="wa-team-title">
        <header className={m.head}>
          <div className={m.headText}>
            <h2 id="wa-team-title" className={m.title}>{WA.teamEditTitle}</h2>
          </div>
          <button type="button" className={m.close} onClick={onClose} disabled={busy} aria-label={COPY.close}><IconClose size={16} /></button>
        </header>
        <div className={`${m.body} ${w.pickBody}`}>
          <label className={w.teamField}>
            <span className={w.teamLabel}>{WA.teamField}</span>
            <textarea ref={input} className={w.teamInput} dir="ltr" rows={5} spellCheck={false} value={text}
              placeholder={WA.teamPlaceholder} disabled={busy} onChange={e => { setText(e.target.value); setError(null); }} />
          </label>
          <p className={c.error} role="status">{error || ' '}</p>
        </div>
        <footer className={m.foot}>
          <button type="button" className={m.closeBtn} onClick={onClose} disabled={busy}>{COPY.cancel}</button>
          <button type="button" className={c.confirm} onClick={() => void submit()} disabled={busy}>{busy ? COPY.working : WA.save}</button>
        </footer>
      </div>
    </div>
  );
}
