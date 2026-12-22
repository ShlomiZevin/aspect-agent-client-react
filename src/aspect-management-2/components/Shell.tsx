/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from '../router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth, type Permission } from '../auth';
import { Assistant } from './Assistant';

// A permission, or a list of them (any one is enough).
const NAV: (['sec', string] | [string, string, Permission | Permission[] | null])[] = [
  ['sec', 'ניהול'], ['/cockpit', 'דשבורד הנהלה', 'ops.read.all'], ['/my', 'הפורטל שלי', null], ['/my-ai', 'ה-AI שלי', 'ai'],
  ['sec', 'תפעול'], ['/customers', 'לקוחות', null], ['/projects', 'פרויקטים', null], ['/tasks', 'משימות', null], ['/time', 'דיווח שעות', 'report'], ['/report', 'מסך דיווח מהיר', 'report'], ['/people', 'עובדים ומשאבים', 'people.read'], ['/profit', 'רווחיות', 'finance.read'],
  ['sec', 'מכירות וצמיחה'], ['/leads', 'לידים', 'sales'], ['/pipeline', 'צבר הזדמנויות', 'sales'], ['/quotes', 'הצעות מחיר', ['sales', 'finance.read']],
  ['sec', 'מערכת'], ['/admin', 'הרשאות ומשתמשים', 'admin'], ['/settings', 'הגדרות', 'admin'], ['/audit', 'יומן פעולות', 'audit.read'],
];

export function Shell() {
  const { me, can, logout } = useAuth(); const nav = useNavigate();
  const [open, setOpen] = useState(false); const [ai, setAi] = useState(false); const [q, setQ] = useState('');
  const late = useQuery({ queryKey: ['tasks', 'late-count'], queryFn: () => api<any[]>('/tasks?view=late') });
  const search = useQuery({ queryKey: ['search', q], enabled: q.trim().length > 1, queryFn: async () => {
    const [c, p, t] = await Promise.all([api<any[]>('/customers'), api<any[]>('/projects'), api<any[]>(`/tasks?view=all&q=${encodeURIComponent(q)}`)]);
    return [...c.filter(x => x.name.includes(q)).map(x => ({ l: `לקוח · ${x.name}`, to: `/customers/${x.id}` })), ...p.filter(x => x.name.includes(q)).map(x => ({ l: `פרויקט · ${x.name}`, to: `/projects/${x.id}` })), ...t.slice(0, 8).map(x => ({ l: `משימה #${x.num} · ${x.title}`, to: `/tasks/${x.id}` }))].slice(0, 12);
  } });
  // Each visible item carries the section title that precedes it (only the first visible one in a section shows it).
  const items: { to: string; label: string; head: string | null }[] = [];
  let sec: string | null = null;
  for (const n of NAV) {
    if (n[0] === 'sec') { sec = n[1]; continue; }
    const [to, label, perm] = n as [string, string, Permission | Permission[] | null]; if (perm && !(Array.isArray(perm) ? perm.some(can) : can(perm))) continue;
    items.push({ to, label, head: sec }); sec = null;
  }
  return <div className="shell">
    <aside className={`side ${open ? 'open' : ''}`} onClick={() => setOpen(false)}>
      <div className="brand"><i>A</i>Aspect AI</div>
      <nav className="nav">{items.map(({ to, label, head }, i) => {
        return <div key={i}>{head && <small>{head}</small>}<NavLink to={to} className={({ isActive }) => isActive ? 'on' : ''}>{label}{to === '/cockpit' && late.data?.length ? <span className="cnt">{late.data.length}</span> : null}</NavLink></div>;
      })}</nav>
      <p className="note" style={{ padding: '14px 10px' }}>{me?.name} · <a href="#" onClick={e => { e.preventDefault(); logout(); }}>יציאה</a></p>
    </aside>
    <div>
      <header className="top">
        <button className="btn menu" onClick={() => setOpen(o => !o)} aria-label="תפריט">☰</button>
        <div className="search"><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="חיפוש לקוח, פרויקט, משימה…" />
          {q.trim().length > 1 && <div className="sres" style={{ display: 'block' }}>{(search.data ?? []).map(r => <a key={r.to} href={r.to} onClick={e => { e.preventDefault(); setQ(''); nav(r.to); }}>{r.l}</a>)}{search.data && !search.data.length && <a>אין תוצאות</a>}</div>}</div>
        {can('ai') && <button className="btn ai" onClick={() => setAi(a => !a)}>✦ עוזר AI</button>}
      </header>
      <main><Outlet context={{ openAi: (q?: string) => { setAi(true); if (q) window.dispatchEvent(new CustomEvent('aspect-ai-ask', { detail: q })); } }} /></main>
    </div>
    <Assistant open={ai} onClose={() => setAi(false)} />
  </div>;
}
