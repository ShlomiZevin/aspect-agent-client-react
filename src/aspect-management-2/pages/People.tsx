/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useParams, Link } from '../router';
import { api } from '../api';
import { useApi, useAction } from '../hooks';
import { useAuth } from '../auth';
import { Kpi, Bar, HBars, Cols, Loading, ErrorBox, TaskTable, Tag, Empty } from '../components/ui';
import { money, hrs, pct, date, month } from '../format';
import { TaskModal } from './Tasks';

export function People() {
  const { data, isLoading, error } = useApi<any[]>('/employees'); const nav = useNavigate(); const { can } = useAuth(); const [tab, setTab] = useState('list');
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const fin = can('finance.read'); const weeks = data![0]?.load.map((w: any) => w.weekStart) ?? [];
  return <><h1>עובדים ומשאבים</h1><p className="sub">מדדי פעילות הם כלי תומך ניהול ולא בסיס בלעדי להערכת ביצועים</p>
    <div className="tabs">{[['list', 'כרטיסי עובדים'], ['load', 'עומסים 4 שבועות'], ['rec', 'המלצות הקצאה']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'list' && <div className="card scroll"><table className="stack"><thead><tr><th>עובד</th><th>תפקיד</th><th>מנהל</th><th>מיומנויות</th><th className="n">משימות</th><th>ניצול חודש קודם</th><th className="n">% לחיוב</th>{fin && <th className="n">עלות שעה</th>}</tr></thead><tbody>
      {data!.map(e => <tr key={e.id} className="click" onClick={() => nav(`/people/${e.id}`)}><td><b>{e.name}</b></td><td>{e.title}</td><td>{e.manager}</td><td>{e.skills.slice(0, 3).map((s: string) => <span key={s} className="tag">{s}</span>)}</td><td className="n">{e.openTasks}</td><td><Bar v={e.lastMonth.utilization} cls={e.lastMonth.utilization > 1.05 ? 'r' : ''} /><span className="note">{pct(e.lastMonth.utilization)}</span></td><td className="n">{pct(e.lastMonth.billableRatio)}</td>{fin && <td className="n">{money(e.cost)}</td>}</tr>)}</tbody></table></div>}
    {tab === 'load' && <div className="card scroll heat"><table><thead><tr><th>עובד</th>{weeks.map((w: string) => <th key={w} className="n">שבוע {date(w)}</th>)}</tr></thead><tbody>
      {data!.map(e => <tr key={e.id} className="click" onClick={() => nav(`/people/${e.id}`)}><td><b>{e.name}</b></td>{e.load.map((w: any) => <td key={w.weekStart} className={`n h${w.ratio > 1.05 ? 2 : w.ratio > 0.8 ? 1 : 0}`}>{pct(w.ratio)}<div className="note">{hrs(w.planned)}/{hrs(w.capacity)}</div></td>)}</tr>)}</tbody></table></div>}
    {tab === 'rec' && <Recommendations />}</>;
}
function Recommendations() {
  const { data, isLoading } = useApi<any[]>('/resources/recommendations');
  const assign = useAction((b: { taskIds: string[]; ownerId: string }) => api('/tasks/bulk-assign', { method: 'POST', body: b }));
  if (isLoading) return <Loading />; if (!data?.length) return <Empty>אין המלצות כרגע</Empty>;
  return <div className="card"><ul className="list">{data.map(r => <li key={r.task.id}><span><b>{r.task.title}</b><div className="note">{r.task.owner ? `כעת: ${r.task.owner} (עומס יתר)` : 'ללא אחראי'}</div></span><span className="row">{r.candidates.map((c: any) => <button key={c.id} className="btn sm" onClick={() => assign.mutate({ taskIds: [r.task.id], ownerId: c.id })}>{c.name} · פנוי {hrs(c.free)} ש׳</button>)}</span></li>)}</ul></div>;
}
export function EmployeePage() {
  const { id } = useParams(); const { data: d, isLoading, error } = useApi<any>(`/employees/${id}`); const [task, setTask] = useState<string | null>(null);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const e = d.employee, w = d.load[0];
  return <><p className="note"><Link to="/people">עובדים</Link> ›</p><h1>{e.name}</h1><p className="sub">{e.title} · {e.fte}% משרה · מ-{date(e.startDate)}</p>
    <div className="kpis"><Kpi hero label="משימות פתוחות" value={d.openTasks.length} /><Kpi label="עומס השבוע" value={pct(w.ratio)} note={`${hrs(w.planned)} / ${hrs(w.capacity)} ש׳`} /><Kpi label="עמידה ביעדים" value={pct(d.onTimeRate)} />{e.cost != null && <Kpi label="עלות שעה" value={money(e.cost)} />}</div>
    <div className="grid g2"><div className="card"><h2>שעות לפי חודש</h2><Cols data={d.months.map((m: any) => ({ label: month(m.month), v: m.billable, v2: m.hours - m.billable }))} /></div>
      <div className="card"><h2>עומס 6 שבועות</h2><HBars fmt={r => pct(r.v)} rows={d.load.map((x: any) => ({ label: date(x.weekStart), v: x.ratio, max: 1.3, cls: x.ratio > 1.05 ? 'r' : '' }))} />{d.absences.map((a: any) => <Tag key={a.id} s={`${a.kind} ${date(a.startDate)}–${date(a.endDate)}`} cls="a" />)}</div></div>
    <div className="card" style={{ marginTop: 14 }}><h2>משימות פתוחות</h2><TaskTable rows={d.openTasks} onOpen={setTask} /></div>{task && <TaskModal id={task} onClose={() => setTask(null)} />}</>;
}
