/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useNavigate } from '../router';
import { useApi, useAi } from '../hooks';
import { Kpi, Cols, HBars, Loading, ErrorBox, Tag, TaskTable } from '../components/ui';
import { kMoney, pct, month, date } from '../format';
import { useState } from 'react';
import { TaskModal } from './Tasks';

export function Cockpit() {
  const { data: d, error, isLoading } = useApi<any>('/dashboard/cockpit'); const nav = useNavigate(); const { openAi } = useAi(); const [task, setTask] = useState<string | null>(null);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const k = d.kpis;
  return <>
    <div className="row"><div><h1>{k.lateTasks} משימות באיחור ו-{k.projectsAtRisk} פרויקטים בסיכון</h1><p className="sub">תמונת מצב ל-{date(d.today)} · השלמת דיווחי שעות {pct(k.timesheetCompletion)} · {k.waitingManagement} החלטות ממתינות להנהלה</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi('הכן סיכום פעילות יומי למנכ״ל: מה דורש את תשומת לבי היום, חריגות, סיכונים והמלצות.')}>✦ סיכום יומי</button></div>
    <div className="kpis">
      {k.mrr != null ? <Kpi hero label="הכנסות חודש קודם" value={kMoney(k.revenuePrevMonth)} note={`MRR ${kMoney(k.mrr)} · ARR ${kMoney(k.arr)}`} to="/profit" /> : <Kpi hero label="משימות באיחור" value={k.lateTasks} to="/tasks" />}
      <Kpi label="פרויקטים פעילים" value={k.activeProjects} note={<span className="bad">{k.projectsAtRisk} בסיכון</span>} to="/projects" />
      <Kpi label="משימות פתוחות" value={k.openTasks} note={`${k.lateTasks} באיחור · ${k.criticalTasks} קריטיות`} to="/tasks" />
      <Kpi label="התחייבויות ב-7 ימים" value={d.commitments.length} />
      <Kpi label="ממתין להחלטת הנהלה" value={k.waitingManagement} to="/tasks" />
      <Kpi label="דיווחי שעות הושלמו" value={pct(k.timesheetCompletion)} to="/time" />
    </div>
    <div className="grid g2">
      {d.revenueByMonth && <div className="card"><h2>הכנסות לפי חודש</h2><Cols fmt={kMoney} data={d.revenueByMonth.map((r: any) => ({ label: month(r.month), v: r.recurring, v2: r.other }))} /><p className="note">כהה: חוזרות · אפור: אבני דרך ושעות</p></div>}
      <div className="card"><h2>שעות לחיוב מול פנימיות</h2><Cols data={d.hoursByMonth.map((r: any) => ({ label: month(r.month), v: r.billable, v2: r.internal }))} /></div>
    </div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <div className="card"><h2>✦ חריגות שזוהו</h2>{d.insights.map((i: any, n: number) => <div key={n} className={`insight ${i.severity === 'high' ? 'r' : 'a'}`}>{i.text} {i.entityType === 'project' && <a onClick={() => nav(`/projects/${i.entityId}`)}>לפרטים</a>}{i.entityType === 'customer' && <a onClick={() => nav(`/customers/${i.entityId}`)}>לפרטים</a>}<div className="note">מבוסס על: {i.basedOn}</div></div>)}</div>
      <div className="card"><h2>התחייבויות קרובות</h2><ul className="list">{d.commitments.map((c: any, n: number) => <li key={n} style={{ cursor: 'pointer' }} onClick={() => c.taskId ? setTask(c.taskId) : nav(`/projects/${c.projectId}`)}><span><b>{c.title}</b><div className="note">{c.customer}</div></span><Tag s={date(c.date)} cls="a" /></li>)}</ul></div>
    </div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <div className="card"><h2>ניצול משאבים – חודש קודם</h2><HBars fmt={r => pct(r.v)} rows={d.utilization.map((u: any) => ({ label: u.name, v: u.utilization, max: 1.2, cls: u.utilization > 1.05 ? 'r' : u.utilization < 0.7 ? 'a' : '', onClick: () => nav(`/people/${u.employeeId}`) }))} /><p className="note">מדד תומך ניהול בלבד</p></div>
      <div className="card"><h2>ממתין להחלטת הנהלה</h2><TaskTable rows={d.waitingManagement} onOpen={setTask} /></div>
    </div>
    {task && <TaskModal id={task} onClose={() => setTask(null)} />}
  </>;
}
