/**
 * Sign-in over the open page. The page stays mounted behind it, with the
 * calls that wait (apiFetch); when the right person signs in they go out and
 * this closes by itself.
 *
 * STAND-IN LOOK: the behaviour is final, the design of this screen (and of the
 * first one, when nothing is loaded yet) is waiting for a pick.
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { GoogleButton } from './GoogleButton';
import { useAccess } from './useAccess';
import styles from './SignInOverlay.module.css';

export function SignInOverlay() {
  const { need, refusedEmail, heldWrites } = useAccess();
  const card = useRef<HTMLDivElement>(null);

  // The keyboard belongs to this window while it is open: nothing behind it
  // may be typed into, and Esc does not close it (there is nothing to go to).
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const inside = card.current?.contains(e.target as Node);
      if (!inside || e.key === 'Escape') { e.stopPropagation(); if (!inside) e.preventDefault(); }
    };
    const onFocus = (e: FocusEvent) => {
      // Google's own window and frame are not ours to hold back.
      const t = e.target as HTMLElement | null;
      if (t && card.current && !card.current.contains(t) && t.tagName !== 'IFRAME') card.current.focus();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocus);
      before?.focus?.();
    };
  }, []);

  const title = need === 'sign-in' ? 'Sign in to keep going'
    : refusedEmail ? `${refusedEmail} doesn’t open the Builder` : 'This account doesn’t open the Builder';
  const sub = need === 'manage-only'
    ? 'It belongs to the management center. Sign in with your Lybi account.'
    : 'Sign in with your Lybi account.';
  const kept = heldWrites === 0 ? 'Everything on this page is kept.'
    : heldWrites === 1 ? 'Your change is kept and will be saved right after.'
      : `Your ${heldWrites} changes are kept and will be saved right after.`;

  return createPortal(
    <div className={styles.scrim} data-testid="sign-in-overlay">
      <div ref={card} className={styles.card} role="dialog" aria-modal="true" aria-labelledby="sign-in-title" tabIndex={-1}>
        <h2 id="sign-in-title" className={styles.title}>{title}</h2>
        <p className={styles.sub}>{sub} {kept}</p>
        <GoogleButton key={need} />
      </div>
    </div>,
    document.body,
  );
}
