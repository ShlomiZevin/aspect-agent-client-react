/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useParams, Link } from '../router';
import { api } from '../api';
import { useApi, useAction, useAi } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Kpi, Tag, Bar, HBars, Loading, ErrorBox, TaskTable, Empty } from '../components/ui';
import { PROJECT_STATUSES, PROJECT_TYPES, money, hrs, pct, date, month, todayIso, addDays } from '../format';
import { TaskModal, useLookups } from './Tasks';

const CLOSED = ['הושלם', 'בוטל', 'מוקפא'];

export function Projects() {
  const { data, isLoading, error } = useApi<any[]>('/projects'); const nav = useNavigate(); const { can, me } = useAuth();
  const [view, setView] = useState<'list' | 'kanban' | 'gantt' | 'ms' | 'plan'>('list'); const [creating, setCreating] = useState(false);
  const move = useAction(({ id, status }: { id: string; status: string }) => api(`/projects/${id}`, { method: 'PATCH', body: { status } }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const list = data!; const fin = can('finance.read'); const today = todayIso(), soon = addDays(today, 14);
  const ms = list.flatMap(p => (p.milestones ?? []).map((m: any) => ({ ...m, p }))).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));
  return <><div className="row"><div><h1>פרויקטים</h1><p className="sub">{list.filter(p => !CLOSED.includes(p.status)).length} פעילים · {list.filter(p => p.risks.length).length} בסיכון</p></div><span className="sp" />{(can('ops.write.all') || me?.role === 'pm') && <button className="btn pri" onClick={() => setCreating(true)}>+ פרויקט</button>}</div>
    <div className="tabs">{[['list', 'רשימה'], ['kanban', 'Kanban'], ['gantt', 'Gantt'], ['ms', 'אבני דרך'], ['plan', 'תכנון מול ביצוע']].map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k as any)}>{l}</button>)}</div>
    {view === 'list' && <div className="card scroll"><table className="stack"><thead><tr><th>פרויקט</th><th>לקוח</th><th>סוג</th><th>מנהל</th><th>סטטוס</th><th>התקדמות</th><th>יעד</th><th className="n">שעות / תקציב</th>{fin && <><th className="n">מחיר</th><th className="n">רווחיות</th></>}<th>סיכון</th></tr></thead><tbody>
      {list.map(p => <tr key={p.id} className="click" onClick={() => nav(`/projects/${p.id}`)}><td data-l="פרויקט"><b>{p.name}</b></td><td data-l="לקוח">{p.customer}</td><td data-l="סוג">{p.type}</td><td data-l="מנהל">{p.pm}</td><td data-l="סטטוס"><Tag s={p.status} /></td><td data-l="התקדמות"><Bar v={p.progress / 100} /><span className="note">{p.progress}%</span></td><td data-l="יעד">{date(p.endDate)}</td><td data-l="שעות / תקציב" className={`n ${p.hoursBudget && p.hours > p.hoursBudget ? 'bad' : ''}`}>{hrs(p.hours)} / {p.hoursBudget ?? '—'}</td>{fin && <><td data-l="מחיר" className="n">{p.price ? money(p.price) : '—'}</td><td data-l="רווחיות" className="n">{pct(p.profit?.margin)}</td></>}<td data-l="סיכון">{p.risks.length ? <span className="tag r" title={p.risks.join(' · ')}>{p.risks.length} סיכונים</span> : <Tag s="תקין" cls="g" />}</td></tr>)}
    </tbody></table></div>}
    {view === 'kanban' && <div className="kan">{PROJECT_STATUSES.filter(s => s !== 'בוטל').map(s => { const ps = list.filter(p => p.status === s); return <div key={s} className="lane" onDragOver={e => e.preventDefault()} onDrop={e => move.mutate({ id: e.dataTransfer.getData('text'), status: s })}><h3>{s}<span className="note">{ps.length}</span></h3>
      {ps.map(p => <div key={p.id} className="kc" draggable onDragStart={e => e.dataTransfer.setData('text', p.id)} onClick={() => nav(`/projects/${p.id}`)}><b>{p.name}</b><div className="m">{p.customer} · {p.progress}%</div><Bar v={p.progress / 100} /></div>)}</div>; })}</div>}
    {view === 'gantt' && <div className="card scroll"><Gantt list={list} onOpen={id => nav(`/projects/${id}`)} /></div>}
    {view === 'ms' && (ms.length ? <div className="card scroll"><table className="stack"><thead><tr><th>תאריך</th><th>אבן דרך</th><th>פרויקט</th><th>לקוח</th><th>מצב</th></tr></thead><tbody>
      {ms.map(m => <tr key={m.id} className="click" onClick={() => nav(`/projects/${m.p.id}`)}><td data-l="תאריך" style={{ whiteSpace: 'nowrap' }}>{date(m.dueDate)}</td><td data-l="אבן דרך"><b>{m.name}</b></td><td data-l="פרויקט">{m.p.name}</td><td data-l="לקוח">{m.p.customer}</td>
        <td data-l="מצב">{m.done ? <Tag s="הושלם" cls="g" /> : m.dueDate < today ? <Tag s="באיחור" cls="r" /> : m.dueDate <= soon ? <Tag s="קרוב" cls="a" /> : <Tag s="מתוכנן" cls="" />}</td></tr>)}
    </tbody></table></div> : <Empty>אין אבני דרך</Empty>)}
    {view === 'plan' && (list.some(p => p.hoursBudget) ? <div className="card scroll"><table className="stack"><thead><tr><th>פרויקט</th><th className="n">תקציב שעות</th><th className="n">בפועל</th><th className="n">יתרה</th><th>ניצול מול התקדמות</th><th className="n">משימות: הערכה</th><th className="n">משימות: בפועל</th></tr></thead><tbody>
      {list.filter(p => p.hoursBudget).map(p => { const u = p.hours / p.hoursBudget, left = p.hoursBudget - p.hours; return <tr key={p.id} className="click" onClick={() => nav(`/projects/${p.id}`)}><td data-l="פרויקט"><b>{p.name}</b></td><td data-l="תקציב שעות" className="n">{p.hoursBudget}</td><td data-l="בפועל" className="n">{hrs(p.hours)}</td><td data-l="יתרה" className={`n ${left < 0 ? 'bad' : ''}`}>{hrs(left)}</td>
        <td data-l="ניצול מול התקדמות"><Bar v={u} cls={u > p.progress / 100 + 0.15 ? 'r' : ''} /><span className="note">ניצול {pct(u)} · התקדמות {p.progress}%</span></td><td data-l="משימות: הערכה" className="n">{hrs(p.taskEstimate)}</td><td data-l="משימות: בפועל" className={`n ${p.taskActual > p.taskEstimate ? 'bad' : ''}`}>{hrs(p.taskActual)}</td></tr>; })}
    </tbody></table></div> : <Empty>אין פרויקטים עם תקציב שעות</Empty>)}
    {creating && <ProjectModal p={{}} onClose={() => setCreating(false)} />}</>;
}

export function Gantt({ list, onOpen }: { list: any[]; onOpen: (id: string) => void }) {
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
    <p className="note">פס כהה: התקדמות · ◆ אבן דרך · קו אדום: היום · פס ורדרד: פרויקט בסיכון</p></div>;
}

/** Team: pick from the list, remove with ✕ (no Ctrl-click). */
function TeamPicker({ value, opts, onChange }: { value: string[]; opts: [string, string][]; onChange: (v: string[]) => void }) {
  return <><select value="" onChange={e => e.target.value && onChange([...value, e.target.value])}><option value="">{value.length ? `${value.length} בצוות · הוספה…` : 'הוספה לצוות…'}</option>{opts.filter(o => !value.includes(o[0])).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
    {value.length > 0 && <span className="row" style={{ gap: 4 }}>{value.map(id => <span key={id} className="tag">{opts.find(o => o[0] === id)?.[1] ?? id} <button type="button" onClick={() => onChange(value.filter(x => x !== id))} aria-label="הסרה" style={{ all: 'unset', cursor: 'pointer', padding: '0 2px' }}>✕</button></span>)}</span>}</>;
}

function ProjectModal({ p, refs, onClose }: { p: any; refs?: { tasks: number; hours: number }; onClose: () => void }) {
  const lookups = useLookups(); const { can } = useAuth(); const nav = useNavigate(); const canBudget = can('finance.read') || can('ops.write.all');
  const [v, setV] = useState<any>({ status: 'בתכנון', type: PROJECT_TYPES[0], progress: 0, startDate: todayIso(), endDate: addDays(todayIso(), 90), ...p, team: p.team ?? [] });
  const [confirm, setConfirm] = useState(false);
  const save = useAction(() => {
    const body: any = { name: v.name, customerId: v.customerId, type: v.type, pmId: v.pmId || null, status: v.status, progress: Number(v.progress), startDate: v.startDate, endDate: v.endDate, description: v.description || null, team: v.team };
    const n = (k: string) => (v[k] === '' || v[k] == null ? null : Number(v[k]));
    // budgets: finance / ops; a PM may set the hours budget only on a new project (the server guards edits)
    if (canBudget || !p.id) body.hoursBudget = n('hoursBudget');
    if (canBudget) Object.assign(body, { price: n('price'), costBudget: n('costBudget') });
    return p.id ? api(`/projects/${p.id}`, { method: 'PATCH', body }) : api('/projects', { method: 'POST', body });
  }, onClose);
  const inp = (k: string, type = 'text', disabled = false) => <input type={type} value={v[k] ?? ''} disabled={disabled} onChange={e => setV({ ...v, [k]: e.target.value })} />;
  if (confirm) return <DeleteProject p={p} refs={refs} onClose={() => setConfirm(false)} onDeleted={() => { onClose(); nav('/projects'); }} />;
  return <Modal title={p.id ? 'עריכת פרויקט' : 'פרויקט חדש'} onClose={onClose} footer={<><button className="btn pri" disabled={!v.name || !v.customerId || save.isPending} onClick={() => save.mutate(undefined)}>שמירה</button>{p.id && can('ops.write.all') && <><span className="sp" /><button className="btn danger" onClick={() => setConfirm(true)}>מחיקה</button></>}</>}>
    <div className="fx"><Field label="שם *" wide>{inp('name')}</Field>
      <Field label="לקוח *"><select value={v.customerId ?? ''} onChange={e => setV({ ...v, customerId: e.target.value })}><option value="">—</option>{lookups.customers.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></Field>
      <Field label="סוג"><select value={v.type} onChange={e => setV({ ...v, type: e.target.value })}>{PROJECT_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
      <Field label="מנהל פרויקט"><select value={v.pmId ?? ''} onChange={e => setV({ ...v, pmId: e.target.value })}><option value="">—</option>{lookups.employees.map(e => <option key={e[0]} value={e[0]}>{e[1]}</option>)}</select></Field>
      <Field label="סטטוס"><select value={v.status} onChange={e => setV({ ...v, status: e.target.value })}>{PROJECT_STATUSES.map(t => <option key={t}>{t}</option>)}</select><div className="note">רוצה למחוק פרויקט? בוחרים כאן "בוטל" ושומרים.</div></Field>
      <Field label="התחלה">{inp('startDate', 'date')}</Field><Field label="יעד">{inp('endDate', 'date')}</Field><Field label="התקדמות %">{inp('progress', 'number')}</Field><Field label="תקציב שעות">{inp('hoursBudget', 'number', !!p.id && !canBudget)}</Field>
      {canBudget && <><Field label="מחיר (₪)">{inp('price', 'number')}</Field><Field label="תקציב כספי (₪)">{inp('costBudget', 'number')}</Field></>}
      <Field label="צוות" wide><TeamPicker value={v.team} opts={lookups.employees} onChange={team => setV({ ...v, team })} /></Field>
      <Field label="תיאור ותכולה" wide><textarea value={v.description ?? ''} onChange={e => setV({ ...v, description: e.target.value })} /></Field></div></Modal>;
}

/** Delete only a project with no hours and no tasks; otherwise offer "בוטל" (the server answers 409 the same way). */
function DeleteProject({ p, refs, onClose, onDeleted }: { p: any; refs?: { tasks: number; hours: number }; onClose: () => void; onDeleted: () => void }) {
  const used = !!refs && (refs.tasks > 0 || refs.hours > 0);
  const del = useAction(() => api(`/projects/${p.id}`, { method: 'DELETE' }), onDeleted);
  const cancel = useAction(() => api(`/projects/${p.id}`, { method: 'PATCH', body: { status: 'בוטל' } }), onClose);
  return <Modal title={`מחיקת פרויקט · ${p.name}`} onClose={onClose} footer={used
    ? <>{p.status !== 'בוטל' && <button className="btn pri" disabled={cancel.isPending} onClick={() => cancel.mutate(undefined)}>סימון "בוטל"</button>}<button className="btn" onClick={onClose}>חזרה</button></>
    : <><button className="btn danger" disabled={del.isPending} onClick={() => del.mutate(undefined)}>מחיקה</button><button className="btn" onClick={onClose}>חזרה</button></>}>
    {used ? <p>בפרויקט יש {refs!.tasks ? `${refs!.tasks} משימות` : ''}{refs!.tasks && refs!.hours ? ' ו-' : ''}{refs!.hours ? `${hrs(refs!.hours)} שעות דיווח` : ''}, ולכן אי אפשר למחוק אותו. במקום זה מסמנים "בוטל".</p> : <p>למחוק את הפרויקט {p.name} עם אבני הדרך שלו? אי אפשר לבטל.</p>}</Modal>;
}

export function ProjectPage() {
  const { id } = useParams(); const { data: d, isLoading, error } = useApi<any>(`/projects/${id}`); const { openAi } = useAi(); const { can } = useAuth(); const nav = useNavigate();
  const [task, setTask] = useState<string | null | 'new'>(null); const [edit, setEdit] = useState(false); const [ms, setMs] = useState({ name: '', dueDate: '' });
  const toggle = useAction((m: any) => api(`/milestones/${m.id}`, { method: 'PATCH', body: { done: !m.done } }));
  const addMs = useAction(() => api(`/projects/${id}/milestones`, { method: 'POST', body: ms }), () => setMs({ name: '', dueDate: '' }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const p = d.project, today = todayIso(); const open = d.tasks.filter((t: any) => t.status !== 'הושלמה');
  const tasks = [...d.tasks].sort((a: any, b: any) => +(a.status === 'הושלמה') - +(b.status === 'הושלמה'));
  return <><p className="note"><Link to="/projects">פרויקטים</Link> › <Link to={`/customers/${p.customerId}`}>{d.customer}</Link></p>
    <div className="row"><div><h1>{p.name}</h1><p className="sub">{p.type} · <Tag s={p.status} /> · מנהל: {d.pm ?? '—'} · {date(p.startDate)} – {date(p.endDate)}</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi(`הכן סיכום סטטוס לפרויקט "${p.name}" עם סיכונים והמלצות.`)}>✦ סיכום סטטוס</button>{d.canEdit && <button className="btn" onClick={() => setEdit(true)}>עריכה</button>}<button className="btn pri" onClick={() => setTask('new')}>+ משימה</button></div>
    <div className="kpis"><Kpi hero label="התקדמות" value={`${p.progress}%`} /><Kpi label="שעות בפועל" value={hrs(d.hours)} note={p.hoursBudget ? `מתוך ${p.hoursBudget} · יתרה ${hrs(p.hoursBudget - d.hours)}` : ''} />
      <Kpi label="משימות פתוחות" value={open.length} note={`${open.filter((t: any) => t.late).length} באיחור`} />
      {d.profit && <><Kpi label="הכנסות שהוכרו" value={money(d.profit.revenue)} note={p.price ? `מחיר ${money(p.price)}` : undefined} /><Kpi label="רווח גולמי" value={money(d.profit.grossProfit)} note={`שיעור ${pct(d.profit.margin)} · עלות ${money(d.profit.cost)}`} /></>}</div>
    <div className="grid g3">
      <div className="card"><h2>אבני דרך</h2><ul className="list">{p.milestones.map((m: any) => <li key={m.id}><label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={m.done} disabled={!d.canEdit} onChange={() => toggle.mutate(m)} /> {m.name}</label><Tag s={date(m.dueDate)} cls={m.done ? 'g' : m.dueDate < today ? 'r' : ''} /></li>)}</ul>
        {d.canEdit && <div className="row"><input placeholder="אבן דרך" value={ms.name} onChange={e => setMs({ ...ms, name: e.target.value })} /><input type="date" value={ms.dueDate} onChange={e => setMs({ ...ms, dueDate: e.target.value })} /><button className="btn sm" disabled={!ms.name || !ms.dueDate} onClick={() => addMs.mutate(undefined)}>+</button></div>}</div>
      <div className="card"><h2>סיכונים וחסמים</h2>{[...d.risks, ...p.risks].map((r: string) => <div key={r} className="insight r">{r}</div>)}{open.filter((t: any) => t.blockers).map((t: any) => <div key={t.id} className="insight a">⛔ {t.title}: {t.blockers}</div>)}
        {!d.risks.length && !p.risks.length && !open.some((t: any) => t.blockers) && <p className="note">לא זוהו סיכונים</p>}</div>
      <div className="card"><h2>צוות ושעות</h2><HBars rows={d.hoursByEmployee.map((x: any) => ({ label: x.name ?? '—', v: x.hours, onClick: can('people.read') ? () => nav(`/people/${x.id}`) : undefined }))} /><p className="note">צוות: {d.team.length ? d.team.map((x: any) => x.name).join(', ') : '—'}</p></div></div>
    <div className="card" style={{ marginTop: 14 }}><h2>משימות</h2><TaskTable rows={tasks} onOpen={setTask} noCustomer /></div>
    {task && <TaskModal id={task === 'new' ? null : task} defaults={{ projectId: p.id, customerId: p.customerId }} onClose={() => setTask(null)} />}
    {edit && <ProjectModal p={{ ...p }} refs={{ tasks: d.tasks.length, hours: d.hours }} onClose={() => setEdit(false)} />}</>;
}
