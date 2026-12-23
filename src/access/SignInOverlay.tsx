/**
 * What stands over a staff page while its calls wait (apiFetch). The page
 * stays mounted behind it; when the calls can go, this closes by itself.
 *
 *   card   over an open page: signed out, a wrong account, an account of the
 *          management center, or the server not answering
 *   first  the whole screen, when nothing of the page has loaded yet
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GoogleButton } from './GoogleButton';
import { useAccess } from './useAccess';
import styles from './SignInOverlay.module.css';

/** "Your 2 changes are kept and will be saved right after." — or nothing to save. */
function keptText(n: number): string {
  if (n === 0) return 'Everything on this page is kept.';
  return n === 1 ? 'Your change is kept and will be saved right after.' : `Your ${n} changes are kept and will be saved right after.`;
}

/** The keyboard belongs to this window while it is open: nothing behind it can be typed into, and Esc has nothing to close. */
function useKeyboardInside() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const inside = box.current?.contains(e.target as Node);
      if (!inside || e.key === 'Escape') { e.stopPropagation(); if (!inside) e.preventDefault(); }
    };
    const onFocus = (e: FocusEvent) => {
      // Google's own window and frame are not ours to hold back.
      const t = e.target as HTMLElement | null;
      if (t && box.current && !box.current.contains(t) && t.tagName !== 'IFRAME') box.current.focus();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus);
      before?.focus?.();
    };
  }, []);
  return box;
}

function Card({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  const box = useKeyboardInside();
  return createPortal(
    <div className={styles.scrim} data-testid="sign-in-overlay">
      <div ref={box} className={styles.card} role="dialog" aria-modal="true" aria-labelledby="sign-in-title" tabIndex={-1}>
        <h2 id="sign-in-title" className={styles.title}>{title}</h2>
        <p className={styles.text} role="status">{text}</p>
        <div className={styles.action}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}

function First({ text }: { text: string }) {
  const box = useKeyboardInside();
  return createPortal(
    <div className={styles.first} data-testid="sign-in-overlay" data-first="1">
      <img className={styles.sweep} src="/img/lybi-spiral-gradient.svg" alt="" aria-hidden />
      <div ref={box} className={styles.firstBox} role="dialog" aria-modal="true" aria-labelledby="sign-in-title" tabIndex={-1}>
        <img className={styles.mark} src="/img/lybi-spiral-gradient.svg" alt="" aria-hidden />
        <h1 id="sign-in-title" className={styles.name}>Lybi Builder</h1>
        <p className={styles.firstText} role="status">{text}</p>
        <GoogleButton width={320} onDark />
      </div>
    </div>,
    document.body,
  );
}

export function SignInOverlay() {
  const { need, refusedEmail, heldWrites, loaded, unavailable } = useAccess();

  if (need === null) {
    return (
      <Card
        title="The server isn’t answering"
        text={heldWrites === 0 ? 'Trying again by itself. Everything on this page is kept.'
          : `Trying again by itself. ${heldWrites === 1 ? 'Your change is kept' : `Your ${heldWrites} changes are kept`} and will be saved.`}
      >
        <span className={styles.spinner} aria-hidden data-state={unavailable ? 'waiting' : 'done'} />
      </Card>
    );
  }

  const who = refusedEmail ?? 'This account';
  const use = need === 'manage-only'
    ? 'It belongs to the management center. Sign in with your Lybi account.'
    : 'Sign in with your Lybi account.';
  if (!loaded && heldWrites === 0) {
    return <First text={need === 'sign-in' ? 'Sign in with your Lybi account' : `${who} doesn’t open the Builder. ${use}`} />;
  }
  return (
    <Card
      title={need === 'sign-in' ? 'Sign in to keep going' : `${who} doesn’t open the Builder`}
      text={`${use} ${keptText(heldWrites)}`}
    >
      <GoogleButton width={320} />
    </Card>
  );
}
