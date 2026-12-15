/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useParams } from '../router';
import { api, download } from '../api';
import { useApi, useAction } from '../hooks';
import { Modal, Field, TaskTable, Loading, ErrorBox, Prio, Tag } from '../components/ui';
import { TASK_STATUSES, PRIORITIES, date, hrs, addDays, todayIso } from '../format';
import { TimeModal } from './Timesheet';

const VIEWS = [['open', 'הכל'], ['mine', 'המשימות שלי'], ['team', 'הצוות'], ['late', 'באיחור'], ['critical', 'קריטיות'], ['waiting_customer', 'ממתינות ללקוח'], ['waiting_management', 'ממתינות להנהלה'], ['unassigned', 'ללא אחראי'], ['stale', 'ללא עדכון'], ['done', 'הושלמו']];

export function Tasks() {
  const { taskId } = useParams(); const nav = useNavigate();
  const [f, setF] = useState({ view: 'open', customerId: '', projectId: '', ownerId: '', priority: '', q: '' }); const [mode, setMode] = useState<'list' | 'kanban'>('list');
  const [creating, setCreating] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const { data, error, isLoading } = useApi<any[]>(`/tasks?${qs}`);
  const lookups = useLookups();
  const move = useAction(({ id, status }: { id: string; status: string }) => api(`/tasks/${id}`, { method: 'PATCH', body: { status } }));
  const sel = (k: keyof typeof f, opts: [string, string][], blank: string) => <select value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })}><option value="">{blank}</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  return <>
    <div className="row"><div><h1>משימות</h1><p className="sub">{data?.length ?? 0} משימות בתצוגה</p></div><span className="sp" /><button className="btn" onClick={() => download('/export/tasks.csv', 'tasks.csv')}>ייצוא ל-Excel</button><button className="btn pri" onClick={() => setCreating(true)}>+ משימה חדשה</button></div>
    <div className="chips">{VIEWS.map(([k, l]) => <button key={k} className={f.view === k ? 'on' : ''} onClick={() => setF({ ...f, view: k })}>{l}</button>)}</div>
    <div className="filters"><input type="search" placeholder="חיפוש" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} />
      {sel('customerId', lookups.customers, 'כל הלקוחות')}{sel('projectId', lookups.projects.map(p => [p[0], p[1]] as [string, string]), 'כל הפרויקטים')}{sel('ownerId', lookups.employees, 'כל האחראים')}{sel('priority', PRIORITIES.map(p => [p, p]), 'כל העדיפויות')}
      <span className="sp" /><div className="chips" style={{ margin: 0 }}><button className={mode === 'list' ? 'on' : ''} onClick={() => setMode('list')}>רשימה</button><button className={mode === 'kanban' ? 'on' : ''} onClick={() => setMode('kanban')}>Kanban</button></div></div>
    {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : mode === 'list' ? <div className="card"><TaskTable rows={data!} onOpen={id => nav(`/tasks/${id}`)} /></div> :
      <div className="kan">{TASK_STATUSES.map(s => { const ts = data!.filter(t => t.status === s); return <div key={s} className="lane" onDragOver={e => e.preventDefault()} onDrop={e => move.mutate({ id: e.dataTransfer.getData('text'), status: s })}>
        <h3>{s}<span className="note">{ts.length}</span></h3>{ts.map(t => <div key={t.id} className="kc" draggable onDragStart={e => e.dataTransfer.setData('text', t.id)} onClick={() => nav(`/tasks/${t.id}`)}><b>{t.title}</b><div className="m"><Prio p={t.priority} /> {t.owner} · <span className={t.late ? 'bad' : ''}>{date(t.dueDate)}</span></div></div>)}</div>; })}</div>}
    {(taskId || creating) && <TaskModal id={taskId ?? null} onClose={() => { setCreating(false); if (taskId) nav('/tasks'); }} />}
  </>;
}

// eslint-disable-next-line react-refresh/only-export-components -- shared lookup hook, kept beside the page as in the original
export function useLookups() {
  const c = useApi<any[]>('/customers'), p = useApi<any[]>('/projects'), e = useApi<any[]>('/employees/names');
  return { customers: (c.data ?? []).map(x => [x.id, x.name] as [string, string]), projects: (p.data ?? []).map(x => [x.id, x.name, x.customerId] as [string, string, string]), employees: (e.data ?? []).map(x => [x.id, x.name] as [string, string]) };
}

/** Create / edit a task, with comments, time log and change history. */
export function TaskModal({ id, defaults = {}, onClose }: { id: string | null; defaults?: Record<string, unknown>; onClose: () => void }) {
  const { data, isLoading } = useApi<any>(id ? `/tasks/${id}` : null); const lookups = useLookups();
  const [form, setForm] = useState<any>(null); const [comment, setComment] = useState(''); const [logTime, setLogTime] = useState(false);
  const t = data?.task;
  const v = form ?? (t ? { ...t } : { title: '', priority: 'רגילה', status: 'פתוחה', dueDate: addDays(todayIso(), 7), estimateHours: 4, billable: true, ...defaults });
  const set = (k: string, val: unknown) => setForm({ ...v, [k]: val });
  const save = useAction(async () => {
    const body = { title: v.title, description: v.description, customerId: v.customerId || null, projectId: v.projectId || null, ownerId: v.ownerId || null, priority: v.priority, status: v.status, startDate: v.startDate || null, dueDate: v.dueDate || null, estimateHours: v.estimateHours === '' || v.estimateHours == null ? null : Number(v.estimateHours), percent: Number(v.percent || 0), blockers: v.blockers || null, billable: !!v.billable, deliverable: v.deliverable || null, category: v.category || undefined };
    return id ? api(`/tasks/${id}`, { method: 'PATCH', body }) : api('/tasks', { method: 'POST', body });
  }, onClose);
  const addComment = useAction(() => api(`/tasks/${id}/comments`, { method: 'POST', body: { body: comment } }), () => setComment(''));
  if (id && isLoading) return <Modal title="משימה" onClose={onClose}><p className="empty">טוען…</p></Modal>;
  const inp = (k: string, type = 'text') => <input type={type} value={v[k] ?? ''} onChange={e => set(k, type === 'number' ? e.target.value : e.target.value)} />;
  const sel = (k: string, opts: [string, string][], blank?: string) => <select value={v[k] ?? ''} onChange={e => set(k, e.target.value)}>{blank !== undefined && <option value="">{blank}</option>}{opts.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>;
  return <Modal title={t ? `משימה #${t.num}` : 'משימה חדשה'} onClose={onClose} footer={<>{(!t || data.canEdit) && <button className="btn pri" onClick={() => save.mutate(undefined)} disabled={!v.title || save.isPending}>שמירה</button>}<button className="btn" onClick={onClose}>סגירה</button></>}>
    <div className="fx">
      <Field label="כותרת *" wide>{inp('title')}</Field>
      <Field label="תיאור" wide><textarea value={v.description ?? ''} onChange={e => set('description', e.target.value)} /></Field>
      <Field label="לקוח">{sel('customerId', lookups.customers, '—')}</Field>
      <Field label="פרויקט">{sel('projectId', lookups.projects.filter(p => !v.customerId || p[2] === v.customerId).map(p => [p[0], p[1]]), 'ללא')}</Field>
      <Field label="אחראי">{sel('ownerId', lookups.employees, 'ללא אחראי')}</Field>
      <Field label="עדיפות">{sel('priority', PRIORITIES.map(p => [p, p]))}</Field>
      <Field label="סטטוס">{sel('status', TASK_STATUSES.map(p => [p, p]))}</Field>
      <Field label="תאריך יעד">{inp('dueDate', 'date')}</Field>
      <Field label="הערכת שעות">{inp('estimateHours', 'number')}</Field>
      <Field label="אחוז ביצוע">{inp('percent', 'number')}</Field>
      <Field label="חסמים" wide>{inp('blockers')}</Field>
      <Field label="תוצר נדרש" wide>{inp('deliverable')}</Field>
      <Field label="לחיוב לקוח"><select value={v.billable ? '1' : '0'} onChange={e => set('billable', e.target.value === '1')}><option value="1">כן</option><option value="0">לא</option></select></Field>
    </div>
    {t && <div className="grid g2">
      <div><h3>תגובות</h3><ul className="list">{data.comments.map((c: any) => <li key={c.id}><span>{c.body}</span><span className="note">{date(c.createdAt)}</span></li>)}</ul>
        <div className="row"><input value={comment} onChange={e => setComment(e.target.value)} placeholder="הוסף תגובה" style={{ flex: 1 }} /><button className="btn sm" disabled={!comment} onClick={() => addComment.mutate(undefined)}>הוספה</button></div></div>
      <div><h3>שעות: {hrs(t.actualHours)} / {hrs(t.estimateHours)}</h3><button className="btn sm" onClick={() => setLogTime(true)}>+ דיווח שעות למשימה</button>
        <h3 style={{ marginTop: 12 }}>היסטוריה</h3><ul className="list">{data.history.map((h: any) => <li key={h.id}><span>{h.action} {h.viaAi && <Tag s="AI" cls="b" />}</span><span className="note">{date(h.at)}</span></li>)}</ul></div>
    </div>}
    {logTime && <TimeModal initial={{ taskId: t.id, description: t.title, source: 'task' }} onClose={() => setLogTime(false)} />}
  </Modal>;
}
