/**
 * "הוספת אדם" — the team page's add window: one address + the two switches
 * (Builder on by default, every agent off). The server checks the address
 * (one person, never a domain) and answers with the whole list, or with a
 * Hebrew sentence shown in the reserved line. The frame of "הוספת משתמש"
 * (AddUserModal) and the confirmation window.
 */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TeamResponse } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
import { IconClose } from '../../icons';
import { COPY } from '../../copy';
import { TEAM_COPY } from './teamCopy';
import { teamErrorText } from './teamErrors';
import s from '../../components/ConversationModal/ConversationModal.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import f from '../../components/AddUserModal/AddUserModal.module.css';
import t from './TeamPage.module.css';

interface Props {
  /** False = the Builder needs no sign-in here: no Builder switch to turn on. */
  builderLock: boolean;
  onAdded: (team: TeamResponse) => void;
  onClose: () => void;
}

export function AddPersonModal({ builderLock, onAdded, onClose }: Props) {
  const [email, setEmail] = useState('');
  const [builder, setBuilder] = useState(builderLock);
  const [manage, setManage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    emailInput.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { setError(TEAM_COPY.emailMissing); return; }
    if (!builder && !manage) { setError(TEAM_COPY.nothingChosen); return; }
    setBusy(true);
    setError(null);
    try {
      onAdded(await manageService.addTeamPerson({ email: email.trim(), builder, manage }));
    } catch (err) {
      setError(teamErrorText(err));
      setBusy(false);
    }
  };

  return (
    <div className={s.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <form className={`${s.dialog} ${c.dialog}`} role="dialog" aria-modal="true" aria-labelledby="manage-add-person-title" onSubmit={submit} noValidate>
        <header className={s.head}>
          <div className={s.headText}>
            <h2 id="manage-add-person-title" className={s.title}>{TEAM_COPY.add}</h2>
          </div>
          <button type="button" className={s.close} onClick={onClose} disabled={busy} aria-label={COPY.close}>
            <IconClose size={16} />
          </button>
        </header>
        <div className={s.body}>
          <label className={f.field} title={TEAM_COPY.emailTitle}>
            <span className={f.label}>{TEAM_COPY.fEmail}</span>
            <input ref={emailInput} className={`${f.input} ${f.ltr}`} dir="ltr" type="email" autoComplete="off" spellCheck={false}
              value={email} placeholder={TEAM_COPY.emailPlaceholder}
              onChange={e => { setEmail(e.target.value); setError(null); }} disabled={busy} />
          </label>
          <div className={t.checks}>
            <label className={`${t.check} ${!builderLock ? t.checkOff : ''}`} title={!builderLock ? TEAM_COPY.noLock : undefined}>
              <input type="checkbox" checked={builder} disabled={busy || !builderLock}
                onChange={e => { setBuilder(e.target.checked); setError(null); }} />
              <span>{TEAM_COPY.builderLabel}</span>
            </label>
            <label className={t.check}>
              <input type="checkbox" checked={manage} disabled={busy}
                onChange={e => { setManage(e.target.checked); setError(null); }} />
              <span>{TEAM_COPY.manageLabel}</span>
            </label>
          </div>
          {/* Reserved line: a refusal never resizes the window. */}
          <p className={c.error} role="status">{error || ' '}</p>
        </div>
        <footer className={s.foot}>
          <button type="button" className={s.closeBtn} onClick={onClose} disabled={busy}>{COPY.cancel}</button>
          <button type="submit" className={c.confirm} disabled={busy}>{busy ? COPY.working : TEAM_COPY.addConfirm}</button>
        </footer>
      </form>
    </div>
  );
}
