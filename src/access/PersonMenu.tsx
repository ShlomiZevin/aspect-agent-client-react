/**
 * Who is signed in, in the Builder's bar — and signing out. Nothing where
 * there is no lock, or nobody is signed in. Signing out loses nothing: the
 * page stays, and asks for a sign-in over it.
 */

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from './apiFetch';
import { accessRoot, signOut } from './store';
import { useAccess } from './useAccess';
import styles from './PersonMenu.module.css';

export function PersonMenu() {
  const { me, mode } = useAccess();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Its room is kept where there is a sign-in, so signing in moves nothing beside it.
  if (!me) return mode === 'on' || mode === 'report' ? <span className={styles.room} aria-hidden /> : null;

  const everywhere = async () => {
    setOpen(false);
    const r = await apiFetch(`${accessRoot()}/api/access/sign-out-everywhere`, { method: 'POST' });
    if (r.ok) signOut();
  };
  return (
    <div ref={box} className={styles.wrap}>
      <button type="button" className={styles.btn} onClick={() => setOpen(o => !o)} aria-expanded={open} title={me.email} data-testid="person-menu">
        {(me.name || me.email).trim().charAt(0).toUpperCase()}
      </button>
      {open && (
        <div className={styles.menu}>
          <span className={styles.name}>{me.name}</span>
          <span className={styles.email}>{me.email}</span>
          <button type="button" className={styles.item} onClick={() => { setOpen(false); signOut(); }}>Sign out</button>
          <button type="button" className={styles.item} onClick={() => void everywhere()} title="Every computer and browser you are signed in on">
            Sign out everywhere
          </button>
        </div>
      )}
    </div>
  );
}
