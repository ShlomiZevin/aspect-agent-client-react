/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, API_URL, BASE, getToken, setToken } from '../api';
import { useAuth } from '../auth';
import { Markdown } from './Markdown';

type Pending = { id: string; tool: string; preview: Record<string, unknown>; state?: 'confirmed' | 'cancelled' | 'error'; msg?: string };
type Msg = { role: 'user' | 'assistant'; content: string; tools?: string[]; pending?: Pending[]; live?: boolean };
const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const prevMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${HE_MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const SUGG: Record<string, string[]> = {
  ceo: ['מה דורש את תשומת לבי היום?', 'אילו פרויקטים חורגים מתקציב השעות?', 'מה הרווחיות של כל לקוח?', 'אילו עובדים בעומס יתר?', 'מי עדיין לא השלים דיווח שעות?', 'אילו התחייבויות ללקוחות צפויות בשבוע הקרוב?'],
  dept: ['מה מצב הפרויקטים?', 'אילו משימות באיחור?', 'אילו עובדים בעומס יתר?', 'הכן סדר יום לישיבת הנהלה'],
  pm: ['מה מצב הפרויקטים שלי?', 'אילו משימות ממתינות לתשובת לקוח?', 'אילו עובדים בעומס יתר?'],
  emp: ['מה המשימות שלי להיום?', 'דווח שעתיים על המשימה הראשונה שלי', 'מה הסטטוס של דיווח השעות שלי?', 'הכן לי רשימת משימות לשבוע'],
  finance: ['מה הרווחיות של כל לקוח?', 'כמה שעות לא חויבו החודש?', 'אילו לקוחות חורגים מבנק השעות?', `דוח שעות לחיוב ל${prevMonth()}`],
  sales: ['אילו הזדמנויות תקועות?', 'מה תחזית המכירות?', 'אילו לקוחות קיימים מתאימים ל-Upsell?', 'איזה ליד לתעדף השבוע?'],
};
/** What a write tool will do, for the confirm card. */
const ACTION_HE: Record<string, string> = { create_task: 'יצירת משימה', update_task: 'עדכון משימה', log_time: 'דיווח שעות', create_lead: 'יצירת ליד' };

/** Chat with the server-side agent, streamed (SSE): the answer and the tools it reads appear live.
 *  Write actions arrive as pending cards the user confirms or cancels. "שיחה חדשה" stops a running answer. */
export function Assistant({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useAuth(); const qc = useQueryClient();
  const [msgs, setMsgs] = useState<Msg[]>([]); const [busy, setBusy] = useState(false); const [input, setInput] = useState('');
  const box = useRef<HTMLDivElement>(null); const run = useRef<AbortController | null>(null);
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight); }, [msgs, busy]);
  useEffect(() => () => run.current?.abort(), []);
  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    const history = [...msgs, { role: 'user' as const, content: q }];
    const ctrl = new AbortController(); run.current = ctrl;
    setMsgs([...history, { role: 'assistant', content: '', tools: [], pending: [], live: true }]); setBusy(true);
    // Only this run may touch the live message: after "שיחה חדשה" a late event never lands in the new chat.
    const upd = (f: (m: Msg) => Msg) => { if (run.current !== ctrl) return; setMsgs(h => { const i = h.length - 1; return h[i]?.live ? [...h.slice(0, i), f(h[i])] : h; }); };
    const on = (ev: any) => {
      if (ev.type === 'text') upd(m => ({ ...m, content: m.content + ev.delta }));
      else if (ev.type === 'clear') upd(m => ({ ...m, content: '' }));
      else if (ev.type === 'tool') upd(m => ({ ...m, tools: [...(m.tools ?? []), ev.name] }));
      else if (ev.type === 'pending') upd(m => ({ ...m, pending: [...(m.pending ?? []), ev.action] }));
      else if (ev.type === 'done') upd(m => ({ ...m, content: ev.reply, tools: ev.toolsUsed, pending: ev.pendingActions, live: false }));
      else if (ev.type === 'error') upd(m => ({ ...m, content: `⚠️ ${ev.error}`, live: false }));
    };
    try {
      const t = getToken();
      const r = await fetch(API_URL + '/ai/chat/stream', { method: 'POST', signal: ctrl.signal, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify({ messages: history.map(m => ({ role: m.role, content: m.content || '…' })) }) });
      if (r.status === 401) { setToken(null); location.assign(BASE); return; }
      if (!r.ok || !r.body) { const d = await r.json().catch(() => null); throw new Error(d?.error || r.statusText); }
      const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); let k;
        while ((k = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, k); buf = buf.slice(k + 2); for (const line of chunk.split('\n')) if (line.startsWith('data: ')) on(JSON.parse(line.slice(6))); }
      }
      upd(m => ({ ...m, content: m.content || '⚠️ החיבור נותק לפני שהתשובה הסתיימה', live: false }));
    } catch (e: any) { if (e?.name !== 'AbortError') upd(m => ({ ...m, content: `⚠️ ${e.message}`, live: false })); }
    finally { if (run.current === ctrl) { run.current = null; setBusy(false); } }
  };
  const reset = () => { run.current?.abort(); run.current = null; setBusy(false); setMsgs([]); };
  useEffect(() => { const f = (e: Event) => ask((e as CustomEvent).detail); addEventListener('aspect-ai-ask', f); return () => removeEventListener('aspect-ai-ask', f); });
  const decide = async (mi: number, p: Pending, d: 'confirm' | 'cancel') => {
    try { await api(`/ai/actions/${p.id}/${d}`, { method: 'POST' }); p.state = d === 'confirm' ? 'confirmed' : 'cancelled'; qc.invalidateQueries(); }
    catch (e: any) { p.state = 'error'; p.msg = e.message; }
    setMsgs(h => h.map((m, i) => i === mi ? { ...m } : m));
  };
  return <aside className={`drawer ${open ? 'open' : ''}`} aria-label="עוזר AI">
    <div className="dh"><b style={{ fontSize: 16 }}>✦ Aspect AI Assistant</b><span className="sp" /><button className="btn sm" onClick={reset}>שיחה חדשה</button><button className="btn sm" onClick={onClose}>✕</button></div>
    <div className="msgs" ref={box}>
      {!msgs.length && <div className="msg a"><p>שלום {me?.name.split(' ')[0]}! אני עונה מנתוני המערכת בהרשאות שלך. פעולות שמשנות נתונים יבוצעו רק אחרי אישורך.</p></div>}
      {msgs.map((m, i) => <div key={i} style={{ display: 'contents' }}>
        <div className={`msg ${m.role === 'user' ? 'u' : 'a'}`}>{m.role === 'user' ? m.content : m.live && !m.content ? <p className="note">חושב…</p> : <Markdown text={m.content} />}</div>
        {m.pending?.map(p => <div key={p.id} className="confirm">
          <b>✦ העוזר מבקש לבצע: {ACTION_HE[p.tool] ?? p.tool}</b><dl className="kv" style={{ margin: '8px 0' }}>{Object.entries(p.preview).map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>
          {!p.state ? (m.live ? <span className="note">ממתין לסיום התשובה…</span> : <div className="row"><button className="btn pri sm" onClick={() => decide(i, p, 'confirm')}>אישור וביצוע</button><button className="btn sm" onClick={() => decide(i, p, 'cancel')}>ביטול</button></div>)
            : <span className={p.state === 'confirmed' ? 'good' : p.state === 'error' ? 'bad' : 'note'}>{p.state === 'confirmed' ? '✓ בוצע' : p.state === 'cancelled' ? 'בוטל' : p.msg}</span>}
        </div>)}
        {m.tools?.length ? <div className="msg t">🔎 {[...new Set(m.tools)].join(' · ')}</div> : null}
      </div>)}
    </div>
    <div className="sugg">{(SUGG[me?.role ?? 'emp'] ?? SUGG.emp).map(s => <button key={s} onClick={() => ask(s)}>{s}</button>)}</div>
    <form className="ain" onSubmit={e => { e.preventDefault(); ask(input); setInput(''); }}>
      <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input); setInput(''); } }} placeholder="שאל על נתוני החברה או בקש פעולה…" rows={1} />
      <button className="btn pri" type="submit" disabled={busy}>שלח</button>
    </form>
  </aside>;
}
