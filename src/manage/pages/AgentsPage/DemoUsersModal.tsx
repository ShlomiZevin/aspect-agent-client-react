/**
 * An agent's demo users with their sign-in links (#1118): the users page's own
 * "demo" people. The link is the agent's; each person signs in there with
 * their own name and phone (PersonalLink). A fixed-height window: the list
 * scrolls inside, loading never resizes it.
 */

import { useEffect, useRef, useState } from 'react';
import type { ManageAgentRow, ManageUser } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
import { IconClose } from '../../icons';
import { COPY } from '../../copy';
import { PersonalLink } from '../../components/PersonalLink/PersonalLink';
import { AGENTS_COPY as C } from './agentsCopy';
import m from '../../components/ConversationModal/ConversationModal.module.css';
import s from './AgentsPage.module.css';

export function DemoUsersModal({ agent, onClose }: { agent: ManageAgentRow; onClose: () => void }) {
  const [users, setUsers] = useState<ManageUser[] | null>(null);
  const [error, setError] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    manageService.getAgentUsers(agent.slug)
      .then(r => { if (alive) setUsers(r.users.filter(x => x.kind === 'demo')); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [agent.slug]);

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`${m.dialog} ${s.dialog}`} role="dialog" aria-modal="true" aria-labelledby="manage-demo-title">
        <header className={m.head}>
          <div className={m.headText}>
            <h2 id="manage-demo-title" className={m.title} dir="auto">{C.demoTitle(agent.name)}</h2>
          </div>
          <button ref={closeBtn} type="button" className={m.close} onClick={onClose} aria-label={C.close}><IconClose size={18} /></button>
        </header>
        <div className={s.people}>
          {error ? <p className={s.muted}>{COPY.loadFailed}</p>
            : !users ? <p className={s.muted}>{COPY.loading}</p>
              : !users.length ? <p className={s.muted}>{C.demoEmpty}</p>
                : users.map(x => (
                  <div key={x.id} className={s.person}>
                    <div className={s.personHead}>
                      <b dir="auto">{x.name || COPY.noName}</b>
                      {x.phone && <span className={s.phone} dir="ltr">{x.phone}</span>}
                      {x.suspended && <span className={s.muted}>{COPY.suspendedTag}</span>}
                    </div>
                    {x.signsInAtGo ? <PersonalLink agentSlug={x.agentSlug} name={x.name} phone={x.phone} />
                      : <span className={s.muted}>{C.noLink}</span>}
                  </div>
                ))}
        </div>
      </div>
    </div>
  );
}
