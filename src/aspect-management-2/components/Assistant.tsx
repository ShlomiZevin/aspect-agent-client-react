/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Markdown } from './Markdown';

type Pending = { id: string; tool: string; preview: Record<string, unknown>; state?: 'confirmed' | 'cancelled' | 'error'; msg?: string };
type Msg = { role: 'user' | 'assistant'; content: string; tools?: string[]; pending?: Pending[] };
const SUGG: Record<string, string[]> = {
  ceo: ['מה דורש את תשומת לבי היום?', 'אילו פרויקטים חורגים מתקציב השעות?', 'מה הרווחיות של כל לקוח?', 'מי עדיין לא השלים דיווח שעות?'],
  pm: ['מה מצב הפרויקטים שלי?', 'אילו משימות ממתינות לתשובת לקוח?', 'אילו עובדים בעומס יתר?'],
  emp: ['מה המשימות שלי להיום?', 'דווח שעתיים על המשימה הראשונה שלי', 'הכן לי רשימת משימות לשבוע'],
  finance: ['מה הרווחיות של כל לקוח?', 'אילו לקוחות חורגים מבנק השעות?'], sales: ['אילו הזדמנויות תקועות?', 'מה תחזית המכירות?'],
};

/** Chat with the server-side agent. Write actions arrive as pending cards the user confirms or cancels. */
export function Assistant({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useAuth(); const qc = useQueryClient();
  const [msgs, setMsgs] = useState<Msg[]>([]); const [busy, setBusy] = useState(false); const [input, setInput] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight); }, [msgs, busy]);
  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    const history = [...msgs, { role: 'user' as const, content: q }]; setMsgs(history); setBusy(true);
    try {
      const r = await api('/ai/chat', { method: 'POST', body: { messages: history.map(m => ({ role: m.role, content: m.content || '…' })) } });
      setMsgs(h => [...h, { role: 'assistant', content: r.reply, tools: r.toolsUsed, pending: r.pendingActions }]);
    } catch (e: any) { setMsgs(h => [...h, { role: 'assistant', content: `⚠️ ${e.message}` }]); } finally { setBusy(false); }
  };
  useEffect(() => { const f = (e: Event) => ask((e as CustomEvent).detail); addEventListener('aspect-ai-ask', f); return () => removeEventListener('aspect-ai-ask', f); });
  const decide = async (mi: number, p: Pending, d: 'confirm' | 'cancel') => {
    try { await api(`/ai/actions/${p.id}/${d}`, { method: 'POST' }); p.state = d === 'confirm' ? 'confirmed' : 'cancelled'; qc.invalidateQueries(); }
    catch (e: any) { p.state = 'error'; p.msg = e.message; }
    setMsgs(h => h.map((m, i) => i === mi ? { ...m } : m));
  };
  return <aside className={`drawer ${open ? 'open' : ''}`} aria-label="עוזר AI">
    <div className="dh"><b style={{ fontSize: 16 }}>✦ Aspect AI Assistant</b><span className="sp" /><button className="btn sm" onClick={() => setMsgs([])}>שיחה חדשה</button><button className="btn sm" onClick={onClose}>✕</button></div>
    <div className="msgs" ref={box}>
      {!msgs.length && <div className="msg a"><p>שלום {me?.name.split(' ')[0]}! אני עונה מנתוני המערכת בהרשאות שלך. פעולות שמשנות נתונים יבוצעו רק אחרי אישורך.</p></div>}
      {msgs.map((m, i) => <div key={i} style={{ display: 'contents' }}>
        <div className={`msg ${m.role === 'user' ? 'u' : 'a'}`}>{m.role === 'user' ? m.content : <Markdown text={m.content} />}</div>
        {m.pending?.map(p => <div key={p.id} className="confirm">
          <b>✦ ממתין לאישורך</b><dl className="kv" style={{ margin: '8px 0' }}>{Object.entries(p.preview).map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>
          {!p.state ? <div className="row"><button className="btn pri sm" onClick={() => decide(i, p, 'confirm')}>אישור וביצוע</button><button className="btn sm" onClick={() => decide(i, p, 'cancel')}>ביטול</button></div>
            : <span className={p.state === 'confirmed' ? 'good' : p.state === 'error' ? 'bad' : 'note'}>{p.state === 'confirmed' ? '✓ בוצע' : p.state === 'cancelled' ? 'בוטל' : p.msg}</span>}
        </div>)}
        {m.tools?.length ? <div className="msg t">🔎 {[...new Set(m.tools)].join(' · ')}</div> : null}
      </div>)}
      {busy && <div className="msg a"><p className="note">חושב…</p></div>}
    </div>
    <div className="sugg">{(SUGG[me?.role ?? 'emp'] ?? SUGG.emp).map(s => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>
    <form className="ain" onSubmit={e => { e.preventDefault(); ask(input); setInput(''); }}>
      <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input); setInput(''); } }} placeholder="שאל על נתוני החברה או בקש פעולה…" rows={1} />
      <button className="btn pri" type="submit" disabled={busy}>שלח</button>
    </form>
  </aside>;
}
