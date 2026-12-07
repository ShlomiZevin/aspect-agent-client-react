/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useParams, Link } from '../router';
import { api } from '../api';
import { useApi, useAction, useAi } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Kpi, Tag, Bar, HBars, Loading, ErrorBox, TaskTable } from '../components/ui';
import { PROJECT_STATUSES, PROJECT_TYPES, money, hrs, pct, date, month, todayIso, addDays } from '../format';
import { TaskModal, useLookups } from './Tasks';

export function Projects() {
  const { data, isLoading, error } = useApi<any[]>('/projects'); const nav = useNavigate(); const { can, me } = useAuth();
  const [view, setView] = useState<'list' | 'kanban' | 'gantt'>('list'); const [creating, setCreating] = useState(false);
  const move = useAction(({ id, status }: { id: string; status: string }) => api(`/projects/${id}`, { method: 'PATCH', body: { status } }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const list = data!; const fin = can('finance.read');
  return <><div className="row"><div><h1>פרויקטים</h1><p className="sub">{list.filter(p => p.risks.length).length} בסיכון מתוך {list.length}</p></div><span className="sp" />{(can('ops.write.all') || me?.role === 'pm') && <button className="btn pri" onClick={() => setCreating(true)}>+ פרויקט</button>}</div>
    <div className="tabs">{[['list', 'רשימה'], ['kanban', 'Kanban'], ['gantt', 'Gantt']].map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k as any)}>{l}</button>)}</div>
    {view === 'list' && <div className="card scroll"><table className="stack"><thead><tr><th>פרויקט</th><th>לקוח</th><th>מנהל</th><th>סטטוס</th><th>התקדמות</th><th>יעד</th><th className="n">שעות / תקציב</th>{fin && <th className="n">רווחיות</th>}<th>סיכון</th></tr></thead><tbody>
      {list.map(p => <tr key={p.id} className="click" onClick={() => nav(`/projects/${p.id}`)}><td><b>{p.name}</b></td><td>{p.customer}</td><td>{p.pm}</td><td><Tag s={p.status} /></td><td><Bar v={p.progress / 100} /><span className="note">{p.progress}%</span></td><td>{date(p.endDate)}</td><td className={`n ${p.hoursBudget && p.hours > p.hoursBudget ? 'bad' : ''}`}>{hrs(p.hours)} / {p.hoursBudget ?? '—'}</td>{fin && <td className="n">{pct(p.profit?.margin)}</td>}<td>{p.risks.length ? <span className="tag r" title={p.risks.join(' · ')}>{p.risks.length} סיכונים</span> : <Tag s="תקין" cls="g" />}</td></tr>)}
    </tbody></table></div>}
    {view === 'kanban' && <div className="kan">{PROJECT_STATUSES.filter(s => s !== 'בוטל').map(s => <div key={s} className="lane" onDragOver={e => e.preventDefault()} onDrop={e => move.mutate({ id: e.dataTransfer.getData('text'), status: s })}><h3>{s}</h3>
      {list.filter(p => p.status === s).map(p => <div key={p.id} className="kc" draggable onDragStart={e => e.dataTransfer.setData('text', p.id)} onClick={() => nav(`/projects/${p.id}`)}><b>{p.name}</b><div className="m">{p.customer} · {p.progress}%</div></div>)}</div>)}</div>}
    {view === 'gantt' && <div className="card scroll"><Gantt list={list} onOpen={id => nav(`/projects/${id}`)} /></div>}
    {creating && <ProjectModal p={{}} onClose={() => setCreating(false)} />}</>;
}

function Gantt({ list, onOpen }: { list: any[]; onOpen: (id: string) => void }) {
  if (!list.length) return null;
  const start = list.reduce((a, p) => (p.startDate && p.startDate < a ? p.startDate : a), list[0].startDate ?? todayIso()).slice(0, 7) + '-01';
  const end = list.reduce((a, p) => (p.endDate && p.endDate > a ? p.endDate : a), todayIso());
  const span = Math.max(30, (Date.parse(end) - Date.parse(start)) / 864e5 + 15);
  const x = (d: string) => Math.max(0, Math.min(100, (Date.parse(d) - Date.parse(start)) / 864e5 / span * 100));
  const months: string[] = []; for (let d = start; d <= addDays(start, span); ) { months.push(d); const [y, m] = d.split('-').map(Number); d = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`; }
  return <div className="gantt" style={{ minWidth: 760 }}><div className="gh"><div /><div className="gt">{months.filter((_, i) => months.length <= 10 || i % 2 === 0).map(m => <span key={m} style={{ right: `${x(m)}%` }}>{month(m.slice(0, 7))}</span>)}</div></div>
    {list.map(p => <div key={p.id} className="gr" style={{ cursor: 'pointer' }} onClick={() => onOpen(p.id)}><div className="gl"><b>{p.name}</b></div><div className="gt"><div className="gtoday" style={{ right: `${x(todayIso())}%` }} />
      <div className="gb" style={{ right: `${x(p.startDate ?? todayIso())}%`, width: `${Math.max(1, x(p.endDate ?? todayIso()) - x(p.startDate ?? todayIso()))}%`, background: p.risks.length ? '#e8a0a0' : undefined }}><i style={{ width: `${p.progress}%` }} /></div>
      {p.milestones.map((m: any) => <span key={m.id} className={`gm ${m.done ? 'd' : ''}`} style={{ right: `${x(m.dueDate)}%` }} title={`${m.name} ${date(m.dueDate)}`} />)}</div></div>)}
    <p className="note">פס כהה: התקדמות · ◆ אבן דרך · קו אדום: היום</p></div>;
}

function ProjectModal({ p, onClose }: { p: any; onClose: () => void }) {
  const lookups = useLookups(); const { can } = useAuth();
  const [v, setV] = useState<any>({ status: 'בתכנון', type: PROJECT_TYPES[0], progress: 0, startDate: todayIso(), endDate: addDays(todayIso(), 90), ...p });
  const save = useAction(() => { const body: any = { name: v.name, customerId: v.customerId, type: v.type, pmId: v.pmId || null, status: v.status, progress: Number(v.progress), startDate: v.startDate, endDate: v.endDate, hoursBudget: v.hoursBudget ? Number(v.hoursBudget) : null }; if (can('finance.read') || can('ops.write.all')) Object.assign(body, { price: v.price ? Number(v.price) : null }); return p.id ? api(`/projects/${p.id}`, { method: 'PATCH', body }) : api('/projects', { method: 'POST', body }); }, onClose);
  const inp = (k: string, type = 'text') => <input type={type} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} />;
  return <Modal title={p.id ? 'עריכת פרויקט' : 'פרויקט חדש'} onClose={onClose} footer={<button className="btn pri" disabled={!v.name || !v.customerId} onClick={() => save.mutate(undefined)}>שמירה</button>}>
    <div className="fx"><Field label="שם *" wide>{inp('name')}</Field>
      <Field label="לקוח *"><select value={v.customerId ?? ''} onChange={e => setV({ ...v, customerId: e.target.value })}><option value="">—</option>{lookups.customers.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></Field>
      <Field label="סוג"><select value={v.type} onChange={e => setV({ ...v, type: e.target.value })}>{PROJECT_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
      <Field label="מנהל פרויקט"><select value={v.pmId ?? ''} onChange={e => setV({ ...v, pmId: e.target.value })}><option value="">—</option>{lookups.employees.map(e => <option key={e[0]} value={e[0]}>{e[1]}</option>)}</select></Field>
      <Field label="סטטוס"><select value={v.status} onChange={e => setV({ ...v, status: e.target.value })}>{PROJECT_STATUSES.map(t => <option key={t}>{t}</option>)}</select><div className="note">רוצה למחוק פרויקט? בוחרים כאן "בוטל" ושומרים.</div></Field>
      <Field label="התחלה">{inp('startDate', 'date')}</Field><Field label="יעד">{inp('endDate', 'date')}</Field><Field label="התקדמות %">{inp('progress', 'number')}</Field><Field label="תקציב שעות">{inp('hoursBudget', 'number')}</Field>
      {(can('finance.read') || can('ops.write.all')) && <Field label="מחיר (₪)">{inp('price', 'number')}</Field>}</div></Modal>;
}

export function ProjectPage() {
  const { id } = useParams(); const { data: d, isLoading, error } = useApi<any>(`/projects/${id}`); const { openAi } = useAi();
  const [task, setTask] = useState<string | null | 'new'>(null); const [edit, setEdit] = useState(false); const [ms, setMs] = useState({ name: '', dueDate: '' });
  const toggle = useAction((m: any) => api(`/milestones/${m.id}`, { method: 'PATCH', body: { done: !m.done } }));
  const addMs = useAction(() => api(`/projects/${id}/milestones`, { method: 'POST', body: ms }), () => setMs({ name: '', dueDate: '' }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const p = d.project;
  return <><p className="note"><Link to="/projects">פרויקטים</Link> › <Link to={`/customers/${p.customerId}`}>{d.customer}</Link></p>
    <div className="row"><div><h1>{p.name}</h1><p className="sub">{p.type} · <Tag s={p.status} /> · {date(p.startDate)} – {date(p.endDate)}</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi(`הכן סיכום סטטוס לפרויקט "${p.name}" עם סיכונים והמלצות.`)}>✦ סיכום סטטוס</button>{d.canEdit && <button className="btn" onClick={() => setEdit(true)}>עריכה</button>}<button className="btn pri" onClick={() => setTask('new')}>+ משימה</button></div>
    <div className="kpis"><Kpi hero label="התקדמות" value={`${p.progress}%`} /><Kpi label="שעות בפועל" value={hrs(d.hours)} note={p.hoursBudget ? `מתוך ${p.hoursBudget}` : ''} />{d.profit && <><Kpi label="הכנסות" value={money(d.profit.revenue)} /><Kpi label="רווח גולמי" value={money(d.profit.grossProfit)} note={`שיעור ${pct(d.profit.margin)}`} /></>}</div>
    <div className="grid g3">
      <div className="card"><h2>אבני דרך</h2><ul className="list">{p.milestones.map((m: any) => <li key={m.id}><label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={m.done} disabled={!d.canEdit} onChange={() => toggle.mutate(m)} /> {m.name}</label><Tag s={date(m.dueDate)} cls={m.done ? 'g' : ''} /></li>)}</ul>
        {d.canEdit && <div className="row"><input placeholder="אבן דרך" value={ms.name} onChange={e => setMs({ ...ms, name: e.target.value })} /><input type="date" value={ms.dueDate} onChange={e => setMs({ ...ms, dueDate: e.target.value })} /><button className="btn sm" disabled={!ms.name || !ms.dueDate} onClick={() => addMs.mutate(undefined)}>+</button></div>}</div>
      <div className="card"><h2>סיכונים</h2>{[...d.risks, ...p.risks].map((r: string) => <div key={r} className="insight r">{r}</div>)}</div>
      <div className="card"><h2>שעות לפי עובד</h2><HBars rows={d.hoursByEmployee.map((x: any) => ({ label: x.name, v: x.hours }))} /></div></div>
    <div className="card" style={{ marginTop: 14 }}><h2>משימות</h2><TaskTable rows={d.tasks} onOpen={setTask} noCustomer /></div>
    {task && <TaskModal id={task === 'new' ? null : task} defaults={{ projectId: p.id, customerId: p.customerId }} onClose={() => setTask(null)} />}
    {edit && <ProjectModal p={{ ...p }} onClose={() => setEdit(false)} />}</>;
}
