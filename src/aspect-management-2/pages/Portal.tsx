/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useEffect, useState } from 'react';
import { useNavigate } from '../router';
import { useApi, useAi } from '../hooks';
import { Bar, Loading, ErrorBox, TaskTable } from '../components/ui';
import { hrs, pct } from '../format';
import { TaskModal } from './Tasks';
import { TimeModal } from './Timesheet';

export function Portal() {
  const { data: d, error, isLoading } = useApi<any>('/portal'); const nav = useNavigate(); const { openAi } = useAi();
  const [task, setTask] = useState<string | null | 'new'>(null); const [time, setTime] = useState<any>(null);
  const [timer, setTimer] = useState<{ start: number; taskId: string } | null>(() => JSON.parse(localStorage.getItem('aspect.timer') || 'null'));
  const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i); }, []);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const all = [...d.today, ...d.week];
  // eslint-disable-next-line react-hooks/purity -- the running timer shows elapsed time; reading the clock is the point
  const secs = timer ? Math.floor((Date.now() - timer.start) / 1000) : 0;
  const startStop = (taskId: string) => {
    if (!timer) { const t = { start: Date.now(), taskId }; localStorage.setItem('aspect.timer', JSON.stringify(t)); setTimer(t); return; }
    const hours = Math.max(0.25, Math.round(secs / 900) / 4); localStorage.removeItem('aspect.timer'); setTimer(null);
    const t = all.find(x => x.id === timer.taskId); setTime({ hours, taskId: timer.taskId, description: t?.title ?? '', source: 'timer' });
  };
  return <>
    <div className="row"><div><h1>שלום {d.me.name.split(' ')[0]}</h1><p className="sub">{d.me.title} · {d.today.length} משימות להיום · {d.late.length} באיחור</p></div><span className="sp" /><button className="btn" onClick={() => setTask('new')}>+ משימה</button><button className="btn pri" onClick={() => setTime({})}>+ דיווח שעות</button></div>
    <div className="grid g3">
      <div className="card"><h2>טיימר</h2><TimerBox secs={secs} running={!!timer} tasks={all} onToggle={startStop} /></div>
      <div className="card"><h2>שעות החודש</h2><div className="kpi" style={{ border: 0, padding: 0 }}><b>{hrs(d.month.hours)} <small style={{ fontSize: 15, color: 'var(--mute)' }}>/ {hrs(d.month.capacity)}</small></b></div><Bar v={d.month.utilization} /><p className="note">לחיוב {pct(d.month.billableRatio)} · שבוע שעבר: {d.lastWeek.complete ? <span className="good">הושלם ✓</span> : <span className="bad">חסר ({hrs(d.lastWeek.hours)}/{d.lastWeek.expected})</span>}</p></div>
      <div className="card"><h2>התראות</h2><ul className="list">{d.notifications.map((n: any) => <li key={n.id}>{n.title}</li>)}{!d.notifications.length && <li className="empty">אין התראות חדשות</li>}</ul></div>
    </div>
    <div className="card" style={{ marginTop: 14 }}><div className="row"><h2>המשימות שלי להיום</h2><span className="sp" /><button className="btn sm ai" onClick={() => openAi('תעדף לי את המשימות הפתוחות שלי להיום ולשבוע, עם נימוק קצר.')}>✦ תעדף לי</button></div><TaskTable rows={d.today} onOpen={setTask} /></div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <div className="card"><h2>משימות השבוע</h2><TaskTable rows={d.week} onOpen={setTask} noCustomer /></div>
      <div className="card"><h2>פרויקטים שלי</h2><ul className="list">{d.projects.map((p: any) => <li key={p.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/projects/${p.id}`)}><b>{p.name}</b><span style={{ width: 120 }}><Bar v={p.progress / 100} /></span></li>)}</ul>
        {d.pendingApprovals > 0 && <p><button className="btn" onClick={() => nav('/time?tab=approve')}>{d.pendingApprovals} דיווחים ממתינים לאישורך</button></p>}</div>
    </div>
    {task && <TaskModal id={task === 'new' ? null : task} defaults={{ ownerId: d.me.id }} onClose={() => setTask(null)} />}
    {time && <TimeModal initial={time} onClose={() => setTime(null)} />}
  </>;
}
function TimerBox({ secs, running, tasks, onToggle }: { secs: number; running: boolean; tasks: any[]; onToggle: (id: string) => void }) {
  const [sel, setSel] = useState('');
  const f = (n: number) => String(Math.floor(n)).padStart(2, '0');
  return <div className="timer"><b>{f(secs / 3600)}:{f(secs / 60 % 60)}:{f(secs % 60)}</b>
    {!running && <select value={sel} onChange={e => setSel(e.target.value)} style={{ height: 40, borderRadius: 9, border: '1px solid var(--line)', background: 'var(--bg)' }}><option value="">בחר משימה…</option>{tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select>}
    <button className="btn pri" onClick={() => onToggle(sel)}>{running ? 'עצירה ודיווח' : 'הפעלה'}</button></div>;
}
