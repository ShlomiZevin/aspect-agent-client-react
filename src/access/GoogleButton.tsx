/**
 * Google's own button for the Builder's sign-in (drawn by their script —
 * auth/gsi.ts). Keeps its height while it loads, so nothing around it moves.
 */

import { useEffect, useRef, useState } from 'react';
import { useGoogleScript } from '../auth/useGoogleScript';
import { renderGoogleButton } from '../auth/gsi';
import { signIn } from './store';
import { useAccess } from './useAccess';
import styles from './GoogleButton.module.css';

interface Props {
  width?: number;
  /** Signed in, and the Builder is theirs. */
  onDone?: () => void;
}

export function GoogleButton({ width = 280, onDone }: Props) {
  const { clientId } = useAccess();
  const slot = useRef<HTMLDivElement>(null);
  const script = useGoogleScript(Boolean(clientId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Google's callback fires outside React: reach the current handler through a ref.
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  useEffect(() => {
    if (script !== 'ready' || !slot.current || !clientId) return;
    slot.current.replaceChildren();
    renderGoogleButton(slot.current, clientId, async idToken => {
      setBusy(true);
      setError(null);
      const r = await signIn(idToken);
      setBusy(false);
      if (r.ok) done.current?.();
      else if (r.need === null) setError(r.message);
    }, width, 'en');
  }, [script, clientId, width]);

  const note = error
    || (!clientId ? 'Google sign-in is not set up on this server.'
      : script === 'failed' ? "Google's sign-in could not load. Check your connection and reload the page."
        : ' ');
  return (
    <div className={styles.box}>
      <div ref={slot} className={`${styles.slot} ${busy ? styles.busy : ''}`} style={{ width }} />
      <p className={styles.note} role="status">{note}</p>
    </div>
  );
}
