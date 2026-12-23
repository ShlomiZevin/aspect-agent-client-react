/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useParams, Link } from '../router';
import { api } from '../api';
import { useApi, useAction } from '../hooks';
import { useAuth } from '../auth';
import { Kpi, Bar, HBars, Cols, Loading, ErrorBox, TaskTable, Tag, Empty } from '../components/ui';
import { money, hrs, pct, date, month, todayIso } from '../format';
import { TaskModal } from './Tasks';
import { EmployeeModal } from './Admin';

export function People() {
  const { data, isLoading, error } = useApi<any[]>('/employees'); const nav = useNavigate(); const { can } = useAuth(); const [tab, setTab] = useState('list'); const [adding, setAdding] = useState(false);
  const users = useApi<any[]>(can('admin') ? '/admin/users' : null);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const fin = can('finance.read'); const weeks = data![0]?.load.map((w: any) => w.weekStart) ?? []; const prev = (() => { const [y, m] = todayIso().split('-').map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  return <><div className="row"><div><h1>עובדים ומשאבים</h1><p className="sub">{data!.length} עובדים · מדדי פעילות הם כלי תומך ניהול ולא בסיס בלעדי להערכת ביצועים</p></div><span className="sp" />{can('admin') && <button className="btn pri" disabled={!users.data} onClick={() => setAdding(true)}>+ עובד</button>}</div>
    <div className="tabs">{[['list', 'כרטיסי עובדים'], ['load', 'עומסים 4 שבועות'], ['rec', 'המלצות הקצאה']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'list' && <div className="card scroll"><table className="stack"><thead><tr><th>עובד</th><th>תפקיד</th><th>מחלקה</th><th>מנהל</th><th>מיומנויות</th><th className="n">משימות פתוחות</th><th>ניצול {month(prev)}</th><th className="n">% לחיוב</th>{fin && <th className="n">עלות שעה</th>}</tr></thead><tbody>
      {data!.map(e => <tr key={e.id} className="click" onClick={() => nav(`/people/${e.id}`)}><td data-l="עובד"><b>{e.name}</b></td><td data-l="תפקיד">{e.title}</td><td data-l="מחלקה">{e.department}</td><td data-l="מנהל">{e.manager}</td><td data-l="מיומנויות">{e.skills.slice(0, 3).map((s: string) => <span key={s} className="tag">{s}</span>)}</td><td data-l="משימות" className="n">{e.openTasks}</td><td data-l="ניצול"><Bar v={e.lastMonth.utilization} cls={e.lastMonth.utilization > 1.05 ? 'r' : ''} /><span className="note">{pct(e.lastMonth.utilization)}</span></td><td data-l="% לחיוב" className="n">{pct(e.lastMonth.billableRatio)}</td>{fin && <td data-l="עלות שעה" className="n">{money(e.cost)}</td>}</tr>)}</tbody></table></div>}
    {tab === 'load' && <><div className="card scroll heat"><table><thead><tr><th>עובד</th>{weeks.map((w: string) => <th key={w} className="n">שבוע {date(w)}</th>)}</tr></thead><tbody>
      {data!.map(e => <tr key={e.id} className="click" onClick={() => nav(`/people/${e.id}`)}><td><b>{e.name}</b>{e.title && <div className="note">{e.title}</div>}</td>{e.load.map((w: any) => <td key={w.weekStart} className={`n h${w.ratio > 1.05 ? 2 : w.ratio > 0.8 ? 1 : 0}`}>{pct(w.ratio)}<div className="note">{hrs(w.planned)}/{hrs(w.capacity)}</div></td>)}</tr>)}</tbody></table></div>
      <p className="note">עומס = יתרת הערכת השעות של משימות פתוחות, מפוזרת עד תאריך היעד, מול שעות זמינות בניכוי חופשות. ירוק: קיבולת פנויה · אדום: עומס יתר.</p></>}
    {tab === 'rec' && <Recommendations />}
    {adding && users.data && <EmployeeModal row={{}} all={users.data} onClose={() => setAdding(false)} />}</>;
}
function Recommendations() {
  const { data, isLoading } = useApi<any[]>('/resources/recommendations');
  const assign = useAction((b: { taskIds: string[]; ownerId: string }) => api('/tasks/bulk-assign', { method: 'POST', body: b }));
  if (isLoading) return <Loading />;
  return <div className="card"><h2>המלצות להקצאה</h2><p className="note">משימות ללא אחראי או אצל עובדים בעומס יתר, מול עובדים בעלי מיומנות מתאימה וקיבולת פנויה.</p>
    {!data?.length ? <Empty>אין המלצות כרגע</Empty> : <ul className="list">{data.map(r => <li key={r.task.id}><span><b>{r.task.title}</b><div className="note">{r.task.owner ? `כעת: ${r.task.owner} (עומס יתר)` : 'ללא אחראי'}{r.task.category ? ` · ${r.task.category}` : ''}{r.task.estimateHours != null ? ` · ${hrs(r.task.estimateHours)} ש׳` : ''}</div></span><span className="row">{r.candidates.map((c: any) => <button key={c.id} className="btn sm" onClick={() => assign.mutate({ taskIds: [r.task.id], ownerId: c.id })}>{c.name} · פנוי {hrs(c.free)} ש׳</button>)}</span></li>)}</ul>}</div>;
}
export function EmployeePage() {
  const { id } = useParams(); const { data: d, isLoading, error } = useApi<any>(`/employees/${id}`); const [task, setTask] = useState<string | null>(null); const { can } = useAuth(); const [editing, setEditing] = useState(false);
  const users = useApi<any[]>(can('admin') ? '/admin/users' : null);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const e = d.employee, w = d.load[0], util = d.months[d.months.length - 2] ?? d.months[0]; const row = users.data?.find(x => x.employeeId === e.id);
  return <><p className="note"><Link to="/people">עובדים</Link> ›</p><div className="row"><div><h1>{e.name}</h1><p className="sub">{[e.title, e.department, d.manager && `מנהל: ${d.manager}`, `${e.fte}% משרה`, `מ-${date(e.startDate)}`].filter(Boolean).join(' · ')}</p></div><span className="sp" />{can('admin') && <button className="btn" disabled={!row} onClick={() => setEditing(true)}>עריכה</button>}</div>
    <div className="kpis"><Kpi hero label="משימות פתוחות" value={d.openTasks.length} note={`${d.openTasks.filter((t: any) => t.late).length} באיחור`} /><Kpi label="עומס השבוע" value={pct(w.ratio)} note={`${hrs(w.planned)} / ${hrs(w.capacity)} ש׳`} /><Kpi label={`ניצול ${month(util.month)}`} value={pct(util.utilization)} /><Kpi label="עמידה ביעדים" value={pct(d.onTimeRate)} note={`${d.doneTasks ?? 0} משימות הושלמו`} />{e.cost != null && <Kpi label="עלות / תעריף" value={money(e.cost)} note={e.billRate ? `חיוב ${money(e.billRate)}` : 'לא מחויב'} />}</div>
    <div className="grid g3"><div className="card"><h2>שעות לפי חודש</h2><Cols data={d.months.map((m: any) => ({ label: month(m.month), v: m.billable, v2: m.hours - m.billable }))} /><p className="note">כהה: לחיוב · אפור: פנימי</p></div>
      <div className="card"><h2>התפלגות לפי לקוח</h2>{d.byCustomer?.length ? <HBars rows={d.byCustomer.map((c: any) => ({ label: c.name, v: c.hours }))} /> : <Empty />}</div>
      <div className="card"><h2>מיומנויות וזמינות</h2><p>{(e.skills ?? []).length ? e.skills.map((s: string) => <span key={s} className="tag">{s}</span>) : <span className="note">לא הוגדרו מיומנויות</span>}</p>
        <h3>עומס 6 שבועות</h3><HBars fmt={r => pct(r.v)} rows={d.load.map((x: any) => ({ label: date(x.weekStart), v: x.ratio, max: 1.3, cls: x.ratio > 1.05 ? 'r' : '' }))} />{d.absences.map((a: any) => <Tag key={a.id} s={`${a.kind} ${date(a.startDate)}–${date(a.endDate)}`} cls="a" />)}</div></div>
    <div className="card" style={{ marginTop: 14 }}><h2>משימות פתוחות</h2><TaskTable rows={d.openTasks} onOpen={setTask} /></div>{task && <TaskModal id={task} onClose={() => setTask(null)} />}
    {editing && row && <EmployeeModal row={row} all={users.data!} onClose={() => setEditing(false)} />}</>;
}
