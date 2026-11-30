/**
 * A word before it is needed: a bar floating over the bottom of the page, so
 * nothing on it moves and nothing of the top bar is covered.
 *   - before the lock is turned on (report): sign in now, or later;
 *   - the last day of a sign-in: the same, so it does not end mid-edit.
 * "Later" keeps quiet until tomorrow.
 */

import { useEffect, useState } from 'react';
import { GoogleButton } from './GoogleButton';
import { useAccess } from './useAccess';
import styles from './SignInReminder.module.css';

const KEY = 'lybi:sign-in-later';
const today = () => new Date().toDateString();
const DAY_MS = 24 * 3600 * 1000;

export function SignInReminder({ signedIn }: { signedIn: boolean }) {
  const { mode, me, clientId } = useAccess();
  const [later, setLater] = useState(() => { try { return localStorage.getItem(KEY) === today(); } catch { return false; } });

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 10 * 60 * 1000);
    return () => window.clearInterval(t);
  }, []);
  const ending = signedIn && me ? new Date(me.builderExpiresAt).getTime() - now < DAY_MS : false;
  const asking = ending || (mode === 'report' && !signedIn);
  if (!asking || later || !clientId) return null;

  const onLater = () => {
    try { localStorage.setItem(KEY, today()); } catch { /* this tab only */ }
    setLater(true);
  };
  return (
    <aside className={styles.bar} data-testid="sign-in-reminder">
      <div className={styles.text}>
        <b>{ending ? 'Your sign-in ends today' : 'Soon the Builder will ask you to sign in'}</b>
        <span>{ending ? 'Sign in again now, and it won’t stop you later' : 'Sign in now, it takes a few seconds'}</span>
      </div>
      <GoogleButton width={230} compact />
      <button type="button" className={styles.later} onClick={onLater}>Later</button>
    </aside>
  );
}
