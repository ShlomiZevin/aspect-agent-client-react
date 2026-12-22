/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from '../router';
import { api } from '../api';
import { useAction, useAi, alertBox } from '../hooks';
import { useAuth } from '../auth';
import { Kpi, Cols, HBars, Bar, Loading, ErrorBox, Tag, TaskTable, Empty, Modal } from '../components/ui';
import { kMoney, money, hrs, pct, month, date, addDays } from '../format';
import { TaskModal } from './Tasks';
import { LeadModal, ActivityModal, OppModal, QuoteModal } from './Sales';
import { Gantt } from './Projects';

const days = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5);
const short = (d: string) => date(d).replace(/\.\d+$/, '');
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
const Sec = ({ id, title, sub }: { id: string; title: string; sub?: ReactNode }) => <><h2 id={id} className="sec">{title}</h2>{sub && <p className="sub">{sub}</p>}</>;

export function Cockpit() {
  const [dd, setDd] = useState({ dept: '', emp: '' });
  const qs = new URLSearchParams(Object.entries(dd).filter(([, v]) => v)).toString();
  const { data: d, error, isLoading } = useQuery<any>({ queryKey: ['/dashboard/cockpit', dd.dept, dd.emp], queryFn: () => api(`/dashboard/cockpit${qs ? `?${qs}` : ''}`), placeholderData: keepPreviousData });
  const nav = useNavigate(); const { openAi } = useAi(); const { can } = useAuth();
  const [task, setTask] = useState<string | null>(null); const [lead, setLead] = useState<any>(null); const [act, setAct] = useState<any>(null); const [opp, setOpp] = useState<any>(null); const [quote, setQuote] = useState<any>(null); const [remindAsk, setRemindAsk] = useState(false);
  const remind = useAction(async (ids: string[]) => { const r = await api('/time/remind', { method: 'POST', body: { employeeIds: ids } }); alertBox(r.sent ? `נשלחה תזכורת ל-${r.sent} עובדים` : 'כולם כבר השלימו את הדיווח'); }, () => setRemindAsk(false));
  const snooze = useAction((l: any) => api(`/sales/leads/${l.id}`, { method: 'PATCH', body: { nextActionDue: addDays(l.nextActionDue > d.today ? l.nextActionDue : d.today, 7), lastActivityAt: l.lastActivityAt ?? null } }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const k = d.kpis, H = d.hours, hk = H.kpis, fin = !!d.finance, sales = !!d.sales, approver = can('time.approve');
  const drillEmp = (id: string, dept?: string | null) => { setDd({ dept: dept || dd.dept, emp: id }); jump('sec-hours'); };
  const drillDept = (dept: string) => { setDd({ dept, emp: '' }); jump('sec-hours'); };
  const prevM = d.revenueByMonth?.[d.revenueByMonth.length - 2]?.month;
  const openInsight = (i: any) => i.entityType === 'project' ? nav(`/projects/${i.entityId}`) : i.entityType === 'customer' ? nav(`/customers/${i.entityId}`) : i.entityType === 'employee' ? nav(`/people/${i.entityId}`) : i.link && nav(i.link);
  const chips: [string, string][] = [['sec-hours', 'שעות עובדים'], ['sec-proj', 'פרויקטים'], ['sec-sched', 'לוחות זמנים'], ...(fin ? [['sec-fin', 'כספים']] as [string, string][] : []), ['sec-anom', 'חריגות'], ...(sales ? [['sec-leads', `תזכורות לידים${d.sales.reminders ? ` (${d.sales.reminders})` : ''}`]] as [string, string][] : [])];
  const sel = { height: 36, border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--ink)' };
  const empsInDept = H.employees.filter((e: any) => !H.dept || e.department === H.dept);
  const thirdTitle = H.third.kind === 'project' ? 'לפי פרויקט – החודש' : H.third.kind === 'employee' ? 'לפי עובד – החודש (לחץ לפירוט)' : 'לפי מחלקה – החודש (לחץ לפירוט)';
  return <>
    <div className="row"><div><h1>{k.missingTimesheets} עובדים בלי דיווח מלא, {k.projectsAtRisk} פרויקטים בסיכון{sales ? `, ${k.salesReminders} תזכורות מכירה` : ''}</h1><p className="sub">תמונת מצב ל-{date(d.today)} · {k.lateTasks} משימות באיחור · {k.pendingApprovals} דיווחים ממתינים לאישור</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi('הכן סיכום יומי למנכ״ל לפי הסדר: דיווחי שעות של העובדים, מצב הפרויקטים ולוחות הזמנים, כספים וחריגות, ותזכורות מכירה. סיים בהמלצות לפעולה.')}>✦ סיכום יומי</button></div>
    <div className="chips jump">{chips.map(([id, l]) => <button key={id} onClick={() => jump(id)}>{l}</button>)}</div>

    {/* ---------- employee hours ---------- */}
    <Sec id="sec-hours" title="שעות עובדים" sub={`השבוע מ-${date(H.week[0])} · שבוע שעבר מ-${date(H.lastWeek[0])} · החודש ${month(H.month)} · השלמת דיווח בחברה ${pct(k.timesheetCompletion)}`} />
    <div className="row" style={{ marginBottom: 12, gap: 6 }}>
      <button className={`btn sm ${!H.dept && !H.emp ? 'pri' : ''}`} onClick={() => setDd({ dept: '', emp: '' })}>כל העובדים ({H.employees.length})</button>
      {H.dept && <><span className="note">›</span><button className={`btn sm ${!H.emp ? 'pri' : ''}`} onClick={() => setDd({ dept: H.dept, emp: '' })}>{H.dept}</button></>}
      {H.emp && <><span className="note">›</span><button className="btn sm pri">{H.empName}</button></>}
      <span className="sp" />
      <select aria-label="מחלקה" style={sel} value={H.dept} onChange={e => setDd({ dept: e.target.value, emp: '' })}><option value="">כל המחלקות</option>{H.departments.map((x: string) => <option key={x}>{x}</option>)}</select>
      <select aria-label="עובד" style={sel} value={H.emp} onChange={e => { const id = e.target.value; setDd({ dept: id ? H.employees.find((x: any) => x.id === id)?.department || H.dept : H.dept, emp: id }); }}><option value="">כל העובדים</option>{empsInDept.map((e: any) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
      {H.emp && can('people.read') && <button className="btn sm" onClick={() => nav(`/people/${H.emp}`)}>לכרטיס העובד ←</button>}
    </div>
    <div className="kpis">
      <Kpi hero label="דווחו השבוע" value={<>{hrs(hk.weekHours)} <small style={{ fontSize: 15 }}>/ {hrs(hk.weekExpected)}</small></>} note={hk.weekExpected ? `${pct(hk.weekHours / hk.weekExpected)} מהצפוי עד היום` : 'השבוע רק התחיל'} />
      <Kpi label="שבוע שעבר: השלימו דיווח" value={`${hk.lastWeekComplete}/${hk.lastWeekTotal}`} note={hk.lastWeekMissing.length ? <span className="bad">חסר: {hk.lastWeekMissing.join(', ')}</span> : 'כולם השלימו ✓'} to="/time" />
      <Kpi label="שעות החודש" value={<>{hrs(hk.monthHours)} <small style={{ fontSize: 15 }}>/ {hrs(hk.monthCapacity)}</small></>} note={`ניצול ${pct(hk.monthHours / (hk.monthCapacity || 1))} · ${pct(hk.monthBillable / (hk.monthHours || 1))} לחיוב`} />
      <Kpi label="ממתינים לאישור" value={hk.pending} note={`${hrs(hk.pendingHours)} שעות`} to={approver ? '/time?tab=approve' : '/time'} />
    </div>
    <div className="grid g3">
      <div className="card"><h3>שעות לפי שבוע</h3><Cols data={H.weekly.map((w: any) => ({ label: short(w.weekStart), v: w.billable, v2: w.internal }))} /><p className="note">כהה: לחיוב · אפור: פנימי</p></div>
      <div className="card"><h3>לפי לקוח – החודש</h3>{H.byCustomer.length ? <HBars rows={H.byCustomer.map((r: any) => ({ label: r.label, v: r.hours }))} /> : <Empty>אין דיווחים החודש</Empty>}
        <h3 style={{ marginTop: 12 }}>לפי סוג פעילות</h3>{H.byType.length ? <HBars rows={H.byType.map((r: any) => ({ label: r.label, v: r.hours }))} /> : <Empty />}</div>
      <div className="card"><h3>{thirdTitle}</h3>{H.third.rows.length ? <HBars rows={H.third.rows.map((r: any) => ({ label: r.label, v: r.hours, onClick: r.employeeId ? () => drillEmp(r.employeeId, H.dept) : r.department ? () => drillDept(r.department) : undefined }))} /> : <Empty />}</div>
    </div>
    {H.emp ? <div className="card" style={{ marginTop: 14 }}><h3>המשימות הפתוחות של {H.empName}</h3><TaskTable rows={H.tasks} onOpen={setTask} /></div>
      : <details key={H.dept} className="card" style={{ marginTop: 14 }} open={!!H.dept}><summary style={{ cursor: 'pointer', fontWeight: 700, minHeight: 32 }}>פירוט לפי עובד ({H.rows.length}) – לחץ על שורה לפירוט</summary>
        <div className="scroll tall" style={{ marginTop: 8 }}><table className="stack"><thead><tr><th>עובד</th><th className="n">השבוע</th><th>שבוע שעבר</th><th>החודש מול זמינות</th><th className="n">% לחיוב</th><th className="n">משימות פתוחות</th><th>עומס שבוע הבא</th></tr></thead><tbody>
          {H.rows.map((r: any) => { const u = r.month.utilization, nw = r.nextWeek; return <tr key={r.employeeId} className="click" onClick={() => drillEmp(r.employeeId, r.department)}>
            <td data-l="עובד"><b>{r.name}</b><div className="note">{[r.title, r.department].filter(Boolean).join(' · ')}</div></td>
            <td data-l="השבוע" className="n">{hrs(r.week)}<div className="note">מתוך {hrs(r.weekExpected)}</div></td>
            <td data-l="שבוע שעבר">{r.lastWeek.complete ? <Tag s={`הושלם · ${hrs(r.lastWeek.hours)}`} cls="g" /> : <Tag s={`חסר · ${hrs(r.lastWeek.hours)}/${r.lastWeek.expected}`} cls="r" />}</td>
            <td data-l="החודש מול זמינות"><Bar v={u} cls={u > 1.05 ? 'r' : u < 0.7 ? 'a' : ''} /><span className="note">{hrs(r.month.hours)} / {hrs(r.month.capacity)} · {pct(u)}</span></td>
            <td data-l="% לחיוב" className="n">{pct(r.month.billableRatio)}</td>
            <td data-l="משימות פתוחות" className="n">{r.open}{r.late ? <span className="bad"> ({r.late} באיחור)</span> : ''}</td>
            <td data-l="עומס שבוע הבא">{nw?.capacity ? <><Bar v={nw.ratio} cls={nw.ratio > 1.05 ? 'r' : ''} /><span className="note">{pct(nw.ratio)}</span></> : <span className="note">—</span>}</td></tr>; })}
        </tbody></table></div></details>}
    {approver && (k.missingTimesheets > 0 || k.pendingApprovals > 0) && <div className="row" style={{ marginTop: 8 }}>
      {k.missingTimesheets > 0 && <button className="btn sm" onClick={() => setRemindAsk(true)}>שליחת תזכורת דיווח ל-{k.missingTimesheets} עובדים</button>}
      {k.pendingApprovals > 0 && <button className="btn sm" onClick={() => nav('/time?tab=approve')}>לאישור {k.pendingApprovals} דיווחים</button>}</div>}

    {/* ---------- projects ---------- */}
    <Sec id="sec-proj" title="פרויקטים" sub={`${k.activeProjects} פעילים · ${k.projectsAtRisk} בסיכון · ממוינים לפי תאריך יעד`} />
    <div className="kpis">
      <Kpi label="פרויקטים פעילים" value={k.activeProjects} note={<span className="bad">{k.projectsAtRisk} בסיכון</span>} to="/projects" />
      <Kpi label="משימות פתוחות" value={k.openTasks} note={`${k.lateTasks} באיחור · ${k.criticalTasks} קריטיות`} to="/tasks" />
      <Kpi label="התחייבויות ב-7 ימים" value={d.commitments.length} />
      <Kpi label="ממתין להחלטת הנהלה" value={k.waitingManagement} to="/tasks" />
    </div>
    <div className="card scroll tall"><table className="stack"><thead><tr><th>פרויקט</th><th>התקדמות</th><th>שעות מול תקציב</th><th>אבן הדרך הבאה</th><th>יעד</th><th>מצב</th></tr></thead><tbody>
      {d.projects.map((p: any) => { const burn = p.hoursBudget ? p.hours / p.hoursBudget : 0, nm = p.nextMilestone, msLate = nm && nm.dueDate < d.today;
        return <tr key={p.id} className="click" onClick={() => nav(`/projects/${p.id}`)}>
          <td data-l="פרויקט"><b>{p.name}</b><div className="note">{p.customer ?? '—'} · {p.pm ?? '—'}</div></td>
          <td data-l="התקדמות"><Bar v={p.progress / 100} /><span className="note">{p.progress}%</span></td>
          <td data-l="שעות מול תקציב">{p.hoursBudget ? <><Bar v={burn} cls={burn > 1 ? 'r' : burn > p.progress / 100 + 0.15 ? 'a' : ''} /><span className={`note ${burn > 1 ? 'bad' : ''}`}>{hrs(p.hours)} / {p.hoursBudget} ש׳</span></> : <span className="note">{hrs(p.hours)} ש׳</span>}</td>
          <td data-l="אבן הדרך הבאה">{nm ? <><b className={msLate ? 'bad' : ''}>{nm.name}</b><div className={`note ${msLate ? 'bad' : ''}`}>{date(nm.dueDate)} · {msLate ? `באיחור ${days(nm.dueDate, d.today)} ימים` : `בעוד ${days(d.today, nm.dueDate)} ימים`}</div></> : <span className="note">—</span>}</td>
          <td data-l="יעד" className={p.endDate && p.endDate < d.today ? 'bad' : ''} style={{ whiteSpace: 'nowrap' }}>{date(p.endDate)}</td>
          <td data-l="מצב">{p.risks.length ? <span className="tag r" title={p.risks.join(' · ')}>{p.risks[0]}{p.risks.length > 1 ? ` +${p.risks.length - 1}` : ''}</span> : <Tag s="במסלול" cls="g" />}</td></tr>; })}
      {!d.projects.length && <tr><td colSpan={6}><Empty>אין פרויקטים פעילים</Empty></td></tr>}
    </tbody></table></div>
    <p className="note">פס שעות כתום: נוצלו יותר שעות ממה שההתקדמות מצדיקה · אדום: חריגה מהתקציב</p>

    {/* ---------- schedules ---------- */}
    <Sec id="sec-sched" title="לוחות זמנים" sub="אבני דרך ומשימות קריטיות בשבועיים הקרובים, ומה שכבר באיחור" />
    {d.projects.length > 0 && <div className="card scroll tall"><Gantt list={d.projects} onOpen={id => nav(`/projects/${id}`)} /></div>}
    <div className="grid g2" style={{ marginTop: 14 }}>
      <div className="card"><h3>בשבועיים הקרובים</h3><div className="tall"><ul className="list">{d.upcoming.map((c: any, n: number) => { const over = c.date < d.today;
        return <li key={n} style={{ cursor: 'pointer' }} onClick={() => c.taskId ? setTask(c.taskId) : nav(`/projects/${c.projectId}`)}><span><b className={over ? 'bad' : ''}>{c.taskId ? c.title : `◆ ${c.title.replace(/^אבן דרך: /, '')}`}</b><div className="note">{c.taskId ? `${c.customer ?? '—'} · ${c.owner ?? 'ללא אחראי'}` : `${c.project} · ${c.customer ?? '—'}`}</div></span><Tag s={date(c.date)} cls={over ? 'r' : c.date <= addDays(d.today, 3) ? 'a' : ''} /></li>; })}
        {!d.upcoming.length && <li className="empty">אין התחייבויות קרובות</li>}</ul></div></div>
      <div className="card"><h3>באיחור ({k.lateTasks})</h3><TaskTable rows={d.lateTasks} onOpen={setTask} />{k.lateTasks > 8 && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => nav('/tasks')}>לכל {k.lateTasks} המשימות</button>}</div>
    </div>

    {/* ---------- money ---------- */}
    {fin && <><Sec id="sec-fin" title="כספים" sub={`${d.finance.period ? `${month(d.finance.period[0])}–${month(d.finance.period[1])} · ` : ''}רווח גולמי על עבודת לקוחות`} />
      <div className="kpis">
        <Kpi hero label={`הכנסות ${prevM ? month(prevM) : 'חודש קודם'}`} value={kMoney(k.revenuePrevMonth)} to="/profit" />
        <Kpi label="MRR" value={kMoney(k.mrr)} note={`ARR ${kMoney(k.arr)}`} to="/profit" />
        <Kpi label="רווחיות גולמית" value={pct(d.finance.grossMargin)} note={`${kMoney(d.finance.grossProfit)} מתוך ${kMoney(d.finance.revenue)}`} to="/profit" />
        <Kpi label="שעות לקוח שלא חויבו החודש" value={hrs(d.finance.unbilledHours)} to="/profit" />
      </div>
      <div className="grid g2">
        <div className="card"><h3>הכנסות לפי חודש</h3><Cols fmt={kMoney} data={d.revenueByMonth.map((r: any) => ({ label: month(r.month), v: r.recurring, v2: r.other }))} /><p className="note">כהה: חוזרות · אפור: אבני דרך ושעות</p>
          <h3 style={{ marginTop: 12 }}>הכנסות לפי שותף</h3>{d.finance.byPartner.length ? <HBars fmt={r => kMoney(r.v)} rows={d.finance.byPartner.map((r: any) => ({ label: r.partner, v: r.amount }))} /> : <Empty />}</div>
        <div className="card"><h3>פרויקטים ברווחיות נמוכה (מתחת ל-25%)</h3><div className="tall"><ul className="list">{d.finance.lowMargin.map((x: any) => <li key={x.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/projects/${x.id}`)}><span><b>{x.name}</b><div className="note">הכנסות {money(x.revenue)} · עלות {money(x.cost)}</div></span><b className="bad">{pct(x.margin)}</b></li>)}
          {!d.finance.lowMargin.length && <li className="empty">אין</li>}</ul></div></div>
      </div></>}

    {/* ---------- anomalies ---------- */}
    <Sec id="sec-anom" title="חריגות" sub="זוהו אוטומטית מתוך השעות, המשימות והתקציבים" />
    <div className="grid g2">
      <div className="card"><h3>✦ חריגות שזוהו ({d.insights.length})</h3><div className="tall">{d.insights.length ? d.insights.slice(0, 10).map((i: any, n: number) => <div key={n} className={`insight ${i.severity === 'high' ? 'r' : 'a'}`}>{i.text} {(i.entityType || i.link) && <a onClick={() => openInsight(i)}>לפרטים</a>}<div className="note">מבוסס על: {i.basedOn}</div></div>) : <Empty>לא זוהו חריגות 🎉</Empty>}</div></div>
      <div className="card"><h3>חריגה מתקציב ובנקי שעות</h3><ul className="list">
        {d.overBudget.map((p: any) => <li key={p.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/projects/${p.id}`)}><span><b>{p.name}</b><div className="note">{hrs(p.hours)} מתוך {p.hoursBudget} שעות</div></span><b className="bad">{pct(p.ratio)}</b></li>)}
        {d.banks.map((b: any) => <li key={b.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/customers/${b.id}`)}><span><b>{b.name}</b><div className="note">בנק שעות: {hrs(b.used)} מתוך {b.bank}</div></span><b className={b.ratio > 1 ? 'bad' : 'warn'}>{pct(b.ratio)}</b></li>)}
        {!d.overBudget.length && !d.banks.length && <li className="empty">אין חריגות</li>}</ul></div>
    </div>
    <div className="grid g2" style={{ marginTop: 14 }}>
      <div className="card"><h3>ניצול משאבים – חודש קודם</h3><HBars fmt={r => pct(r.v)} rows={d.utilization.map((u: any) => ({ label: u.name, v: u.utilization, max: 1.2, cls: u.utilization > 1.05 ? 'r' : u.utilization < 0.7 ? 'a' : '', onClick: () => nav(`/people/${u.employeeId}`) }))} /><p className="note">מדד תומך ניהול בלבד</p></div>
      <div className="card"><h3>ממתין להחלטת הנהלה</h3><TaskTable rows={d.waitingManagement} onOpen={setTask} /></div>
    </div>

    {/* ---------- sales reminders ---------- */}
    {sales && <><Sec id="sec-leads" title="תזכורות ללידים ומכירות" sub={`${d.sales.reminders} דורשות טיפול עכשיו`} />
      <div className="grid g2">
        <div className="card"><h3>פעולות מתוכננות עד {date(d.sales.weekEnd)}</h3><div className="tall"><ul className="list">{d.sales.leadReminders.map((l: any) => <li key={l.id} style={{ flexWrap: 'wrap', rowGap: 6 }}>
          <span style={{ flex: '1 1 200px', minWidth: 0 }}><b>{l.company}</b>{(l.nextActionType || l.nextAction) && <> · {l.nextActionType && <b>{l.nextActionType}</b>}{l.nextActionType && l.nextAction ? ': ' : ''}{l.nextAction}</>}
            <div className="note"><When l={l} today={d.today} /> · {l.status}{l.nextStage ? ` → ${l.nextStage}` : ''} · {l.ownerName ?? '—'}</div></span>
          <span className="row" style={{ flexWrap: 'nowrap', gap: 4, marginInlineStart: 'auto' }}><button className="btn sm pri" onClick={() => setAct(l)}>✓ בוצע</button><button className="btn sm" disabled={snooze.isPending} onClick={() => snooze.mutate(l)}>+שבוע</button><button className="btn sm" onClick={() => setLead(l)}>פתיחה</button></span></li>)}
          {!d.sales.leadReminders.length && <li className="empty">אין פעולות מתוכננות לשבוע הקרוב</li>}</ul></div>
          {d.sales.noNextAction.length > 0 && <p className="note warn">{d.sales.noNextAction.length} לידים פעילים בלי פעולה הבאה: {d.sales.noNextAction.map((l: any) => l.company).join(', ')}</p>}</div>
        <div className="card"><h3>עסקאות ללא התקדמות מעל שבועיים</h3><ul className="list">{d.sales.stalled.map((o: any) => <li key={o.id} style={{ cursor: 'pointer' }} onClick={() => setOpp(o)}><span><b>{o.name}</b><div className="note">{o.stage} · פעילות אחרונה לפני {o.idleDays} ימים{o.blockers ? ` · ${o.blockers}` : ''}</div></span><span className="note">{money(o.setupAmount)}</span></li>)}
          {!d.sales.stalled.length && <li className="empty">אין</li>}</ul>
          <h3 style={{ marginTop: 12 }}>הצעות מחיר שממתינות לתשובה מעל שבוע</h3><ul className="list">{d.sales.quotesFollowUp.map((q: any) => <li key={q.id} style={{ cursor: 'pointer' }} onClick={() => setQuote(q)}><span><b>{q.number}</b>{q.opportunity ? ` · ${q.opportunity}` : ''}<div className="note">נשלחה לפני {q.sentDays} ימים</div></span><Tag s="Follow-up" cls="a" /></li>)}
          {!d.sales.quotesFollowUp.length && <li className="empty">אין</li>}</ul></div>
      </div></>}

    {task && <TaskModal id={task} onClose={() => setTask(null)} />}
    {lead && <LeadModal l={lead} onClose={() => setLead(null)} />}{act && <ActivityModal l={act} onClose={() => setAct(null)} />}
    {opp && <OppModal o={opp} onClose={() => setOpp(null)} />}{quote && <QuoteModal q={quote} onClose={() => setQuote(null)} />}
    {remindAsk && <Modal title="שליחת תזכורת דיווח שעות" onClose={() => setRemindAsk(false)} footer={<><button className="btn pri" disabled={remind.isPending} onClick={() => remind.mutate(d.remind.employeeIds)}>שליחה</button><button className="btn" onClick={() => setRemindAsk(false)}>ביטול</button></>}>
      <p>תישלח התראה על דיווח חסר לשבוע שעבר ל-{d.remind.names.length} עובדים:</p><p className="note">{d.remind.names.join(', ')}</p></Modal>}
  </>;
}

/** When the lead's next step is due: late (red) / today (amber) / date. */
function When({ l, today }: { l: any; today: string }) {
  if (!l.nextActionDue) return <span className="warn">ללא תאריך</span>;
  const due = l.nextActionDue;
  return <span className={due < today ? 'bad' : due === today ? 'warn' : undefined}>{due < today ? `באיחור ${days(due, today)} ימים · ` : due === today ? 'היום · ' : ''}{date(due)}{l.nextActionTime ? ` ${l.nextActionTime}` : ''}</span>;
}
