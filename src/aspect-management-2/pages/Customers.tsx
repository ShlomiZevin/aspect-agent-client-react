/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useRef, useState } from 'react';
import { useNavigate, useParams, Link } from '../router';
import { api } from '../api';
import { useApi, useAction, useAi } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Kpi, Tag, Bar, Cols, HBars, Loading, ErrorBox, TaskTable, Empty } from '../components/ui';
import { DataGrid, type GridCol } from '../components/DataGrid';
import { MODELS, money, kMoney, hrs, pct, month, date as fdate } from '../format';
import { PRODUCTS } from '../catalog';
import { TaskModal } from './Tasks';

const CUST_STATUSES = ['פעיל', 'בסיכון', 'לא פעיל', 'פנימי'];
const csvCell = (v: unknown) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** A CSV Excel opens in Hebrew (UTF-8 with BOM). */
function saveCsv(name: string, rows: unknown[][]) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}
/** "3 פרויקטים, 120 דיווחים ו-2 משימות" */
const heCount = (parts: [number, string][]) => { const p = parts.filter(([n]) => n).map(([n, w]) => `${n} ${w}`); return p.length > 1 ? `${p.slice(0, -1).join(', ')} ו-${p[p.length - 1]}` : (p[0] ?? ''); };

export function Customers() {
  const { data, isLoading, error } = useApi<any[]>('/customers'); const partners = useApi<any[]>('/partners'); const nav = useNavigate(); const { can } = useAuth(); const [edit, setEdit] = useState<any>(null); const [del, setDel] = useState<any>(null);
  const fin = can('finance.read'); const prof = useApi<any>(fin ? '/finance/profitability' : null); const shown = useRef<any[]>([]);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const direct = partners.data?.find(p => p.isDirect)?.name; const writer = can('ops.write.all') || can('sales') || can('finance.read') || can('admin');
  const cols: GridCol<any>[] = [
    { key: 'name', label: 'לקוח', get: c => c.name, cell: c => <b>{c.name}</b> },
    { key: 'partner', label: 'שותף', type: 'cat', get: c => c.partner, cell: c => c.partner && <Tag s={c.partner} cls={c.partner === direct ? '' : 'b'} /> },
    { key: 'industry', label: 'תחום', type: 'cat', get: c => c.industry },
    { key: 'status', label: 'סטטוס', type: 'cat', get: c => c.status, cell: c => <Tag s={c.status} /> },
    { key: 'am', label: 'מנהל לקוח', type: 'cat', get: c => c.accountManager },
    { key: 'model', label: 'מודל', type: 'cat', get: c => c.engagementModel },
    { key: 'projects', label: 'פרויקטים', type: 'num', get: c => c.activeProjects },
    { key: 'tasks', label: 'משימות פתוחות', type: 'num', get: c => c.openTasks },
    { key: 'hours', label: 'שעות', type: 'num', get: c => c.hours, cell: c => hrs(c.hours) },
    ...(fin ? [{ key: 'rev', label: 'הכנסות', type: 'num', get: (c: any) => c.revenue, cell: (c: any) => money(c.revenue) } as GridCol<any>,
      { key: 'margin', label: 'רווחיות', type: 'num', placeholder: '<25%', get: (c: any) => c.margin, cell: (c: any) => <span className={c.margin != null && c.margin < 0.25 ? 'bad' : ''}>{pct(c.margin)}</span> } as GridCol<any>] : []),
    ...(writer ? [{ key: 'act', label: '', filter: false, get: () => '', cell: (c: any) => <CustomerActions c={c} onEdit={() => setEdit(c)} onDelete={() => setDel(c)} /> } as GridCol<any>] : []),
  ];
  // "ייצוא ל-Excel": the grid exactly as shown — its filter, its sort, its columns.
  const exportShown = () => { const cs = cols.filter(c => c.key !== 'act'); saveCsv('customers.csv', [cs.map(c => c.label), ...shown.current.map(r => cs.map(c => { const v = c.get(r); return c.key === 'margin' ? (v == null ? '' : Math.round(Number(v) * 100) + '%') : c.key === 'hours' || c.key === 'rev' ? Math.round(Number(v || 0) * 10) / 10 : v; }))]); };
  return <><div className="row"><div><h1>לקוחות</h1><p className="sub">{data!.length} לקוחות{fin && prof.data ? ` · MRR ${kMoney(prof.data.totals.mrr)}` : ''} · לחיצה על כותרת עמודה ממיינת, והשורה שמתחתיה מסננת</p></div><span className="sp" />{(can('ops.write.all') || can('sales') || can('admin')) && <button className="btn pri" onClick={() => setEdit({})}>+ לקוח חדש</button>}<button className="btn" onClick={exportShown}>ייצוא ל-Excel</button></div>
    <DataGrid cols={cols} rows={data!} rowKey={c => c.id} onRow={c => nav(`/customers/${c.id}`)} listRef={shown} />
    {edit && <CustomerModal c={edit} onClose={() => setEdit(null)} />}
    {del && <DeleteCustomer c={del} onClose={() => setDel(null)} />}</>;
}

/** Row buttons (customers list and the settings screen): עריכה / לא פעיל ↔ הפעלה / מחיקה. The internal customer: edit only. */
export function CustomerActions({ c, onEdit, onDelete }: { c: any; onEdit: () => void; onDelete: () => void }) {
  const { can } = useAuth(); const internal = c.isInternal || c.status === 'פנימי';
  const off = useAction(() => api(`/customers/${c.id}`, { method: 'PATCH', body: { status: c.status === 'לא פעיל' ? 'פעיל' : 'לא פעיל' } }));
  return <span className="row" style={{ flexWrap: 'nowrap', gap: 4 }} onClick={e => e.stopPropagation()}><button className="btn sm" onClick={onEdit}>עריכה</button>
    {!internal && <button className="btn sm" disabled={off.isPending} onClick={() => off.mutate(undefined)}>{c.status === 'לא פעיל' ? 'הפעלה' : 'לא פעיל'}</button>}
    {!internal && (can('ops.write.all') || can('admin')) && <button className="btn sm danger" onClick={onDelete}>מחיקה</button>}</span>;
}

/** Delete only a customer nothing points at; otherwise offer "לא פעיל" (the server says the same with a 409). */
export function DeleteCustomer({ c, onClose }: { c: any; onClose: () => void }) {
  const r = c.refs ?? {}; const used = heCount([[r.projects, 'פרויקטים'], [r.time, 'דיווחים'], [r.tasks, 'משימות'], [r.opportunities, 'הזדמנויות מכירה'], [r.revenue, 'רישומי הכנסה']]);
  const del = useAction(() => api(`/customers/${c.id}`, { method: 'DELETE' }), onClose);
  const off = useAction(() => api(`/customers/${c.id}`, { method: 'PATCH', body: { status: 'לא פעיל' } }), onClose);
  return <Modal title={`מחיקת לקוח · ${c.name}`} onClose={onClose} footer={used
    ? <>{c.status !== 'לא פעיל' && <button className="btn pri" disabled={off.isPending} onClick={() => off.mutate(undefined)}>סימון "לא פעיל"</button>}<button className="btn" onClick={onClose}>ביטול</button></>
    : <><button className="btn danger" disabled={del.isPending} onClick={() => del.mutate(undefined)}>מחיקה</button><button className="btn" onClick={onClose}>ביטול</button></>}>
    {used ? <p>יש {used}, ולכן אי אפשר למחוק. "לא פעיל" מסתיר את הלקוח מהרשימות ושומר את כל ההיסטוריה.</p> : <p>למחוק את {c.name}? אי אפשר לבטל.</p>}</Modal>;
}

/** Add / edit a customer (customers list, customer page, settings). Rate, monthly fee and hours bank: finance or ops only. */
export function CustomerModal({ c, onClose }: { c: any; onClose: () => void }) {
  const { can } = useAuth(); const moneyOk = can('finance.read') || can('ops.write.all');
  const emps = useApi<any[]>('/employees/names'); const partners = useApi<any[]>('/partners');
  const [init] = useState<any>(() => { const ct = c.contacts?.[0]; return { status: 'פעיל', engagementModel: 'פרויקט', ...c, products: (c.products ?? []).join(', '), rate: c.rate || '', monthly: c.monthly || '', bank: c.bank ?? '', cName: ct?.name ?? '', cRole: ct?.role ?? '', cEmail: ct?.email ?? '' }; });
  const [v, setV] = useState<any>(init);
  const save = useAction(() => {
    const body: any = { name: v.name.trim(), partnerId: v.partnerId || undefined, industry: v.industry, status: v.status, accountManagerId: v.accountManagerId || null, engagementModel: v.engagementModel, sla: v.sla, notes: v.notes, products: String(v.products || '').split(',').map((s: string) => s.trim()).filter(Boolean) };
    // only what changed: a field that was never shown or touched must not wipe the stored terms
    if (moneyOk) for (const k of ['rate', 'monthly', 'bank']) if (String(v[k] ?? '') !== String(init[k] ?? '')) body[k] = v[k] === '' ? null : Number(v[k]);
    if (v.cName !== init.cName || v.cRole !== init.cRole || v.cEmail !== init.cEmail) body.contact = v.cName.trim() ? { name: v.cName.trim(), role: v.cRole || null, email: v.cEmail || null } : null;
    return c.id ? api(`/customers/${c.id}`, { method: 'PATCH', body }) : api('/customers', { method: 'POST', body });
  }, onClose);
  const inp = (k: string, type = 'text', ltr = false) => <input type={type} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} dir={ltr ? 'ltr' : undefined} />;
  const internal = c.isInternal || c.status === 'פנימי';
  return <Modal title={c.id ? 'עריכת לקוח' : 'לקוח חדש'} onClose={onClose} footer={<button className="btn pri" disabled={!v.name || v.name.trim().length < 2 || save.isPending} onClick={() => save.mutate(undefined)}>שמירה</button>}>
    <div className="fx"><Field label="שם החברה *">{inp('name')}</Field><Field label="תחום פעילות">{inp('industry')}</Field>
      <Field label="סטטוס"><select value={v.status} onChange={e => setV({ ...v, status: e.target.value })}>{CUST_STATUSES.filter(s => !(internal && s === 'לא פעיל')).map(s => <option key={s}>{s}</option>)}</select><div className="note">רוצה למחוק לקוח? בוחרים כאן "לא פעיל" ושומרים.</div></Field>
      <Field label="מנהל לקוח"><select value={v.accountManagerId ?? ''} onChange={e => setV({ ...v, accountManagerId: e.target.value })}><option value="">—</option>{(emps.data ?? []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
      <Field label="שותף"><select value={v.partnerId ?? (partners.data ?? []).find(p => p.isDirect)?.id ?? ''} onChange={e => setV({ ...v, partnerId: e.target.value })}>{(partners.data ?? []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      <Field label="מודל התקשרות"><select value={v.engagementModel} onChange={e => setV({ ...v, engagementModel: e.target.value })}>{MODELS.map(s => <option key={s}>{s}</option>)}</select></Field>
      {moneyOk && <><Field label="תעריף שעתי (₪)">{inp('rate', 'number')}</Field><Field label="הכנסה חודשית קבועה (₪)">{inp('monthly', 'number')}</Field><Field label="בנק שעות (שעות)">{inp('bank', 'number')}</Field></>}
      <Field label="איש קשר ראשי">{inp('cName')}</Field><Field label="תפקיד איש הקשר">{inp('cRole')}</Field><Field label="אימייל איש הקשר" wide>{inp('cEmail', 'email', true)}</Field>
      <Field label="SLA / התחייבויות שירות" wide>{inp('sla')}</Field><Field label="מוצרים מותקנים (מופרד בפסיק)" wide>{inp('products')}</Field><Field label="הערות ניהוליות" wide><textarea value={v.notes ?? ''} onChange={e => setV({ ...v, notes: e.target.value })} /></Field></div>
    {!moneyOk && <p className="note">תעריף, הכנסה חודשית ובנק שעות – בהרשאת כספים.</p>}</Modal>;
}

export function CustomerPage() {
  const { id } = useParams(); const { data: d, isLoading, error } = useApi<any>(`/customers/${id}`); const { can } = useAuth(); const nav = useNavigate(); const { openAi } = useAi();
  const [task, setTask] = useState<string | null | 'new'>(null); const [edit, setEdit] = useState(false);
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const c = d.customer, p = d.profit;
  const activeProjects = d.projects.filter((x: any) => !['הושלם', 'בוטל'].includes(x.status)).length;
  const risks: string[] = [...d.projects.flatMap((pp: any) => pp.risks.map((r: string) => `${pp.name}: ${r}`)), ...(d.hoursBank && d.hoursBank.ratio > 0.9 ? [`צריכת ${pct(d.hoursBank.ratio)} מבנק השעות`] : []), ...d.openTasks.filter((t: any) => t.status === 'ממתינה ללקוח').map((t: any) => `ממתין ללקוח: ${t.title}`)];
  const crossSell = c.isInternal || c.status === 'פנימי' ? [] : PRODUCTS.filter(x => !(c.products ?? []).includes(x));
  return <><p className="note"><Link to="/customers">לקוחות</Link> ›</p>
    <div className="row"><div><h1>{c.name}</h1><p className="sub">{c.partner && <><Tag s={c.partner} cls="b" /> · </>}{c.industry} · <Tag s={c.status} /> · מנהל לקוח: {d.accountManager ?? '—'} · {c.engagementModel}</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi(`הכן סיכום פעילות ללקוח ${c.name}: פרויקטים, שעות, משימות פתוחות, סיכונים, רווחיות (אם מורשה) והמלצות.`)}>✦ סיכום פעילות ללקוח</button>{(can('ops.write.all') || can('sales') || can('finance.read') || can('admin')) && <button className="btn" onClick={() => setEdit(true)}>עריכה</button>}<button className="btn pri" onClick={() => setTask('new')}>+ משימה</button></div>
    <div className="kpis">{p && <><Kpi hero label="הכנסות (מצטבר)" value={money(p.revenue)} note={c.monthly ? `חודשי: ${money(c.monthly)}` : undefined} /><Kpi label="רווח גולמי" value={money(p.grossProfit)} note={`שיעור ${pct(p.margin)}`} /></>}
      <Kpi label="שעות שהושקעו" value={hrs(d.hours)} note={p ? `עלות ${money(p.cost)}` : undefined} />
      <Kpi label="משימות פתוחות" value={d.openTasks.length} note={`${d.openTasks.filter((t: any) => t.late).length} באיחור`} />
      {d.hoursBank ? <Kpi label="בנק שעות" value={pct(d.hoursBank.ratio)} note={`${hrs(d.hoursBank.used)} מתוך ${d.hoursBank.bank}`} /> : <Kpi label="פרויקטים פעילים" value={activeProjects} />}</div>
    <div className="grid g3">
      <div className="card"><h2>פרטי לקוח</h2><dl className="kv"><dt>מוצרים</dt><dd>{c.products.length ? c.products.map((x: string) => <span key={x} className="tag">{x}</span>) : '—'}</dd><dt>SLA</dt><dd>{c.sla || '—'}</dd>{p && <><dt>תעריף</dt><dd>{money(c.rate)} לשעה</dd></>}<dt>הערות</dt><dd>{c.notes || '—'}</dd></dl>
        <h3 style={{ marginTop: 12 }}>אנשי קשר</h3><ul className="list">{c.contacts.length ? c.contacts.map((x: any) => <li key={x.id}><span><b>{x.name}</b><div className="note">{x.role}</div></span><span className="note">{x.email}</span></li>) : <li className="empty">אין</li>}</ul></div>
      <div className="card"><h2>שעות לפי חודש</h2><Cols data={d.hoursByMonth.map((r: any) => ({ label: month(r.month), v: r.hours }))} />{d.revenueByMonth && <><h3 style={{ marginTop: 12 }}>הכנסות לפי חודש</h3><Cols fmt={kMoney} data={d.revenueByMonth.map((r: any) => ({ label: month(r.month), v: r.amount }))} /></>}</div>
      <div className="card"><h2>סיכונים והזדמנויות</h2>{risks.length ? risks.map(r => <div key={r} className="insight r">{r}</div>) : <p className="note">לא זוהו סיכונים</p>}
        {crossSell.length > 0 && <><h3 style={{ marginTop: 10 }}>הזדמנויות הרחבה (Cross-sell)</h3>{crossSell.map(x => <span key={x} className="tag b">{x}</span>)}</>}
        <h3 style={{ marginTop: 14 }}>שעות לפי עובד</h3>{d.hoursByEmployee.length ? <HBars rows={d.hoursByEmployee.map((x: any) => ({ label: x.name ?? '—', v: x.hours, onClick: can('people.read') ? () => nav(`/people/${x.id}`) : undefined }))} /> : <Empty />}</div>
    </div>
    <div className="card" style={{ marginTop: 14 }}><h2>פרויקטים</h2><div className="scroll"><table className="stack"><thead><tr><th>פרויקט</th><th>סוג</th><th>מנהל</th><th>סטטוס</th><th>התקדמות</th><th className="n">שעות / תקציב</th>{p && <th className="n">רווחיות</th>}</tr></thead><tbody>
      {d.projects.map((pp: any) => <tr key={pp.id} className="click" onClick={() => nav(`/projects/${pp.id}`)}><td data-l="פרויקט"><b>{pp.name}</b></td><td data-l="סוג">{pp.type}</td><td data-l="מנהל">{pp.pm ?? '—'}</td><td data-l="סטטוס"><Tag s={pp.status} /></td><td data-l="התקדמות"><Bar v={pp.progress / 100} /></td><td data-l="שעות / תקציב" className={`n ${pp.hoursBudget && pp.hours > pp.hoursBudget ? 'bad' : ''}`}>{hrs(pp.hours)} / {pp.hoursBudget ?? '—'}</td>{p && <td data-l="רווחיות" className="n">{pct(pp.profit?.margin)}</td>}</tr>)}
      {!d.projects.length && <tr><td colSpan={7} className="empty">אין פרויקטים</td></tr>}</tbody></table></div></div>
    <div className="grid g2" style={{ marginTop: 14 }}><div className="card"><h2>משימות פתוחות</h2><TaskTable rows={d.openTasks} onOpen={setTask} noCustomer /></div>
      <div className="card"><h2>היסטוריית פעילות</h2><ul className="list">{d.activity.length ? d.activity.map((a: any, i: number) => <li key={i}><span>{a.text}<div className="note">{a.by ?? '—'}</div></span><span className="note" style={{ whiteSpace: 'nowrap' }}>{fdate(a.date)}</span></li>) : <li className="empty">אין</li>}</ul></div></div>
    {task && <TaskModal id={task === 'new' ? null : task} defaults={{ customerId: c.id }} onClose={() => setTask(null)} />}
    {edit && <CustomerModal c={c} onClose={() => setEdit(false)} />}</>;
}
