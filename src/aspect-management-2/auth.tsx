/* eslint-disable react-refresh/only-export-components -- provider + hook, as in the original */
/**
 * Who is signed in. Aspect: the person signs in with the platform's own sign-in (project
 * `aspect`); this provider trades that session for the tool's own token (POST /auth/platform)
 * and loads their user, role and permissions. The original's dev / Google / Microsoft modes are gone.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '../auth';
import { api, setToken } from './api';

export type Permission = 'report' | 'ai' | 'ops.read.all' | 'ops.write.all' | 'finance.read' | 'time.approve' | 'time.lock' | 'people.read' | 'sales' | 'quote.approve' | 'audit.read' | 'admin';
export interface Me { userId: string; employeeId: string; role: string; name: string; email: string; permissions: Permission[] }
const NOT_LINKED = 'החשבון שלך עדיין לא מקושר';
const DISABLED = 'הגישה שלך הושבתה';
const Ctx = createContext<{ me: Me | null; can: (p: Permission) => boolean; logout: () => void; setMe: (m: Me) => void }>({ me: null, can: () => false, logout: () => {}, setMe: () => {} });

export function AuthProvider({ session, signOut, children }: { session: Session; signOut: () => void; children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    api<{ token: string; user: Me }>('/auth/platform', { method: 'POST', body: { email: session.email, name: session.name } })
      .then(r => { if (cancelled) return; setToken(r.token); setMe(r.user); })
      .catch(e => { if (cancelled) return; setToken(null); setError(e.message); });
    return () => { cancelled = true; };
  }, [session.email, session.name]);
  const logout = () => { setToken(null); setMe(null); signOut(); };
  // The server's two "no entry" answers (routes/auth.js): not linked yet (the request is already recorded) / switched off.
  if (error) return <div className="login"><div className="brand"><i>A</i>Aspect AI</div>
    {error.startsWith(NOT_LINKED) ? <><h1>ברוך הבא ל-Aspect AI</h1><p>החשבון שלך עדיין לא מקושר — ביקשנו גישה, המנהל יאשר.</p><p className="note">אחרי האישור נכנסים שוב עם אותו חשבון.</p></>
      : error.startsWith(DISABLED) ? <><h1>הגישה שלך הושבתה</h1><p>פנה למנהל המערכת כדי להפעיל אותה מחדש.</p></>
      : <p className="bad">{error}</p>}
    <button className="btn" onClick={logout}>יציאה והתחברות בחשבון אחר</button></div>;
  if (!me) return <p className="empty">טוען…</p>;
  return <Ctx.Provider value={{ me, setMe, can: p => !!me?.permissions.includes(p), logout }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
