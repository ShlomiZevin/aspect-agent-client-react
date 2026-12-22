/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useSearchParams } from '../router';
import { api, download } from '../api';
import { useApi, useAction, alertBox } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Loading, ErrorBox, Kpi, Tag, Bar, Empty, TaskTable, Cols } from '../components/ui';
import { ACTIVITY_TYPES, addDays, date, hrs, pct, todayIso, month as fmonth } from '../format';
import { useLookups, TaskModal } from './Tasks';

const weekStart = (s: string) => { const [y, m, d] = s.split('-').map(Number); return addDays(s, -new Date(y, m - 1, d).getDay()); };
const DAY = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const dayHead = (s: string) => { const [y, m, d] = s.split('-').map(Number); return `${DAY[new Date(y, m - 1, d).getDay()]} ${d}`; };

export function Timesheet() {
  const { can } = useAuth(); const [sp, setSp] = useSearchParams(); const tab = sp.get('tab') || 'mine';
  const tabs = [['mine', 'הדיווח שלי'], ...(can('time.approve') ? [['approve', 'אישור שעות'], ['controls', 'בקרה']] : []), ['report', 'דוחות'], ...(can('ops.read.all') || can('time.approve') ? [['banks', 'בנקי שעות']] : [])];
  return <><h1>דיווח שעות</h1><p className="sub">ידני, טיימר, מתוך משימה, שבועי, או בשפה טבעית דרך העוזר</p>
    <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setSp({ tab: k })}>{l}</button>)}</div>
    {tab === 'mine' && <MyWeek />}{tab === 'approve' && <Approvals />}{tab === 'controls' && <Controls />}{tab === 'report' && <Report />}{tab === 'banks' && <Banks />}</>;
}

function MyWeek() {
  const { can } = useAuth(); const thisWs = weekStart(todayIso());
  const cur = useApi<any[]>(`/time?employeeId=me&from=${thisWs}&to=${addDays(thisWs, 6)}`);
  /* opens on last week while this week has nothing yet */
  const [picked, setWs] = useState<string | null>(null); const ws = picked ?? (cur.data && !cur.data.length ? addDays(thisWs, -7) : thisWs);
  const days = [0, 1, 2, 3, 4, 5].map(i => addDays(ws, i));
  const { data, isLoading } = useApi<any[]>(`/time?employeeId=me&from=${ws}&to=${addDays(ws, 6)}`); const wk = useApi<any>(`/me/week?date=${ws}`); const [edit, setEdit] = useState<any>(null);
  if (isLoading || cur.isLoading) return <Loading />;
  const rows = new Map<string, any[]>(); (data ?? []).forEach(e => { const k = e.taskId ?? e.description; rows.set(k, [...(rows.get(k) ?? []), e]); });
  const total = (data ?? []).reduce((t, e) => t + e.hours, 0); const dayTotal = (d: string) => (data ?? []).filter(e => e.date === d).reduce((t, e) => t + e.hours, 0);
  const locked = !!wk.data?.locked.includes(ws.slice(0, 7));
  const open = (e: any) => { if (e.locked && !can('time.lock')) alertBox('התקופה נעולה'); else setEdit(e); };
  return <><div className="row" style={{ marginBottom: 10 }}><button className="btn sm" onClick={() => setWs(addDays(ws, -7))}>→ שבוע קודם</button><b>{date(ws)} – {date(addDays(ws, 5))}</b><button className="btn sm" onClick={() => setWs(addDays(ws, 7))}>שבוע הבא ←</button><span className="sp" /><span>סה״כ <b>{hrs(total)}</b>{wk.data ? ` / ${wk.data.hoursPerWeek} שעות` : ''}</span>{locked && <Tag s="תקופה נעולה" cls="r" />}<button className="btn pri" onClick={() => setEdit({ date: todayIso() >= ws && todayIso() <= addDays(ws, 6) ? todayIso() : ws })}>+ דיווח</button></div>
    <div className="card scroll"><table><thead><tr><th>משימה / פעילות</th>{days.map(d => <th key={d} className="n">{dayHead(d)}</th>)}<th className="n">סה״כ</th></tr></thead><tbody>
      {[...rows].map(([k, es]) => <tr key={k}><td><b>{es[0].task ?? es[0].description}</b><div className="note">{es[0].customer} · {es[0].activityType}{es[0].billable ? '' : ' · לא לחיוב'}</div></td>{days.map(d => <td key={d} className="n">{es.filter(e => e.date === d).map(e => <a key={e.id} href="#" onClick={ev => { ev.preventDefault(); open(e); }}>{hrs(e.hours)}{e.status === 'approved' ? '✓' : e.status === 'rejected' ? '✗' : ''} </a>)}</td>)}<td className="n"><b>{hrs(es.reduce((t, e) => t + e.hours, 0))}</b></td></tr>)}
      {!rows.size && <tr><td colSpan={8}><Empty>אין דיווחים בשבוע זה</Empty></td></tr>}
      <tr><td><b>סה״כ יומי</b></td>{days.map(d => { const h = dayTotal(d); return <td key={d} className={`n ${h > 11 ? 'bad' : ''}`}><b>{h ? hrs(h) : ''}</b></td>; })}<td className="n"><b>{hrs(total)}</b></td></tr>
    </tbody></table></div>
    <p className="note">✓ מאושר · ✗ נדחה · לחיצה על שעות לעריכה</p>
    {edit && <TimeModal initial={edit} onClose={() => setEdit(null)} />}</>;
}

export function TimeModal({ initial, onClose }: { initial: any; onClose: () => void }) {
  const { can, me } = useAuth(); const lookups = useLookups(); const tasks = useApi<any[]>('/tasks?view=open'); const opts = useApi<any>(can('time.approve') ? '/report/options' : null);
  const [v, setV] = useState<any>({ date: todayIso(), hours: 1, activityType: 'פיתוח', description: '', billable: true, employeeId: me?.employeeId, ...initial });
  const set = (k: string, x: unknown) => setV({ ...v, [k]: x });
  const save = useAction(async () => {
    const body = { ...(can('time.approve') && v.employeeId ? { employeeId: v.employeeId } : {}), date: v.date, hours: Number(v.hours), customerId: v.customerId || null, projectId: v.projectId || null, taskId: v.taskId || null, activityType: v.activityType, description: v.description, billable: !!v.billable, ...(v.id ? {} : { source: v.source }) };
    const r = await (v.id ? api(`/time/${v.id}`, { method: 'PATCH', body }) : api('/time', { method: 'POST', body }));
    if (r?.warning) alertBox(`שים לב: ${r.warning}`); return r;
  }, onClose);
  const del = useAction(() => api(`/time/${v.id}`, { method: 'DELETE' }), onClose);
  const taskList = tasks.data ?? [];
  const emps: any[] = opts.data?.employees ?? [{ id: me?.employeeId, name: me?.name }]; if (v.employeeId && !emps.some(x => x.id === v.employeeId)) emps.push({ id: v.employeeId, name: v.employee ?? '—' });
  return <Modal title={v.id ? 'עריכת דיווח' : 'דיווח שעות'} onClose={onClose} footer={<><button className="btn pri" disabled={!v.description || !(v.hours > 0) || save.isPending} onClick={() => save.mutate(undefined)}>שמירה</button>{v.id && <button className="btn danger" onClick={() => del.mutate(undefined)}>מחיקה</button>}</>}>
    <div className="fx">
      {can('time.approve') && <Field label="עובד"><select value={v.employeeId ?? ''} onChange={e => set('employeeId', e.target.value)}>{emps.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>}
      <Field label="תאריך"><input type="date" value={v.date} onChange={e => set('date', e.target.value)} /></Field>
      <Field label="שעות"><input type="number" step="0.25" value={v.hours} onChange={e => set('hours', e.target.value)} /></Field>
      <Field label="לקוח"><select value={v.customerId ?? ''} onChange={e => setV({ ...v, customerId: e.target.value, projectId: '' })}><option value="">לפי הפרויקט / פנימי</option>{lookups.customers.map(c => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></Field>
      <Field label="פרויקט"><select value={v.projectId ?? ''} onChange={e => set('projectId', e.target.value)}><option value="">לפי המשימה / ללא</option>{lookups.projects.filter(p => !v.customerId || p[2] === v.customerId).map(p => <option key={p[0]} value={p[0]}>{p[1]}</option>)}</select></Field>
      <Field label="משימה"><select value={v.taskId ?? ''} onChange={e => { const t = taskList.find(x => x.id === e.target.value); setV({ ...v, taskId: e.target.value, ...(t ? { billable: t.billable } : {}) }); }}><option value="">ללא</option>{taskList.filter(t => !v.projectId || t.projectId === v.projectId).map(t => <option key={t.id} value={t.id}>#{t.num} {t.title}</option>)}{v.taskId && !taskList.some(t => t.id === v.taskId) && <option value={v.taskId}>{v.task ?? v.description}</option>}</select></Field>
      <Field label="סוג פעילות"><select value={v.activityType} onChange={e => set('activityType', e.target.value)}>{ACTIVITY_TYPES.map(a => <option key={a}>{a}</option>)}</select></Field>
      <Field label="תיאור *" wide><input value={v.description} onChange={e => set('description', e.target.value)} /></Field>
      <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={!!v.billable} onChange={e => set('billable', e.target.checked)} style={{ width: 20, height: 20 }} /> לחיוב לקוח (Billable)</label>
    </div></Modal>;
}

function Approvals() {
  const { data, isLoading } = useApi<any[]>('/time?status=pending'); const { me } = useAuth();
  const decide = useAction((b: { ids: string[]; decision: string }) => api('/time/decide', { method: 'POST', body: b }));
  if (isLoading) return <Loading />;
  const rows = (data ?? []).filter(e => e.employeeId !== me?.employeeId); const byEmp = new Map<string, any[]>(); rows.forEach(e => byEmp.set(e.employee, [...(byEmp.get(e.employee) ?? []), e]));
  return <><div className="row" style={{ marginBottom: 10 }}><b>{rows.length} דיווחים ממתינים ({hrs(rows.reduce((t, e) => t + e.hours, 0))} שעות)</b><span className="sp" />{rows.length > 0 && <button className="btn pri" onClick={() => decide.mutate({ ids: rows.map(r => r.id), decision: 'approved' })}>אישור הכל</button>}</div>
    {[...byEmp].map(([name, es]) => <div className="card" key={name} style={{ marginBottom: 10 }}><div className="row"><h3 style={{ margin: 0 }}>{name}</h3><span className="note">{hrs(es.reduce((t, e) => t + e.hours, 0))} שעות</span><span className="sp" /><button className="btn sm" onClick={() => decide.mutate({ ids: es.map(e => e.id), decision: 'approved' })}>אישור לעובד</button></div>
      <div className="scroll"><table className="stack"><thead><tr><th>תאריך</th><th>לקוח / פרויקט</th><th>תיאור</th><th>סוג</th><th className="n">שעות</th><th /></tr></thead><tbody>{es.map(e => <tr key={e.id}><td data-l="תאריך">{date(e.date)}</td><td data-l="לקוח">{e.customer}<div className="note">{e.project}</div></td><td data-l="תיאור">{e.description}</td><td data-l="סוג">{e.activityType}{e.billable && <> <Tag s="לחיוב" cls="b" /></>}</td><td data-l="שעות" className="n">{hrs(e.hours)}</td><td style={{ whiteSpace: 'nowrap' }}><button className="btn sm" onClick={() => decide.mutate({ ids: [e.id], decision: 'approved' })}>✓</button> <button className="btn sm danger" onClick={() => decide.mutate({ ids: [e.id], decision: 'rejected' })}>✗</button></td></tr>)}</tbody></table></div></div>)}
    {!rows.length && <Empty>אין דיווחים ממתינים</Empty>}</>;
}

function Controls() {
  const { data: d, isLoading, error } = useApi<any>('/time/controls'); const { can } = useAuth(); const [task, setTask] = useState<string | null>(null);
  const lock = useAction((m: { month: string; on: boolean }) => api(`/time/locks/${m.month}`, { method: m.on ? 'POST' : 'DELETE' }));
  const del = useAction((id: string) => api(`/time/${id}`, { method: 'DELETE' }));
  const remind = useAction(async () => { const r = await api('/time/remind', { method: 'POST', body: {} }); alertBox(r.sent ? `נשלחה תזכורת ל-${r.sent} עובדים` : 'אין עובדים חסרים'); return r; });
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const months = [0, 1, 2, 3].map(i => { const t = todayIso(); const [y, m] = t.split('-').map(Number); const x = new Date(y, m - 1 - i, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; }).reverse();
  const missing = d.compliance.filter((c: any) => !c.complete).length;
  return <><div className="grid g2">
    <div className="card"><h2>השלמת דיווח – שבוע {date(d.week[0])}</h2><table className="stack"><tbody>{d.compliance.map((c: any) => <tr key={c.employeeId}><td>{c.name}</td><td className="n">{c.days}/5 ימים</td><td className="n">{hrs(c.hours)}/{c.expected}</td><td>{c.complete ? <Tag s="הושלם" cls="g" /> : <Tag s="חסר" cls="r" />}</td></tr>)}</tbody></table>
      <button className="btn sm" style={{ marginTop: 8 }} disabled={!missing || remind.isPending} onClick={() => remind.mutate(undefined)}>שליחת תזכורת לחסרים{missing ? ` (${missing})` : ''}</button></div>
    <div className="card"><h2>חריגות</h2><h3>כפילויות ({d.duplicates.length})</h3><ul className="list">{d.duplicates.map((x: any) => <li key={x.duplicate.id}><span>{x.employee} · {date(x.original.date)} · {x.original.description} · {hrs(x.original.hours)} ש׳</span><button className="btn sm danger" onClick={() => del.mutate(x.duplicate.id)}>מחק כפילות</button></li>)}</ul>
      <h3>ימים מעל 11 שעות</h3><ul className="list">{d.longDays.map((x: any) => <li key={x.employeeId + x.date}>{x.employee} · {date(x.date)} · <b className="bad">{hrs(x.hours)}</b></li>)}</ul></div></div>
    <div className="card" style={{ marginTop: 14 }}><h2>חריגה מהערכת שעות ({d.overEstimate.length})</h2><TaskTable rows={d.overEstimate} onOpen={setTask} /></div>
    <div className="card" style={{ marginTop: 14 }}><h2>נעילת תקופות</h2><div className="row">{months.map(m => { const on = d.locked.includes(m); return <span key={m} className="row"><Tag s={`${fmonth(m)} · ${on ? 'נעולה' : 'פתוחה'}`} cls={on ? 'r' : 'g'} />{can('time.lock') && <button className="btn sm" onClick={() => lock.mutate({ month: m, on: !on })}>{on ? 'פתיחה לתיקון' : 'נעילה'}</button>}</span>; })}</div>{!can('time.lock') && <p className="note">נעילה ופתיחה – כספים / מנכ״ל בלבד.</p>}</div>
    {task && <TaskModal id={task} onClose={() => setTask(null)} />}</>;
}

function Report() {
  const { can } = useAuth(); const [m, setM] = useState(todayIso().slice(0, 7)); const [g, setG] = useState('customer');
  const { data: d, isLoading } = useApi<any>(`/time/report?month=${m}&groupBy=${g}`);
  return <><div className="filters"><input type="month" value={m} onChange={e => setM(e.target.value)} /><select value={g} onChange={e => setG(e.target.value)}>{[['customer', 'לפי לקוח'], ['partner', 'לפי שותף'], ['project', 'לפי פרויקט'], ['employee', 'לפי עובד'], ['task', 'לפי משימה'], ['type', 'לפי סוג']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><span className="sp" /><button className="btn" onClick={() => download(`/export/time.csv?month=${m}`, `hours-${m}.csv`)}>ייצוא</button>{can('finance.read') && <button className="btn pri" onClick={() => download(`/time/billing.csv?month=${m}`, `billing-${m}.csv`)}>דוח חיוב ללקוחות</button>}</div>
    {isLoading || !d ? <Loading /> : <><div className="kpis"><Kpi hero label="סה״כ שעות" value={hrs(d.total)} /><Kpi label="לחיוב" value={hrs(d.billable)} note={pct(d.billable / (d.total || 1))} /><Kpi label="לא לחיוב" value={hrs(d.nonBillable)} note={pct(d.nonBillable / (d.total || 1))} /><Kpi label="ממתין לאישור" value={hrs(d.pending)} /></div>
      <div className="card scroll"><table className="stack"><thead><tr><th>שם</th><th className="n">לחיוב</th><th className="n">לא לחיוב</th><th className="n">סה״כ</th><th>חלק</th></tr></thead><tbody>{d.rows.map((r: any) => <tr key={r.name}><td><b>{r.name}</b></td><td className="n">{hrs(r.billable)}</td><td className="n">{hrs(r.nonBillable)}</td><td className="n">{hrs(r.billable + r.nonBillable)}</td><td><Bar v={(r.billable + r.nonBillable) / (d.total || 1)} /></td></tr>)}</tbody></table></div>
      <div className="card" style={{ marginTop: 14 }}><h2>מגמה חודשית</h2><Cols data={d.trend.map((x: any) => ({ label: fmonth(x.month), v: x.billable, v2: x.nonBillable }))} /><p className="note">כהה: לחיוב · אפור: לא לחיוב</p></div></>}</>;
}
function Banks() {
  const { data, isLoading, error } = useApi<any[]>('/time/banks'); const nav = useNavigate(); if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  return <><div className="card scroll"><table className="stack"><thead><tr><th>לקוח</th><th className="n">בנק</th><th className="n">נוצל</th><th className="n">יתרה</th><th>ניצול</th><th className="n">קצב חודשי</th></tr></thead><tbody>{(data ?? []).map(b => <tr key={b.id} className="click" onClick={() => nav(`/customers/${b.id}`)}><td data-l="לקוח"><b>{b.name}</b></td><td data-l="בנק" className="n">{b.bank}</td><td data-l="נוצל" className="n">{hrs(b.used)}</td><td data-l="יתרה" className={`n ${b.remaining < 0 ? 'bad' : ''}`}>{hrs(b.remaining)}</td><td data-l="ניצול"><Bar v={b.ratio} cls={b.ratio > 1 ? 'r' : b.ratio > 0.85 ? 'a' : 'g'} /> <span className="note">{pct(b.ratio)}</span></td><td data-l="קצב חודשי" className="n">{hrs(b.monthly)}</td></tr>)}</tbody></table></div>
    <p className="note">שעות לחיוב מתחילת השנה על פרויקטי הלקוח.</p></>;
}
