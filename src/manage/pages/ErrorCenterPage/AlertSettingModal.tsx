/**
 * The error center's edit window (#1046): for one kind of error, who gets
 * the email and from which severity. A live line says what that means for
 * this kind — an email on it in a customer conversation? in the Builder and
 * simulations? — so nothing is hidden. "חזרה לברירת המחדל" when it was
 * changed. A refusal shows in the reserved line; the window never resizes.
 * The frame of "הוספת אדם" (AddPersonModal) and the confirmation window.
 */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AlertMinSeverity, ErrorCenterKind, ErrorCenterResponse, ErrorSeverity, ProblemPeriod } from '../../../types/manage';
import { manageService, ManageApiError } from '../../../services/manageService';
import { IconClose } from '../../icons';
import { COPY } from '../../copy';
import { ERROR_CENTER_COPY as C } from './errorCenterCopy';
import { SeverityChip } from './SeverityChip';
import s from '../../components/ConversationModal/ConversationModal.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import f from '../../components/AddUserModal/AddUserModal.module.css';
import e from './ErrorCenterPage.module.css';

const ORDER: ErrorSeverity[] = ['critical', 'high', 'medium', 'low'];
const MAX_RECIPIENTS = 10;
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;

/** Does an error of severity `sev` reach the line `min`? (critical is highest) */
const reaches = (sev: ErrorSeverity, min: AlertMinSeverity) => min !== 'off' && ORDER.indexOf(sev) <= ORDER.indexOf(min);

const splitAddresses = (text: string) => text.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean);

function failText(err: unknown): string {
  if (err instanceof ManageApiError && err.code === 'bad_recipients') return C.badEmails;
  return C.failed;
}

interface Props {
  kind: ErrorCenterKind;
  data: ErrorCenterResponse;
  /** The page's period: a save answers with the overview of it. */
  period: ProblemPeriod;
  onSaved: (overview: ErrorCenterResponse) => void;
  onClose: () => void;
}

export function AlertSettingModal({ kind, data, period, onSaved, onClose }: Props) {
  const [text, setText] = useState(kind.alert.recipients.join(', '));
  const [min, setMin] = useState<AlertMinSeverity>(kind.alert.minSeverity);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    input.current?.focus();
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const run = async (call: () => Promise<ErrorCenterResponse>) => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await call());
    } catch (err) {
      setError(failText(err));
      setBusy(false);
    }
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const list = splitAddresses(text);
    const bad = list.find(a => !EMAIL_RE.test(a));
    if (bad) { setError(C.badEmail(bad)); return; }
    if (new Set(list).size > MAX_RECIPIENTS) { setError(C.tooMany); return; }
    void run(() => manageService.setErrorAlert(kind.id, { recipients: [...new Set(list)], minSeverity: min }, period));
  };

  const yesNo = (on: boolean) => <span className={on ? e.yes : e.no}>{on ? C.yes : C.no}</span>;
  const noOne = min !== 'off' && splitAddresses(text).length === 0;

  return (
    <div className={s.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={ev => { if (ev.target === ev.currentTarget && !busy) onClose(); }}>
      <form className={`${s.dialog} ${c.dialog}`} role="dialog" aria-modal="true" aria-labelledby="manage-alert-title" onSubmit={submit} noValidate>
        <header className={s.head}>
          <div className={s.headText}>
            <h2 id="manage-alert-title" className={s.title}>{C.editTitle(kind.name)}</h2>
          </div>
          <button type="button" className={s.close} onClick={onClose} disabled={busy} aria-label={COPY.close}>
            <IconClose size={16} />
          </button>
        </header>
        <div className={s.body}>
          <p className={e.modalAbout}>
            <SeverityChip id={kind.severity} data={data} title={C.severityTitle} />
            <span>{kind.about}</span>
          </p>
          <label className={f.field} title={C.recipientsTitle}>
            <span className={f.label}>{C.fRecipients}</span>
            <textarea ref={input} className={`${f.input} ${e.recipientsInput}`} dir="ltr" rows={2} spellCheck={false}
              value={text} placeholder={C.recipientsPlaceholder}
              onChange={ev => { setText(ev.target.value); setError(null); }} disabled={busy} />
          </label>
          <label className={f.field}>
            <span className={f.label}>{C.fMin}</span>
            <select className={f.input} value={min} disabled={busy}
              onChange={ev => { setMin(ev.target.value as AlertMinSeverity); setError(null); }}>
              {data.minSeverities.map(m => <option key={m} value={m}>{C.minOptions[m]}</option>)}
            </select>
          </label>
          <p className={e.willEmail} title={C.onceTitle}>
            <span>{C.willEmail}:</span>
            <span>{C.inCustomers} {yesNo(!noOne && reaches(kind.severity, min))}</span>
            <span>·</span>
            <span>{C.inTests} {yesNo(!noOne && reaches(kind.severityInTests, min))}</span>
          </p>
          {/* Reserved line: a refusal never resizes the window. */}
          <p className={c.error} role="status">{error || (noOne ? C.emailNoOne : ' ')}</p>
        </div>
        <footer className={s.foot}>
          {kind.alert.custom && (
            <button type="button" className={`${s.closeBtn} ${e.resetBtn}`} disabled={busy}
              onClick={() => void run(() => manageService.resetErrorAlert(kind.id, period))}>{C.reset}</button>
          )}
          <button type="button" className={s.closeBtn} onClick={onClose} disabled={busy}>{COPY.cancel}</button>
          <button type="submit" className={c.confirm} disabled={busy}>{busy ? COPY.working : C.save}</button>
        </footer>
      </form>
    </div>
  );
}
