/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useSearchParams } from '../router';
import { api, download } from '../api';
import { useApi, useAction } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Loading, ErrorBox, Kpi, Tag, Bar, Empty, TaskTable } from '../components/ui';
import { ACTIVITY_TYPES, addDays, date, hrs, pct, todayIso, month as fmonth } from '../format';
import { useLookups } from './Tasks';

const weekStart = (s: string) => { const [y, m, d] = s.split('-').map(Number); return addDays(s, -new Date(y, m - 1, d).getDay()); };

export function Timesheet() {
  const { can } = useAuth(); const [sp, setSp] = useSearchParams(); const tab = sp.get('tab') || 'mine';
  const tabs = [['mine', 'הדיווח שלי'], ...(can('time.approve') ? [['approve', 'אישור שעות'], ['controls', 'בקרה']] : []), ['report', 'דוחות'], ['banks', 'בנקי שעות']];
  return <><h1>דיווח שעות</h1><p className="sub">ידני, טיימר, מתוך משימה, שבועי, או בשפה טבעית דרך העוזר</p>
    <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setSp({ tab: k })}>{l}</button>)}</div>
    {tab === 'mine' && <MyWeek />}{tab === 'approve' && <Approvals />}{tab === 'controls' && <Controls />}{tab === 'report' && <Report />}{tab === 'banks' && <Banks />}</>;
}

function MyWeek() {
  const [ws, setWs] = useState(weekStart(todayIso())); const days = [0, 1, 2, 3, 4, 5].map(i => addDays(ws, i));
  const { data, isLoading } = useApi<any[]>(`/time?employeeId=me&from=${ws}&to=${addDays(ws, 6)}`); const [edit, setEdit] = useState<any>(null);
  if (isLoading) return <Loading />;
  const rows = new Map<string, any[]>(); (data ?? []).forEach(e => { const k = e.taskId ?? e.description; rows.set(k, [...(rows.get(k) ?? []), e]); });
  const total = (data ?? []).reduce((t, e) => t + e.hours, 0);
  return <><div className="row" style={{ marginBottom: 10 }}><button className="btn sm" onClick={() => setWs(addDays(ws, -7))}>→ שבוע קודם</button><b>{date(ws)} – {date(addDays(ws, 5))}</b><button className="btn sm" onClick={() => setWs(addDays(ws, 7))}>שבוע הבא ←</button><span className="sp" /><span>סה״כ <b>{hrs(total)}</b></span><button className="btn pri" onClick={() => setEdit({})}>+ דיווח</button></div>
    <div className="card scroll"><table><thead><tr><th>משימה / פעילות</th>{days.map(d => <th key={d} className="n">{date(d)}</th>)}<th className="n">סה״כ</th></tr></thead><tbody>
      {[...rows].map(([k, es]) => <tr key={k}><td><b>{es[0].task ?? es[0].description}</b><div className="note">{es[0].customer} · {es[0].activityType}</div></td>{days.map(d => <td key={d} className="n">{es.filter(e => e.date === d).map(e => <a key={e.id} href="#" onClick={ev => { ev.preventDefault(); if (!e.locked) setEdit(e); }}>{hrs(e.hours)}{e.status === 'approved' ? '✓' : e.status === 'rejected' ? '✗' : ''} </a>)}</td>)}<td className="n"><b>{hrs(es.reduce((t, e) => t + e.hours, 0))}</b></td></tr>)}
      {!rows.size && <tr><td colSpan={8}><Empty>אין דיווחים בשבוע זה</Empty></td></tr>}
    </tbody></table></div>
    {edit && <TimeModal initial={edit} onClose={() => setEdit(null)} />}</>;
}

export function TimeModal({ initial, onClose }: { initial: any; onClose: () => void }) {
  const lookups = useLookups(); const tasks = useApi<any[]>('/tasks?view=mine');
  const [v, setV] = useState<any>({ date: todayIso(), hours: 1, activityType: 'פיתוח', description: '', ...initial });
  const set = (k: string, x: unknown) => setV({ ...v, [k]: x });
  const save = useAction(() => { const body = { date: v.date, hours: Number(v.hours), customerId: v.customerId || null, projectId: v.projectId || null, taskId: v.taskId || null, activityType: v.activityType, description: v.description, billable: v.billable, source: v.source }; return v.id ? api(`/time/${v.id}`, { method: 'PATCH', body }) : api('/time', { method: 'POST', body }); }, onClose);
  const del = useAction(() => api(`/time/${v.id}`, { method: 'DELETE' }), onClose);
  return <Modal title={v.id ? 'עריכת דיווח' : 'דיווח שעות'} onClose={onClose} footer={<><button className="btn pri" disabled={!v.description || !(v.hours > 0)} onClick={() => save.mutate(undefined)}>שמירה</button>{v.id && <button className="btn danger" onClick={() => del.mutate(undefined)}>מחיקה</button>}</>}>
    <div className="fx">
      <Field label="תאריך"><input type="date" value={v.date} onChange={e => set('date', e.target.value)} /></Field>
      <Field label="שעות"><input type="number" step="0.25" value={v.hours} onChange={e => set('hours', e.target.value)} /></Field>
      <Field label="משימה"><select value={v.taskId ?? ''} onChange={e => set('taskId', e.target.value)}><option value="">ללא</option>{(tasks.data ?? []).map(t => <option key={t.id} value={t.id}>#{t.num} {t.title}</option>)}{v.taskId && !(tasks.data ?? []).some(t => t.id === v.taskId) && <option value={v.taskId}>{v.task ?? v.description}</option>}</select></Field>
      <Field label="פרויקט"><select value={v.projectId ?? ''} onChange={e => set('projectId', e.target.value)}><option value="">לפי המשימה / ללא</option>{lookups.projects.map(p => <option key={p[0]} value={p[0]}>{p[1]}</option>)}</select></Field>
      <Field label="לקוח"><select value={v.customerId ?? ''} onChange={e => set('customerId', e.target.value)}><option value="">לפי הפרויקט / פנימי</option>{lookups.customers.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></Field>
      <Field label="סוג פעילות"><select value={v.activityType} onChange={e => set('activityType', e.target.value)}>{ACTIVITY_TYPES.map(a => <option key={a}>{a}</option>)}</select></Field>
      <Field label="תיאור *" wide><input value={v.description} onChange={e => set('description', e.target.value)} /></Field>
    </div></Modal>;
}

function Approvals() {
  const { data, isLoading } = useApi<any[]>('/time?status=pending'); const { me } = useAuth();
  const decide = useAction((b: { ids: string[]; decision: string }) => api('/time/decide', { method: 'POST', body: b }));
  if (isLoading) return <Loading />;
  const rows = (data ?? []).filter(e => e.employeeId !== me?.employeeId); const byEmp = new Map<string, any[]>(); rows.forEach(e => byEmp.set(e.employee, [...(byEmp.get(e.employee) ?? []), e]));
  return <><div className="row" style={{ marginBottom: 10 }}><b>{rows.length} דיווחים ממתינים</b><span className="sp" />{rows.length > 0 && <button className="btn pri" onClick={() => decide.mutate({ ids: rows.map(r => r.id), decision: 'approved' })}>אישור הכל</button>}</div>
    {[...byEmp].map(([name, es]) => <div className="card" key={name} style={{ marginBottom: 10 }}><div className="row"><h3 style={{ margin: 0 }}>{name}</h3><span className="note">{hrs(es.reduce((t, e) => t + e.hours, 0))} שעות</span><span className="sp" /><button className="btn sm" onClick={() => decide.mutate({ ids: es.map(e => e.id), decision: 'approved' })}>אישור לעובד</button></div>
      <div className="scroll"><table className="stack"><tbody>{es.map(e => <tr key={e.id}><td>{date(e.date)}</td><td>{e.customer}<div className="note">{e.project}</div></td><td>{e.description}</td><td className="n">{hrs(e.hours)}</td><td><button className="btn sm" onClick={() => decide.mutate({ ids: [e.id], decision: 'approved' })}>✓</button> <button className="btn sm danger" onClick={() => decide.mutate({ ids: [e.id], decision: 'rejected' })}>✗</button></td></tr>)}</tbody></table></div></div>)}
    {!rows.length && <Empty>אין דיווחים ממתינים</Empty>}</>;
}

function Controls() {
  const { data: d, isLoading, error } = useApi<any>('/time/controls'); const { can } = useAuth();
  const lock = useAction((m: { month: string; on: boolean }) => api(`/time/locks/${m.month}`, { method: m.on ? 'POST' : 'DELETE' }));
  const del = useAction((id: string) => api(`/time/${id}`, { method: 'DELETE' }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const months = [0, 1, 2, 3].map(i => { const t = todayIso(); const [y, m] = t.split('-').map(Number); const x = new Date(y, m - 1 - i, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; }).reverse();
  return <><div className="grid g2">
    <div className="card"><h2>השלמת דיווח – שבוע {date(d.week[0])}</h2><table className="stack"><tbody>{d.compliance.map((c: any) => <tr key={c.employeeId}><td>{c.name}</td><td className="n">{c.days}/5 ימים</td><td className="n">{hrs(c.hours)}/{c.expected}</td><td>{c.complete ? <Tag s="הושלם" cls="g" /> : <Tag s="חסר" cls="r" />}</td></tr>)}</tbody></table></div>
    <div className="card"><h2>חריגות</h2><h3>כפילויות ({d.duplicates.length})</h3><ul className="list">{d.duplicates.map((x: any) => <li key={x.duplicate.id}><span>{x.employee} · {date(x.original.date)} · {x.original.description}</span><button className="btn sm danger" onClick={() => del.mutate(x.duplicate.id)}>מחק כפילות</button></li>)}</ul>
      <h3>ימים מעל 11 שעות</h3><ul className="list">{d.longDays.map((x: any) => <li key={x.employeeId + x.date}>{x.employee} · {date(x.date)} · <b className="bad">{hrs(x.hours)}</b></li>)}</ul></div></div>
    <div className="card" style={{ marginTop: 14 }}><h2>חריגה מהערכת שעות</h2><TaskTable rows={d.overEstimate} onOpen={() => {}} /></div>
    <div className="card" style={{ marginTop: 14 }}><h2>נעילת תקופות</h2><div className="row">{months.map(m => { const on = d.locked.includes(m); return <span key={m} className="row"><Tag s={`${fmonth(m)} · ${on ? 'נעולה' : 'פתוחה'}`} cls={on ? 'r' : 'g'} />{can('time.lock') && <button className="btn sm" onClick={() => lock.mutate({ month: m, on: !on })}>{on ? 'פתיחה לתיקון' : 'נעילה'}</button>}</span>; })}</div></div></>;
}

function Report() {
  const { can } = useAuth(); const [m, setM] = useState(todayIso().slice(0, 7)); const [g, setG] = useState('customer');
  const { data: d, isLoading } = useApi<any>(`/time/report?month=${m}&groupBy=${g}`);
  return <><div className="filters"><input type="month" value={m} onChange={e => setM(e.target.value)} /><select value={g} onChange={e => setG(e.target.value)}>{[['customer', 'לפי לקוח'], ['partner', 'לפי שותף'], ['project', 'לפי פרויקט'], ['employee', 'לפי עובד'], ['task', 'לפי משימה'], ['type', 'לפי סוג']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><span className="sp" /><button className="btn" onClick={() => download('/export/time.csv', 'hours.csv')}>ייצוא</button>{can('finance.read') && <button className="btn pri" onClick={() => download(`/time/billing.csv?month=${m}`, `billing-${m}.csv`)}>דוח חיוב ללקוחות</button>}</div>
    {isLoading || !d ? <Loading /> : <><div className="kpis"><Kpi hero label="סה״כ שעות" value={hrs(d.total)} /><Kpi label="לחיוב" value={hrs(d.billable)} note={pct(d.billable / (d.total || 1))} /><Kpi label="ממתין לאישור" value={hrs(d.pending)} /></div>
      <div className="card scroll"><table className="stack"><thead><tr><th>שם</th><th className="n">לחיוב</th><th className="n">לא לחיוב</th><th className="n">סה״כ</th><th>חלק</th></tr></thead><tbody>{d.rows.map((r: any) => <tr key={r.name}><td><b>{r.name}</b></td><td className="n">{hrs(r.billable)}</td><td className="n">{hrs(r.nonBillable)}</td><td className="n">{hrs(r.billable + r.nonBillable)}</td><td><Bar v={(r.billable + r.nonBillable) / (d.total || 1)} /></td></tr>)}</tbody></table></div></>}</>;
}
function Banks() {
  const { data, isLoading } = useApi<any[]>('/time/banks'); if (isLoading) return <Loading />;
  return <div className="card scroll"><table className="stack"><thead><tr><th>לקוח</th><th className="n">בנק</th><th className="n">נוצל</th><th>ניצול</th></tr></thead><tbody>{(data ?? []).map(b => <tr key={b.id}><td><b>{b.name}</b></td><td className="n">{b.bank}</td><td className="n">{hrs(b.used)}</td><td><Bar v={b.ratio} cls={b.ratio > 1 ? 'r' : b.ratio > 0.85 ? 'a' : 'g'} /> <span className="note">{pct(b.ratio)}</span></td></tr>)}</tbody></table></div>;
}
