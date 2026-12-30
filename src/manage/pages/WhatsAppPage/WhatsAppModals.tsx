/**
 * The WhatsApp page's two windows (#1037), in the management center's own
 * frame (ConversationModal.module.css):
 *   PickAgentModal      which agent answers a number, or none (the default
 *                       reply). Save sends at once; the server decides
 *                       whether it needs a confirmation (409 confirm_needed).
 *   SwitchConfirmModal  that confirmation — design modal-switch-flare: an
 *                       icon, the question, one line on today, then the
 *                       server's own warning in "מה יקרה עכשיו".
 *   TemplatesModal      the templates a number sends when the customer hasn't
 *                       written for over a day (#1094).
 *   PhoneMatchModal     a customer's phone → the agent that answers it on a
 *                       number (#1092); removing one asks in ConfirmModal.
 * All keep a reserved error line: a refusal never resizes the window.
 */

import { useEffect, useRef, useState } from 'react';
import type { WhatsAppNumber, WhatsAppTemplate } from '../../../types/manage';
import { IconClose, IconInfo, IconSwap, IconAutoReply } from '../../icons';
import { COPY } from '../../copy';
import m from '../../components/ConversationModal/ConversationModal.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import f from '../FieldsPage/FieldsPage.module.css';
import { WA, numberName, phoneDigits, teamPhone, templatePill } from './whatsAppCopy';
import w from './WhatsAppPage.module.css';

const TONE = { ok: w.toneOk, warn: w.toneWarn, bad: w.toneBad, neutral: w.toneNeutral };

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

/**
 * A customer's phone → the agent that answers it on a number (#1092) — design
 * a2-phones-modal-flare: the phone, then which agent (the picker's radio
 * list). A phone already matched keeps its phone and changes only its agent.
 */
export function PhoneMatchModal({ number, phone, current, agents, onSave, onClose }: {
  number: WhatsAppNumber;
  /** The phone's digits when changing an existing match; null = a new one. */
  phone: string | null;
  /** The agent it goes to today (a match being changed). */
  current: string | null;
  agents: { id: string; name: string }[];
  /** An error to show, or null when saved (the page closes the window). */
  onSave: (phone: string, agentId: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [text, setText] = useState(phone ? `+${phone}` : '');
  const [value, setValue] = useState<string | null>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEscape(onClose, busy);
  useEffect(() => { if (!phone) input.current?.focus(); }, [phone]);

  const submit = async () => {
    if (!value) return;
    if (!/^\+?[\d\s().-]{8,22}$/.test(text.trim())) { setError(WA.phoneBad); return; }
    setBusy(true);
    setError(null);
    const problem = await onSave(text.trim(), value);
    if (problem) { setError(problem); setBusy(false); }
  };

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={`${m.dialog} ${w.pickDialog}`} role="dialog" aria-modal="true" aria-labelledby="wa-phone-title">
        <header className={m.head}>
          <div className={m.headText}>
            <h2 id="wa-phone-title" className={m.title} title={WA.phonesTip}>{phone ? WA.phoneEditTitle : WA.phoneAddTitle}</h2>
            <div className={m.headMeta}><span>{numberName(number.name, number.displayPhone, number.phoneNumberId)}</span></div>
          </div>
          <button type="button" className={m.close} onClick={onClose} disabled={busy} aria-label={COPY.close}><IconClose size={16} /></button>
        </header>
        <div className={`${m.body} ${w.pickBody}`}>
          <label className={w.teamField}>
            <span className={w.teamLabel}>{WA.phoneField}</span>
            <input ref={input} className={w.phoneInput} dir="ltr" type="tel" spellCheck={false} value={text} readOnly={!!phone}
              placeholder={WA.teamPlaceholder} disabled={busy} onChange={e => { setText(e.target.value); setError(null); }}
              onKeyDown={e => { if (e.key === 'Enter') void submit(); }} />
          </label>
          <fieldset className={`${f.group} ${w.pickGroup}`}>
            <legend className={w.teamLabel}>{WA.phoneAgentLegend}</legend>
            {agents.map(a => (
              <label key={a.id} className={`${f.option} ${w.option}`}>
                <input type="radio" name="wa-phone-agent" checked={value === a.id} disabled={busy} onChange={() => { setValue(a.id); setError(null); }} />
                <span className={`${f.optionLabel} ${w.optionName}`} dir="auto" title={a.name}>{a.name}</span>
                <span className={w.optionTag}>{a.id === current ? WA.nowTag : a.id === number.agent?.id ? WA.numberAgentTag : ''}</span>
              </label>
            ))}
          </fieldset>
          <p className={w.phoneNext}><IconInfo size={14} />{WA.phoneNext}</p>
          <p className={c.error} role="status">{error || ' '}</p>
        </div>
        <footer className={m.foot}>
          <button type="button" className={m.closeBtn} onClick={onClose} disabled={busy}>{COPY.cancel}</button>
          <button type="button" className={c.confirm} onClick={() => void submit()}
            disabled={busy || !value || !text.trim() || (!!phone && value === current)}>{busy ? COPY.working : WA.save}</button>
        </footer>
      </div>
    </div>
  );
}

/** Our team's phones (#1077), and whose each one is (#1118): one per line. The server normalizes and checks each; a refusal shows in the reserved line. */
export function TeamPhonesModal({ phones, owners, people, onSave, onClose }: {
  phones: string[];
  /** phone → address. */
  owners: Record<string, string>;
  people: { email: string; name: string }[];
  /** An error to show, or null when saved (the page closes the window). */
  onSave: (phones: string[], owners: Record<string, string | null>) => Promise<string | null>;
  onClose: () => void;
}) {
  const [whose, setWhose] = useState<Record<string, string>>(owners);
  const [text, setText] = useState(phones.map(p => `+${p}`).join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEscape(onClose, busy);
  useEffect(() => { input.current?.focus(); }, []);

  const typed = [...new Set(text.split(/[\n,;]+/).map(phoneDigits).filter((x): x is string => !!x))];

  const submit = async () => {
    const list = text.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
    const bad = list.find(x => !/^\+?[\d\s().-]{8,22}$/.test(x));
    if (bad) { setError(WA.teamBad(bad)); return; }
    setBusy(true);
    setError(null);
    const problem = await onSave(list, Object.fromEntries(typed.map(ph => [ph, whose[ph] || null])));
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
          <span className={w.teamLabel}>{WA.teamOwners}</span>
          {/* A fixed height: typing a phone never resizes the window. */}
          <ul className={w.ownerList}>
            {typed.map(ph => (
              <li key={ph} className={w.ownerRow}>
                <span>{teamPhone(ph)}</span>
                <select className={w.ownerPick} value={whose[ph] || ''} disabled={busy} aria-label={`${WA.teamOwners} ${teamPhone(ph)}`}
                  onChange={e => { const v = e.target.value; setWhose(prev => ({ ...prev, [ph]: v })); }}>
                  <option value="">{WA.teamNobody}</option>
                  {people.map(x => <option key={x.email} value={x.email} title={x.email}>{x.name}</option>)}
                </select>
              </li>
            ))}
          </ul>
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

/**
 * The templates a number sends when the customer hasn't written for over a
 * day (#1094): every template in the WhatsApp account with Meta's status; tick
 * which ones. Any status may be ticked — only approved ones are ever sent.
 * One with variables or media can't be ticked.
 */
export function TemplatesModal({ number, list, picked, onSave, onClose }: {
  number: WhatsAppNumber;
  list: WhatsAppTemplate[];
  picked: { name: string; language: string }[];
  /** An error to show, or null when saved (the page closes the window). */
  onSave: (templates: { name: string; language: string }[]) => Promise<string | null>;
  onClose: () => void;
}) {
  const key = (t: { name: string; language: string | null }) => `${t.name}|${t.language || ''}`;
  const [chosen, setChosen] = useState<string[]>(() => picked.map(key));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEscape(onClose, busy);

  const toggle = (k: string) => {
    setError(null);
    setChosen(cur => (cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k]));
  };
  const unchanged = chosen.join(',') === picked.map(key).join(',');

  const submit = async () => {
    setBusy(true);
    setError(null);
    const templates = chosen.map(k => { const [name, language] = k.split('|'); return { name, language }; });
    const problem = await onSave(templates);
    if (problem) { setError(problem); setBusy(false); }
  };

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className={`${m.dialog} ${w.pickDialog}`} role="dialog" aria-modal="true" aria-labelledby="wa-away-title">
        <header className={m.head}>
          <div className={m.headText}>
            <h2 id="wa-away-title" className={m.title} title={WA.awayTip}>{WA.awayEditTitle}</h2>
            <div className={m.headMeta}><span>{numberName(number.name, number.displayPhone, number.phoneNumberId)}</span></div>
          </div>
          <button type="button" className={m.close} onClick={onClose} disabled={busy} aria-label={COPY.close}><IconClose size={16} /></button>
        </header>
        <div className={`${m.body} ${w.pickBody}`}>
          {list.length === 0 ? (
            <p className={w.noChanges}>{WA.awayNoTemplates}</p>
          ) : (
            <fieldset className={`${f.group} ${w.pickGroup}`}>
              <legend className={w.srOnly}>{WA.awayEditTitle}</legend>
              {list.map(t => {
                const k = key(t);
                const pill = templatePill(t.status, t.rejectedReason);
                const off = t.needsParams && !chosen.includes(k);
                return (
                  <label key={t.id} className={`${f.option} ${w.option} ${off ? f.optionOff : ''}`} title={off ? WA.awayNeedsParams : t.text || undefined}>
                    <input type="checkbox" checked={chosen.includes(k)} disabled={busy || off} onChange={() => toggle(k)} />
                    <span className={w.templateText}>
                      <span className={`${f.optionLabel} ${w.optionName}`} dir="ltr">{t.name}{t.language ? ` · ${t.language}` : ''}</span>
                      {t.text && <span className={w.templateBody} dir="auto">{t.text}</span>}
                    </span>
                    {pill ? <span className={`${w.pill} ${TONE[pill.tone]}`} title={pill.tip}>{pill.text}</span> : <span />}
                  </label>
                );
              })}
            </fieldset>
          )}
          <p className={c.error} role="status">{error || ' '}</p>
        </div>
        <footer className={m.foot}>
          <span className={w.footNote}>{WA.awayOnlyApproved}</span>
          <button type="button" className={m.closeBtn} onClick={onClose} disabled={busy}>{COPY.cancel}</button>
          <button type="button" className={c.confirm} onClick={() => void submit()} disabled={busy || unchanged}>{busy ? COPY.working : WA.save}</button>
        </footer>
      </div>
    </div>
  );
}
