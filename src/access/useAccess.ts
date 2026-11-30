import { useEffect, useState, useSyncExternalStore } from 'react';
import { getAccess, subscribeAccess, type AccessState } from './store';
import { getTicket, ticketNow, withTicket } from './apiFetch';

/** What the page knows about the access lock and who is signed in. */
export function useAccess(): AccessState {
  return useSyncExternalStore(subscribeAccess, getAccess);
}

/**
 * The ticket for file addresses on this screen (null where none is needed).
 * Renewed while the screen is open, so a link clicked an hour later works.
 */
export function useTicket(): string | null {
  const { mode, me } = useAccess();
  const [ticket, setTicket] = useState<string | null>(ticketNow);
  useEffect(() => {
    if (mode !== 'on' && mode !== 'report') return;
    let alive = true;
    const ask = () => { void getTicket().then(t => { if (alive) setTicket(t); }); };
    ask();
    const timer = window.setInterval(ask, 10 * 60 * 1000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [mode, me?.email]);
  return ticket;
}

/** One file's address, with the ticket when it needs one. */
export function useFileUrl(): (url: string) => string {
  const ticket = useTicket();
  return url => withTicket(url, ticket);
}
