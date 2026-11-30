/**
 * The frame of every staff page (Builder, Admin, HQ, dashboards): learns
 * whether this server has the access lock and who is signed in, and puts
 * sign-in over the page when calls wait for it. The page itself is never
 * unmounted — nothing on it can be lost.
 *
 * The page never waits for it. Where there is no lock it asks once, and that
 * is all.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { loadAccess, loadMe } from './store';
import { watchOtherTabs } from './apiFetch';
import { useAccess } from './useAccess';
import { SignInOverlay } from './SignInOverlay';
import { SignInReminder } from './SignInReminder';

export function AccessShell({ children }: { children: ReactNode }) {
  const { mode, me, need, unavailable } = useAccess();

  // A blink of the server is not worth a window over the page.
  const [waitedLong, setWaitedLong] = useState(false);
  useEffect(() => {
    if (!unavailable) return;
    const t = window.setTimeout(() => setWaitedLong(true), 4000);
    return () => { window.clearTimeout(t); setWaitedLong(false); };
  }, [unavailable]);

  useEffect(() => {
    void loadAccess().then(m => {
      if (m === 'off') return;
      watchOtherTabs();
      void loadMe();
    });
  }, []);

  return (
    <>
      {children}
      {(need !== null || waitedLong) && <SignInOverlay />}
      {need === null && !waitedLong && (mode === 'report' || mode === 'on') && <SignInReminder signedIn={me !== null} />}
    </>
  );
}
