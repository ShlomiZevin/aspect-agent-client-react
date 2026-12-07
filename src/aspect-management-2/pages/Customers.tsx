/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate, useParams, Link } from '../router';
import { api, download } from '../api';
import { useApi, useAction, useAi } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Kpi, Tag, Bar, Cols, Loading, ErrorBox, TaskTable } from '../components/ui';
import { MODELS, money, kMoney, hrs, pct, month } from '../format';
import { TaskModal } from './Tasks';

export function Customers() {
  const { data, isLoading, error } = useApi<any[]>('/customers'); const nav = useNavigate(); const { can } = useAuth(); const [q, setQ] = useState(''); const [edit, setEdit] = useState<any>(null);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const fin = can('finance.read'); const list = data!.filter(c => !q || c.name.includes(q) || (c.industry ?? '').includes(q));
  return <><div className="row"><div><h1>לקוחות</h1><p className="sub">{list.length} לקוחות</p></div><span className="sp" />{(can('ops.write.all') || can('sales')) && <button className="btn pri" onClick={() => setEdit({})}>+ לקוח חדש</button>}<button className="btn" onClick={() => download('/export/customers.csv', 'customers.csv')}>ייצוא</button></div>
    <div className="filters"><input type="search" placeholder="סינון" value={q} onChange={e => setQ(e.target.value)} /></div>
    <div className="card scroll"><table className="stack"><thead><tr><th>לקוח</th><th>תחום</th><th>סטטוס</th><th>מנהל לקוח</th><th>מודל</th><th className="n">פרויקטים</th><th className="n">משימות פתוחות</th><th className="n">שעות</th>{fin && <><th className="n">הכנסות</th><th className="n">רווחיות</th></>}</tr></thead><tbody>
      {list.map(c => <tr key={c.id} className="click" onClick={() => nav(`/customers/${c.id}`)}><td><b>{c.name}</b></td><td>{c.industry}</td><td><Tag s={c.status} /></td><td>{c.accountManager}</td><td>{c.engagementModel}</td><td className="n">{c.activeProjects}</td><td className="n">{c.openTasks}</td><td className="n">{hrs(c.hours)}</td>{fin && <><td className="n">{money(c.revenue)}</td><td className={`n ${c.margin != null && c.margin < 0.25 ? 'bad' : ''}`}>{pct(c.margin)}</td></>}</tr>)}
    </tbody></table></div>{edit && <CustomerModal c={edit} onClose={() => setEdit(null)} />}</>;
}

function CustomerModal({ c, onClose }: { c: any; onClose: () => void }) {
  const emps = useApi<any[]>('/employees'); const [v, setV] = useState<any>({ status: 'פעיל', engagementModel: 'פרויקט', ...c, products: (c.products ?? []).join(', ') });
  const save = useAction(() => { const body = { name: v.name, industry: v.industry, status: v.status, accountManagerId: v.accountManagerId || null, engagementModel: v.engagementModel, sla: v.sla, notes: v.notes, products: String(v.products || '').split(',').map((s: string) => s.trim()).filter(Boolean) }; return c.id ? api(`/customers/${c.id}`, { method: 'PATCH', body }) : api('/customers', { method: 'POST', body }); }, onClose);
  const inp = (k: string) => <input value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} />;
  return <Modal title={c.id ? 'עריכת לקוח' : 'לקוח חדש'} onClose={onClose} footer={<button className="btn pri" disabled={!v.name} onClick={() => save.mutate(undefined)}>שמירה</button>}>
    <div className="fx"><Field label="שם החברה *">{inp('name')}</Field><Field label="תחום">{inp('industry')}</Field>
      <Field label="סטטוס"><select value={v.status} onChange={e => setV({ ...v, status: e.target.value })}>{['פעיל', 'בסיכון', 'לא פעיל'].map(s => <option key={s}>{s}</option>)}</select><div className="note">רוצה למחוק לקוח? בוחרים כאן "לא פעיל" ושומרים.</div></Field>
      <Field label="מודל התקשרות"><select value={v.engagementModel} onChange={e => setV({ ...v, engagementModel: e.target.value })}>{MODELS.map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="מנהל לקוח"><select value={v.accountManagerId ?? ''} onChange={e => setV({ ...v, accountManagerId: e.target.value })}><option value="">—</option>{(emps.data ?? []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
      <Field label="SLA">{inp('sla')}</Field><Field label="מוצרים (מופרד בפסיק)" wide>{inp('products')}</Field><Field label="הערות" wide><textarea value={v.notes ?? ''} onChange={e => setV({ ...v, notes: e.target.value })} /></Field></div>
    <p className="note">תעריפים, חוזים ובנקי שעות מנוהלים ע״י כספים (טבלאות contracts / customer_rates).</p></Modal>;
}

export function CustomerPage() {
  const { id } = useParams(); const { data: d, isLoading, error } = useApi<any>(`/customers/${id}`); const { can } = useAuth(); const nav = useNavigate(); const { openAi } = useAi();
  const [task, setTask] = useState<string | null | 'new'>(null); const [edit, setEdit] = useState(false);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const c = d.customer, p = d.profit;
  return <><p className="note"><Link to="/customers">לקוחות</Link> ›</p>
    <div className="row"><div><h1>{c.name}</h1><p className="sub">{c.industry} · <Tag s={c.status} /> · מנהל לקוח: {d.accountManager ?? '—'} · {c.engagementModel}</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi(`הכן סיכום פעילות ללקוח ${c.name}: פרויקטים, שעות, משימות פתוחות, סיכונים והמלצות.`)}>✦ סיכום ללקוח</button>{(can('ops.write.all') || can('sales')) && <button className="btn" onClick={() => setEdit(true)}>עריכה</button>}<button className="btn pri" onClick={() => setTask('new')}>+ משימה</button></div>
    <div className="kpis">{p && <><Kpi hero label="הכנסות" value={money(p.revenue)} /><Kpi label="רווח גולמי" value={money(p.grossProfit)} note={`שיעור ${pct(p.margin)}`} /></>}
      <Kpi label="משימות פתוחות" value={d.openTasks.length} note={`${d.openTasks.filter((t: any) => t.late).length} באיחור`} />
      {d.hoursBank ? <Kpi label="בנק שעות" value={pct(d.hoursBank.ratio)} note={`${hrs(d.hoursBank.used)} מתוך ${d.hoursBank.bank}`} /> : <Kpi label="פרויקטים" value={d.projects.length} />}</div>
    <div className="grid g3">
      <div className="card"><h2>פרטים</h2><dl className="kv"><dt>מוצרים</dt><dd>{c.products.map((x: string) => <span key={x} className="tag">{x}</span>)}</dd><dt>SLA</dt><dd>{c.sla || '—'}</dd><dt>הערות</dt><dd>{c.notes || '—'}</dd></dl>
        <h3 style={{ marginTop: 12 }}>אנשי קשר</h3><ul className="list">{c.contacts.map((x: any) => <li key={x.id}><span><b>{x.name}</b><div className="note">{x.role}</div></span><span className="note">{x.email}</span></li>)}</ul></div>
      <div className="card"><h2>שעות לפי חודש</h2><Cols data={d.hoursByMonth.map((r: any) => ({ label: month(r.month), v: r.hours }))} />{d.revenueByMonth && <><h3 style={{ marginTop: 12 }}>הכנסות</h3><Cols fmt={kMoney} data={d.revenueByMonth.map((r: any) => ({ label: month(r.month), v: r.amount }))} /></>}</div>
      <div className="card"><h2>סיכונים</h2>{d.projects.flatMap((pp: any) => pp.risks.map((r: string) => <div key={pp.id + r} className="insight r">{pp.name}: {r}</div>))}{d.hoursBank && d.hoursBank.ratio > 0.9 && <div className="insight r">צריכת {pct(d.hoursBank.ratio)} מבנק השעות</div>}</div>
    </div>
    <div className="card" style={{ marginTop: 14 }}><h2>פרויקטים</h2><table className="stack"><tbody>{d.projects.map((pp: any) => <tr key={pp.id} className="click" onClick={() => nav(`/projects/${pp.id}`)}><td><b>{pp.name}</b></td><td><Tag s={pp.status} /></td><td><Bar v={pp.progress / 100} /></td></tr>)}</tbody></table></div>
    <div className="card" style={{ marginTop: 14 }}><h2>משימות פתוחות</h2><TaskTable rows={d.openTasks} onOpen={setTask} noCustomer /></div>
    {task && <TaskModal id={task === 'new' ? null : task} defaults={{ customerId: c.id }} onClose={() => setTask(null)} />}
    {edit && <CustomerModal c={c} onClose={() => setEdit(false)} />}</>;
}
