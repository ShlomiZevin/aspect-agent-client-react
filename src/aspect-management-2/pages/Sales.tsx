/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate } from '../router';
import { api } from '../api';
import { useApi, useAction, useAi } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Kpi, Tag, Loading, ErrorBox } from '../components/ui';
import { LEAD_STATUSES, STAGES, money, kMoney, date } from '../format';

/* ---------- Leads ---------- */
export function Leads() {
  const { data, isLoading, error } = useApi<any[]>('/sales/leads'); const [st, setSt] = useState(''); const [edit, setEdit] = useState<any>(null); const { openAi } = useAi();
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const list = data!.filter(l => !st || l.status === st);
  return <><div className="row"><div><h1>לידים</h1><p className="sub">{data!.filter(l => !['זכייה', 'הפסד'].includes(l.status)).length} פעילים</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi('אילו לידים לתעדף השבוע ומה ה-Follow-up הנדרש?')}>✦ תעדוף לידים</button><button className="btn pri" onClick={() => setEdit({})}>+ ליד</button></div>
    <div className="chips"><button className={!st ? 'on' : ''} onClick={() => setSt('')}>הכל</button>{LEAD_STATUSES.map(s => <button key={s} className={st === s ? 'on' : ''} onClick={() => setSt(s)}>{s}</button>)}</div>
    <div className="card scroll"><table className="stack"><thead><tr><th>חברה</th><th>מקור</th><th className="n">פוטנציאל</th><th>עניין</th><th>סטטוס</th><th>פעולה הבאה</th></tr></thead><tbody>
      {list.map(l => <tr key={l.id} className="click" onClick={() => setEdit(l)}><td><b>{l.company}</b><div className="note">{l.contact}</div></td><td>{l.source}</td><td className="n">{money(l.potential)}</td><td>{l.interest}</td><td><Tag s={l.status} /></td><td>{l.nextAction}<div className="note">{date(l.nextActionDue)}</div></td></tr>)}</tbody></table></div>
    {edit && <LeadModal l={edit} onClose={() => setEdit(null)} />}</>;
}
function LeadModal({ l, onClose }: { l: any; onClose: () => void }) {
  const [v, setV] = useState<any>({ status: 'ליד חדש', interest: 'בינונית', ...l });
  const save = useAction(() => { const { id, createdAt, updatedAt, openedAt, lastActivityAt, ...b } = v; void createdAt; void updatedAt; void openedAt; void lastActivityAt; const body = { ...b, potential: b.potential ? Number(b.potential) : null }; return id ? api(`/sales/leads/${id}`, { method: 'PATCH', body }) : api('/sales/leads', { method: 'POST', body }); }, onClose);
  const toOpp = useAction(() => api('/sales/opportunities', { method: 'POST', body: { leadId: l.id, name: `${l.products?.[0] ?? 'פרויקט'} – ${l.company}`, product: l.products?.[0], setupAmount: Number(l.potential || 0), stage: 'בתהליך בירור צרכים' } }), onClose);
  const inp = (k: string, type = 'text') => <input type={type} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} />;
  return <Modal title={l.id ? l.company : 'ליד חדש'} onClose={onClose} footer={<><button className="btn pri" disabled={!v.company} onClick={() => save.mutate(undefined)}>שמירה</button>{l.id && <button className="btn" onClick={() => toOpp.mutate(undefined)}>המרה להזדמנות ←</button>}</>}>
    <div className="fx"><Field label="חברה *">{inp('company')}</Field><Field label="תחום">{inp('industry')}</Field><Field label="איש קשר" wide>{inp('contact')}</Field><Field label="מקור">{inp('source')}</Field><Field label="פוטנציאל (₪)">{inp('potential', 'number')}</Field>
      <Field label="סטטוס"><select value={v.status} onChange={e => setV({ ...v, status: e.target.value })}>{LEAD_STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="רמת עניין"><select value={v.interest ?? ''} onChange={e => setV({ ...v, interest: e.target.value })}>{['נמוכה', 'בינונית', 'גבוהה'].map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="צורך עסקי" wide>{inp('need')}</Field><Field label="פעולה הבאה">{inp('nextAction')}</Field><Field label="תאריך יעד">{inp('nextActionDue', 'date')}</Field><Field label="הערות" wide><textarea value={v.notes ?? ''} onChange={e => setV({ ...v, notes: e.target.value })} /></Field></div></Modal>;
}

/* ---------- Pipeline ---------- */
export function Pipeline() {
  const { data, isLoading, error } = useApi<any>('/sales/opportunities'); const { openAi } = useAi();
  const move = useAction(({ id, stage }: { id: string; stage: string }) => api(`/sales/opportunities/${id}`, { method: 'PATCH', body: { stage } }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const { opportunities: os, metrics: m } = data;
  return <><div className="row"><div><h1>צבר משוקלל {kMoney(m.weighted)}</h1><p className="sub">{os.filter((o: any) => o.stalled).length} עסקאות ללא התקדמות</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi('הכן תחזית מכירות לרבעון והמלץ על פעילות לשבוע הקרוב.')}>✦ תחזית מכירות</button></div>
    <div className="kpis"><Kpi hero label="שווי צבר" value={kMoney(m.pipeline)} note="הקמה + 12 חודשי הכנסה חוזרת" /><Kpi label="פוטנציאל MRR" value={kMoney(m.mrrPotential)} /><Kpi label="תחזית הקמות" value={kMoney(m.forecastSetup)} /><Kpi label="זכיות / הפסדים" value={`${m.won} / ${m.lost}`} /></div>
    <div className="kan">{STAGES.map(s => <div key={s} className="lane" onDragOver={e => e.preventDefault()} onDrop={e => move.mutate({ id: e.dataTransfer.getData('text'), stage: s })}><h3>{s}</h3>
      {os.filter((o: any) => o.stage === s).map((o: any) => <div key={o.id} className="kc" draggable onDragStart={e => e.dataTransfer.setData('text', o.id)}><b>{o.name}</b><div className="m">{money(o.setupAmount)} + {money(o.mrr)}/ח׳</div><div className="m"><span className="tag">{o.probability}%</span> {date(o.expectedClose)} {o.stalled && <Tag s="תקוע" cls="r" />}</div></div>)}</div>)}</div></>;
}

/* ---------- Quotes ---------- */
export function Quotes() {
  const { data, isLoading, error } = useApi<any[]>('/sales/quotations'); const opps = useApi<any>('/sales/opportunities'); const { can } = useAuth(); const nav = useNavigate();
  const [edit, setEdit] = useState<any>(null);
  const act = useAction(({ id, path, body }: { id: string; path: string; body?: unknown }) => api(`/sales/quotations/${id}${path}`, { method: path ? 'POST' : 'PATCH', body }));
  const convert = useAction(async (id: string) => { const r = await api(`/sales/quotations/${id}/convert`, { method: 'POST' }); nav(`/projects/${r.projectId}`); });
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const oppName = (id: string) => opps.data?.opportunities.find((o: any) => o.id === id)?.name ?? '—';
  const tot = (q: any, rec: boolean) => q.items.filter((i: any) => i.recurring === rec).reduce((t: number, i: any) => t + i.qty * i.price, 0);
  return <><div className="row"><h1>הצעות מחיר</h1><span className="sp" /><button className="btn pri" onClick={() => setEdit({ items: [{ desc: '', qty: 1, price: 0, recurring: false }] })}>+ הצעה</button></div>
    <div className="card scroll"><table className="stack"><thead><tr><th>מספר</th><th>הזדמנות</th><th>גרסה</th><th className="n">הקמה</th><th className="n">חודשי</th><th>סטטוס</th><th>אישור</th><th /></tr></thead><tbody>
      {data!.map(q => <tr key={q.id}><td><b>{q.number}</b></td><td>{oppName(q.opportunityId)}</td><td>v{q.version}</td><td className="n">{money(tot(q, false))}</td><td className="n">{money(tot(q, true))}</td><td><Tag s={q.status} /></td><td>{q.approvedBy ? <Tag s="מאושרת" cls="g" /> : <Tag s="ממתינה" cls="a" />}</td>
        <td style={{ whiteSpace: 'nowrap' }}><button className="btn sm" onClick={() => setEdit(q)}>עריכה</button> <button className="btn sm" onClick={() => act.mutate({ id: q.id, path: '/version' })}>גרסה חדשה</button>
          {!q.approvedBy && can('quote.approve') && <> <button className="btn sm" onClick={() => act.mutate({ id: q.id, path: '/approve' })}>אישור</button></>}
          {q.approvedBy && q.status === 'טיוטה' && <> <button className="btn sm" onClick={() => act.mutate({ id: q.id, path: '', body: { status: 'נשלחה' } })}>נשלחה</button></>}
          {q.status === 'נשלחה' && <> <button className="btn sm ai" onClick={() => convert.mutate(q.id)}>זכייה → פרויקט</button></>}</td></tr>)}</tbody></table></div>
    {edit && <QuoteModal q={edit} opps={opps.data?.opportunities ?? []} onClose={() => setEdit(null)} />}</>;
}
function QuoteModal({ q, opps, onClose }: { q: any; opps: any[]; onClose: () => void }) {
  const [items, setItems] = useState<any[]>(q.items); const [opp, setOpp] = useState(q.opportunityId ?? ''); const [notes, setNotes] = useState(q.notes ?? '');
  const save = useAction(() => q.id ? api(`/sales/quotations/${q.id}`, { method: 'PATCH', body: { items, notes } }) : api('/sales/quotations', { method: 'POST', body: { opportunityId: opp || null, items, notes } }), onClose);
  const upd = (i: number, k: string, v: unknown) => setItems(items.map((x, j) => j === i ? { ...x, [k]: v } : x));
  return <Modal title={q.number ?? 'הצעה חדשה'} onClose={onClose} footer={<button className="btn pri" onClick={() => save.mutate(undefined)}>שמירה</button>}>
    <div className="fx"><Field label="הזדמנות"><select value={opp} disabled={!!q.id} onChange={e => setOpp(e.target.value)}><option value="">—</option>{opps.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field><Field label="הערות"><input value={notes} onChange={e => setNotes(e.target.value)} /></Field></div>
    <table><thead><tr><th>פריט</th><th>כמות</th><th>מחיר</th><th>חוזר</th><th /></tr></thead><tbody>{items.map((it, i) => <tr key={i}><td><input value={it.desc} onChange={e => upd(i, 'desc', e.target.value)} /></td><td><input type="number" value={it.qty} onChange={e => upd(i, 'qty', +e.target.value)} style={{ width: 70 }} /></td><td><input type="number" value={it.price} onChange={e => upd(i, 'price', +e.target.value)} style={{ width: 110 }} /></td><td><input type="checkbox" checked={it.recurring} onChange={e => upd(i, 'recurring', e.target.checked)} /></td><td><button className="btn sm danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button></td></tr>)}</tbody></table>
    <button className="btn sm" onClick={() => setItems([...items, { desc: '', qty: 1, price: 0, recurring: false }])}>+ פריט</button></Modal>;
}
