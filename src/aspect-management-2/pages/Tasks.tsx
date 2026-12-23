/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useParams } from '../router';
import { api, download } from '../api';
import { useApi, useAction, alertBox } from '../hooks';
import { Modal, Field, TaskTable, Loading, ErrorBox, Prio, Tag } from '../components/ui';
import { TASK_STATUSES, PRIORITIES, date, hrs, addDays, todayIso } from '../format';
import { TimeModal } from './Timesheet';

const VIEWS = [['open', 'הכל'], ['mine', 'המשימות שלי'], ['team', 'הצוות'], ['late', 'באיחור'], ['critical', 'קריטיות'], ['waiting_customer', 'ממתינות ללקוח'], ['waiting_management', 'ממתינות להנהלה'], ['unassigned', 'ללא אחראי'], ['stale', 'ללא עדכון'], ['done', 'הושלמו']];
const CATS = ['פיתוח', 'תמיכה', 'AI', 'BI', 'הטמעה', 'הדרכה', 'תחזוקה', 'ניהול', 'הנהלה', 'כספים', 'מכירות'];
const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const ACTIONS: Record<string, string> = { create: 'נוצרה', update: 'עדכון', status: 'שינוי סטטוס', transfer: 'העברת אחריות', delete: 'מחיקה', cancel: 'בוטלה' };

export function Tasks() {
  const { taskId } = useParams(); const nav = useNavigate();
  const [f, setF] = useState({ view: 'open', customerId: '', projectId: '', ownerId: '', priority: '', status: '', q: '' }); const [mode, setMode] = useState<'list' | 'kanban' | 'cal'>('list');
  const [creating, setCreating] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const { data, error, isLoading } = useApi<any[]>(`/tasks?${qs}`);
  const late = useApi<any[]>('/tasks?view=late');
  const doneLane = mode === 'kanban' && (f.view === 'open' || f.view === 'done');
  const done = useApi<any[]>(doneLane ? `/tasks?${new URLSearchParams(Object.entries({ ...f, view: 'done' }).filter(([, v]) => v) as [string, string][]).toString()}` : null);
  const lookups = useLookups();
  const move = useAction(({ id, status }: { id: string; status: string }) => api(`/tasks/${id}`, { method: 'PATCH', body: { status } }));
  const sel = (k: keyof typeof f, opts: [string, string][], blank: string) => <select value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value, ...(k === 'customerId' ? { projectId: '' } : {}) })}><option value="">{blank}</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  return <>
    <div className="row"><div><h1>משימות</h1><p className="sub">{data?.length ?? 0} משימות בתצוגה{late.data ? ` · ${late.data.length} באיחור` : ''}</p></div><span className="sp" /><button className="btn" onClick={() => download(`/export/tasks.csv?${qs}`, 'tasks.csv')}>ייצוא ל-Excel</button><button className="btn pri" onClick={() => setCreating(true)}>+ משימה חדשה</button></div>
    <div className="chips">{VIEWS.map(([k, l]) => <button key={k} className={f.view === k ? 'on' : ''} onClick={() => setF({ ...f, view: k })}>{l}</button>)}</div>
    <div className="filters"><input type="search" placeholder="חיפוש" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />
      {sel('customerId', lookups.customers, 'כל הלקוחות')}{sel('projectId', lookups.projects.filter(p => !f.customerId || p[2] === f.customerId).map(p => [p[0], p[1]] as [string, string]), 'כל הפרויקטים')}{sel('ownerId', lookups.employees, 'כל האחראים')}{sel('priority', PRIORITIES.map(p => [p, p]), 'כל העדיפויות')}{sel('status', TASK_STATUSES.map(p => [p, p]), 'כל הסטטוסים')}
      <span className="sp" /><div className="chips" style={{ margin: 0 }}><button className={mode === 'list' ? 'on' : ''} onClick={() => setMode('list')}>רשימה</button><button className={mode === 'kanban' ? 'on' : ''} onClick={() => setMode('kanban')}>Kanban</button><button className={mode === 'cal' ? 'on' : ''} onClick={() => setMode('cal')}>לוח שנה</button></div></div>
    {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : mode === 'list' ? <div className="card"><TaskTable rows={data!} onOpen={id => nav(`/tasks/${id}`)} /></div> : mode === 'cal' ? <Calendar rows={data!} onOpen={id => nav(`/tasks/${id}`)} /> :
      <div className="kan">{TASK_STATUSES.map(s => { const ts = s === 'הושלמה' && doneLane ? (done.data ?? []).slice(0, 12) : data!.filter(t => t.status === s); return <div key={s} className="lane" onDragOver={e => e.preventDefault()} onDrop={e => move.mutate({ id: e.dataTransfer.getData('text'), status: s })}>
        <h3>{s}<span className="note">{ts.length}</span></h3>{ts.map(t => <div key={t.id} className="kc" draggable onDragStart={e => e.dataTransfer.setData('text', t.id)} onClick={() => nav(`/tasks/${t.id}`)}><b>{t.title}</b><div className="m"><Prio p={t.priority} /> {t.owner} · <span className={t.late ? 'bad' : ''}>{date(t.dueDate)}</span></div>{t.customer && <div className="m">{t.customer}</div>}</div>)}</div>; })}</div>}
    {(taskId || creating) && <TaskModal id={taskId ?? null} onClose={() => { setCreating(false); if (taskId) nav('/tasks'); }} />}
  </>;
}

/** Month grid: each task on its due date, red when late. */
function Calendar({ rows, onOpen }: { rows: any[]; onOpen: (id: string) => void }) {
  const [mo, setMo] = useState(todayIso().slice(0, 7)); const [y, m] = mo.split('-').map(Number);
  const first = `${mo}-01`, offset = new Date(y, m - 1, 1).getDay(), dim = new Date(y, m, 0).getDate(), today = todayIso();
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMo(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const before = rows.filter(t => t.late && t.dueDate && t.dueDate < first).length;
  return <div className="card"><div className="row" style={{ marginBottom: 10 }}><button className="btn sm" onClick={() => shift(-1)}>→ חודש קודם</button><h2 style={{ margin: 0 }}>{new Date(y, m - 1, 1).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</h2><button className="btn sm" onClick={() => shift(1)}>חודש הבא ←</button>{mo !== today.slice(0, 7) && <button className="btn sm" onClick={() => setMo(today.slice(0, 7))}>היום</button>}</div>
    <div className="cal">{WEEKDAYS.map(d => <div key={d} className="hd">{d}</div>)}{Array.from({ length: offset }, (_, i) => <div key={`x${i}`} style={{ opacity: 0.3 }} />)}
      {Array.from({ length: dim }, (_, i) => { const ds = `${mo}-${String(i + 1).padStart(2, '0')}`; return <div key={ds} className={ds === today ? 'td' : ''}><b>{i + 1}</b>{rows.filter(t => t.dueDate === ds).map(t => <p key={t.id} className={t.late ? 'bad' : ''} title={t.title} onClick={() => onOpen(t.id)}>{t.title}</p>)}</div>; })}</div>
    {before > 0 && <p className="note bad" style={{ marginTop: 8 }}>{before} משימות עם יעד בחודשים קודמים (באיחור)</p>}</div>;
}

// eslint-disable-next-line react-refresh/only-export-components -- shared lookup hook, kept beside the page as in the original
export function useLookups() {
  const c = useApi<any[]>('/customers'), p = useApi<any[]>('/projects'), e = useApi<any[]>('/employees/names');
  return { customers: (c.data ?? []).map(x => [x.id, x.name] as [string, string]), projects: (p.data ?? []).map(x => [x.id, x.name, x.customerId] as [string, string, string]), employees: (e.data ?? []).map(x => [x.id, x.name] as [string, string]) };
}

/** Pick several: a list to add from, the chosen ones as tags with ✕. */
function Multi({ value, opts, labels, onChange }: { value: string[]; opts: [string, string][]; labels?: Map<string, string>; onChange: (v: string[]) => void }) {
  const label = (id: string) => labels?.get(id) ?? opts.find(o => o[0] === id)?.[1] ?? id;
  return <><select value="" onChange={e => e.target.value && onChange([...value, e.target.value])}><option value="">{value.length ? `${value.length} נבחרו · הוספה…` : 'בחירה…'}</option>{opts.filter(o => !value.includes(o[0])).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
    {value.length > 0 && <span className="row" style={{ gap: 4 }}>{value.map(id => <span key={id} className="tag">{label(id)} <button type="button" onClick={() => onChange(value.filter(x => x !== id))} aria-label="הסרה" style={{ all: 'unset', cursor: 'pointer', padding: '0 2px' }}>✕</button></span>)}</span>}</>;
}

/** Create / edit a task, with comments, time log and change history. */
export function TaskModal({ id, defaults = {}, onClose }: { id: string | null; defaults?: Record<string, unknown>; onClose: () => void }) {
  const { data, isLoading } = useApi<any>(id ? `/tasks/${id}` : null); const lookups = useLookups(); const all = useApi<any[]>('/tasks?view=all');
  const [form, setForm] = useState<any>(null); const [comment, setComment] = useState(''); const [logTime, setLogTime] = useState(false); const [sure, setSure] = useState(false);
  const t = data?.task;
  const v = form ?? (t ? { ...t, dependsOn: t.deps ?? [] } : { title: '', priority: 'רגילה', status: 'פתוחה', category: 'פיתוח', startDate: todayIso(), dueDate: addDays(todayIso(), 7), estimateHours: 4, billable: true, participants: [], dependsOn: [], ...defaults });
  const set = (k: string, val: unknown) => setForm({ ...v, [k]: val });
  const save = useAction(async () => {
    const body = { title: v.title, description: v.description, customerId: v.customerId || null, projectId: v.projectId || null, ownerId: v.ownerId || null, priority: v.priority, status: v.status, startDate: v.startDate || null, dueDate: v.dueDate || null, estimateHours: v.estimateHours === '' || v.estimateHours == null ? null : Number(v.estimateHours), percent: Number(v.percent || 0), blockers: v.blockers || null, billable: !!v.billable, deliverable: v.deliverable || null, category: v.category || undefined, participants: v.participants ?? [], dependsOn: v.dependsOn ?? [] };
    return id ? api(`/tasks/${id}`, { method: 'PATCH', body }) : api('/tasks', { method: 'POST', body });
  }, onClose);
  const del = useAction(async () => { const r = await api(`/tasks/${id}`, { method: 'DELETE' }); if (r.softDeleted) alertBox('יש שעות על המשימה, לכן היא סומנה כבוטלה ולא נמחקה'); return r; }, onClose);
  const addComment = useAction(() => api(`/tasks/${id}/comments`, { method: 'POST', body: { body: comment } }), () => setComment(''));
  if (id && isLoading) return <Modal title="משימה" onClose={onClose}><p className="empty">טוען…</p></Modal>;
  const inp = (k: string, type = 'text') => <input type={type} value={v[k] ?? ''} onChange={e => set(k, e.target.value)} />;
  const sel = (k: string, opts: [string, string][], blank?: string) => <select value={v[k] ?? ''} onChange={e => set(k, e.target.value)}>{blank !== undefined && <option value="">{blank}</option>}{opts.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>;
  const taskLabels = new Map((all.data ?? []).map(x => [x.id, `#${x.num} ${x.title}`] as [string, string]));
  const openTasks = (all.data ?? []).filter(x => x.id !== id && x.status !== 'הושלמה').map(x => [x.id, `#${x.num} ${x.title}`] as [string, string]);
  const hist = (h: any) => h.action === 'update' && h.after && Object.keys(h.after).join() === 'comment' ? 'תגובה' : `${ACTIONS[h.action] ?? h.action}${h.action === 'status' && h.after?.status ? `: ${h.after.status}` : ''}${h.action === 'transfer' && h.to ? ` ל${h.to}` : ''}`;
  if (sure) return <Modal title={`מחיקת משימה #${t.num}`} onClose={() => setSure(false)} footer={<><button className="btn danger" disabled={del.isPending} onClick={() => del.mutate(undefined)}>מחיקה</button><button className="btn" onClick={() => setSure(false)}>ביטול</button></>}>
    <p>למחוק את המשימה "{t.title}"?</p><p className="note">משימה שכבר דווחו עליה שעות לא נמחקת אלא מסומנת כבוטלה.</p></Modal>;
  return <Modal title={t ? `משימה #${t.num}` : 'משימה חדשה'} onClose={onClose} footer={<>{(!t || data.canEdit) && <button className="btn pri" onClick={() => save.mutate(undefined)} disabled={!v.title || save.isPending}>שמירה</button>}<button className="btn" onClick={onClose}>סגירה</button><span className="sp" />{t && data.canDelete && <button className="btn danger" onClick={() => setSure(true)}>מחיקה</button>}</>}>
    <div className="fx">
      <Field label="כותרת *" wide>{inp('title')}</Field>
      <Field label="תיאור" wide><textarea value={v.description ?? ''} onChange={e => set('description', e.target.value)} /></Field>
      <Field label="לקוח">{sel('customerId', lookups.customers, '—')}</Field>
      <Field label="פרויקט">{sel('projectId', lookups.projects.filter(p => !v.customerId || p[2] === v.customerId).map(p => [p[0], p[1]]), 'ללא')}</Field>
      <Field label="קטגוריה">{sel('category', (v.category && !CATS.includes(v.category) ? [...CATS, v.category] : CATS).map(c => [c, c]), '—')}</Field>
      <Field label="אחראי">{sel('ownerId', lookups.employees, 'ללא אחראי')}</Field>
      <Field label="עדיפות">{sel('priority', PRIORITIES.map(p => [p, p]))}</Field>
      <Field label="סטטוס">{sel('status', TASK_STATUSES.map(p => [p, p]))}</Field>
      <Field label="תאריך התחלה">{inp('startDate', 'date')}</Field>
      <Field label="תאריך יעד">{inp('dueDate', 'date')}</Field>
      <Field label="הערכת שעות">{inp('estimateHours', 'number')}</Field>
      <Field label="אחוז ביצוע">{inp('percent', 'number')}</Field>
      <Field label="משתתפים"><Multi value={v.participants ?? []} opts={lookups.employees.filter(e => e[0] !== v.ownerId)} labels={new Map(lookups.employees)} onChange={x => set('participants', x)} /></Field>
      <Field label="תלויה במשימות"><Multi value={v.dependsOn ?? []} opts={openTasks} labels={taskLabels} onChange={x => set('dependsOn', x)} /></Field>
      <Field label="חסמים" wide>{inp('blockers')}</Field>
      <Field label="תוצר נדרש" wide>{inp('deliverable')}</Field>
      <Field label="לחיוב לקוח"><select value={v.billable ? '1' : '0'} onChange={e => set('billable', e.target.value === '1')}><option value="1">כן</option><option value="0">לא</option></select></Field>
    </div>
    {t && <div className="grid g2">
      <div><h3>תגובות</h3><ul className="list">{data.comments.map((c: any) => <li key={c.id}><span>{c.body}<div className="note">{c.author ?? '—'}</div></span><span className="note">{date(c.createdAt)}</span></li>)}{!data.comments.length && <li className="note">אין תגובות</li>}</ul>
        <div className="row"><input value={comment} onChange={e => setComment(e.target.value)} placeholder="הוסף תגובה" style={{ flex: 1 }} /><button className="btn sm" disabled={!comment} onClick={() => addComment.mutate(undefined)}>הוספה</button></div></div>
      <div><h3>שעות: {hrs(t.actualHours)} מתוך {hrs(t.estimateHours)} {t.estimateHours && t.actualHours > t.estimateHours ? <Tag s="חריגה" cls="r" /> : null}</h3>
        <ul className="list">{data.time.slice(0, 6).map((e: any) => <li key={e.id}><span>{e.employee} · {e.description}</span><span className="note">{date(e.date)} · {hrs(e.hours)}</span></li>)}{!data.time.length && <li className="note">אין דיווחים</li>}</ul>
        <button className="btn sm" onClick={() => setLogTime(true)}>+ דיווח שעות למשימה</button>
        <h3 style={{ marginTop: 12 }}>היסטוריה</h3><ul className="list">{data.history.map((h: any) => <li key={h.id}><span>{hist(h)} {h.viaAi && <Tag s="AI" cls="b" />}</span><span className="note">{h.actor ?? '—'} · {date(h.at)}</span></li>)}{!data.history.length && <li className="note">נוצרה ב-{date(t.openedAt)} ע״י {t.creator ?? '—'}</li>}</ul></div>
    </div>}
    {logTime && <TimeModal initial={{ taskId: t.id, projectId: t.projectId, customerId: t.customerId, description: t.title, billable: t.billable, source: 'task' }} onClose={() => setLogTime(false)} />}
  </Modal>;
}
