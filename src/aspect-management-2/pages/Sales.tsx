/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { useNavigate } from '../router';
import { api } from '../api';
import { useApi, useAction, useAi, alertBox } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Kpi, Tag, Loading, ErrorBox } from '../components/ui';
import { LEAD_STATUSES, STAGES, money, kMoney, pct, date, todayIso, addDays } from '../format';
import { PRODUCTS } from '../catalog';

const NEXT_TYPES = ['שיחת טלפון', 'פגישה', 'הדגמה', 'שליחת חומרים', 'הצעת מחיר', 'מייל', 'Follow-up', 'אחר'];
const SOURCES = ['הפניה', 'אתר', 'כנס', 'לינקדאין', 'לקוח קיים', 'שיחה יזומה', 'אחר'];
const CLOSED = ['זכייה', 'הפסד'];
const days = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5);
const sumBy = (l: any[], f: (x: any) => number) => l.reduce((t, x) => t + (f(x) || 0), 0);
const oppValue = (o: any) => (o.setupAmount || 0) + (o.mrr || 0) * 12;
const qTotal = (items: any[], rec: boolean) => items.filter(i => !!i.recurring === rec).reduce((t, i) => t + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
/** id → name for every "who" (names only, open to everyone signed in). */
const useNames = () => { const n = useApi<any[]>('/employees/names'); return (id?: string | null) => (id && n.data?.find(e => e.id === id)?.name) || '—'; };
/** '' → null, and only the keys that changed (a PATCH writes only what was sent). */
const clean = (v: any) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? null : x]));
const num = (x: unknown) => (x === '' || x == null ? null : Number(x));

/** A small yes/no dialog (never window.confirm). */
function Confirm({ title, text, yes, onYes, onClose }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void }) {
  return <Modal title={title} onClose={onClose} footer={<><button className="btn pri danger" onClick={onYes}>{yes}</button><button className="btn" onClick={onClose}>ביטול</button></>}><p>{text}</p></Modal>;
}
const When = ({ l }: { l: any }) => { const t = todayIso(); if (!l.nextActionDue) return <span className="note warn">ללא תאריך</span>;
  return <span className={l.nextActionDue < t ? 'bad' : l.nextActionDue === t ? 'warn' : 'note'}>{l.nextActionDue < t ? `באיחור ${days(l.nextActionDue, t)} ימים · ` : l.nextActionDue === t ? 'היום · ' : ''}{date(l.nextActionDue)}{l.nextActionTime ? ` ${l.nextActionTime}` : ''}</span>; };

/* ---------- Leads ---------- */
export function Leads() {
  const { data, isLoading, error } = useApi<any[]>('/sales/leads'); const [st, setSt] = useState(''); const [edit, setEdit] = useState<any>(null); const [act, setAct] = useState<any>(null); const { openAi } = useAi(); const { can } = useAuth(); const w = can('sales');
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const list = data!.filter(l => !st || l.status === st).sort((a, b) => String(a.nextActionDue || 'z').localeCompare(String(b.nextActionDue || 'z')));
  const active = data!.filter(l => !CLOSED.includes(l.status));
  return <><div className="row"><div><h1>לידים</h1><p className="sub">{active.length} לידים פעילים · פוטנציאל {kMoney(sumBy(active, l => l.potential))}</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi('אילו לידים לתעדף השבוע ומה ה-Follow-up הנדרש?')}>✦ תעדוף לידים</button>{w && <button className="btn pri" onClick={() => setEdit({})}>+ ליד</button>}</div>
    <div className="chips"><button className={!st ? 'on' : ''} onClick={() => setSt('')}>הכל</button>{LEAD_STATUSES.map(s => { const n = data!.filter(l => l.status === s).length; return <button key={s} className={st === s ? 'on' : ''} onClick={() => setSt(s)}>{s} <span className="note">{n || ''}</span></button>; })}</div>
    <div className="card scroll"><table className="stack"><thead><tr><th>חברה</th><th className="n">פוטנציאל</th><th>עניין</th><th>שלב</th><th>הפעולה הבאה</th><th>מתי</th><th>פעילות אחרונה</th><th /></tr></thead><tbody>
      {list.map(l => { const closed = CLOSED.includes(l.status), last = l.activities?.at(-1);
        return <tr key={l.id} className="click" onClick={() => setEdit(l)}><td><b>{l.company}</b><div className="note">{l.contact} · {l.source}</div></td><td className="n">{money(l.potential)}</td><td>{l.interest}</td><td><Tag s={l.status} /></td>
          <td>{l.nextActionType || l.nextAction ? <><b>{l.nextActionType}</b>{l.nextActionType && l.nextAction ? ': ' : ''}{l.nextAction}</> : <span className="note warn">לא נקבעה</span>}{l.nextStage && <div className="note">→ {l.nextStage}</div>}</td>
          <td style={{ whiteSpace: 'nowrap' }}>{closed ? '' : <When l={l} />}</td>
          <td className="note">{last ? `${last.kind} · ${date(String(last.at))}` : date(l.lastActivityAt)}</td>
          <td>{!closed && w && <button className="btn sm" onClick={e => { e.stopPropagation(); setAct(l); }}>✓ בוצע</button>}</td></tr>; })}</tbody></table></div>
    {edit && <LeadModal l={edit} onClose={() => setEdit(null)} />}{act && <ActivityModal l={act} onClose={() => setAct(null)} />}</>;
}

/** Lead card. `l` = a lead from GET /sales/leads (with `activities`), or {} / partial fields for a new lead. */
export function LeadModal({ l, onClose }: { l: any; onClose: () => void }) {
  const { me, can } = useAuth(); const w = can('sales'); const name = useNames(); const emps = useApi<any[]>('/employees/names'); const opps = useApi<any>('/sales/opportunities');
  const [v, setV] = useState<any>(() => l.id ? { status: 'ליד חדש', interest: 'בינונית', ...l, products: l.products ?? [] } : { status: 'ליד חדש', interest: 'בינונית', products: [], ownerId: me?.employeeId, nextActionType: 'שיחת טלפון', nextActionDue: addDays(todayIso(), 2), lastActivityAt: todayIso(), ...l });
  const [sub, setSub] = useState<'' | 'act' | 'opp' | 'del'>('');
  const save = useAction(() => { const { id, createdAt, updatedAt, openedAt, lastActivityAt, activities, ...b } = v; void createdAt; void updatedAt; void openedAt; void activities;
    const body: any = { ...clean(b), potential: num(b.potential) }; if (!id || lastActivityAt !== l.lastActivityAt) body.lastActivityAt = lastActivityAt || null;
    return id ? api(`/sales/leads/${id}`, { method: 'PATCH', body }) : api('/sales/leads', { method: 'POST', body }); }, onClose);
  const del = useAction(() => api(`/sales/leads/${l.id}`, { method: 'DELETE' }), onClose);
  const hasOpp = !!opps.data?.opportunities.some((o: any) => o.leadId === l.id);
  if (sub === 'act') return <ActivityModal l={l} onClose={onClose} />;
  if (sub === 'opp') return <OppModal o={{ leadId: l.id, name: `${l.products?.[0] ?? 'פרויקט'} – ${l.company}`, product: l.products?.[0] ?? '', setupAmount: Number(l.potential || 0), stage: 'בתהליך בירור צרכים', probability: 20, ownerId: l.ownerId ?? me?.employeeId, expectedClose: addDays(todayIso(), 60), lastActivityAt: todayIso() }} onClose={onClose} />;
  if (sub === 'del') return <Confirm title="מחיקת ליד" text={`למחוק את הליד "${l.company}" ואת היסטוריית הפעילות שלו?`} yes="מחיקה" onYes={() => del.mutate(undefined)} onClose={() => setSub('')} />;
  const inp = (k: string, type = 'text') => <input type={type} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} />;
  const sources = v.source && !SOURCES.includes(v.source) ? [v.source, ...SOURCES] : SOURCES;
  const toggle = (p: string) => setV({ ...v, products: v.products.includes(p) ? v.products.filter((x: string) => x !== p) : [...v.products, p] });
  return <Modal title={l.id ? l.company : 'ליד חדש'} onClose={onClose} footer={w && <><button className="btn pri" disabled={!v.company} onClick={() => save.mutate(undefined)}>שמירה</button>{l.id && opps.data && !hasOpp && <button className="btn" onClick={() => setSub('opp')}>המרה להזדמנות מכירה ←</button>}<span className="sp" />{l.id && <button className="btn danger" onClick={() => setSub('del')}>מחיקה</button>}</>}>
    {l.id && <div className="card" style={{ background: 'var(--bg2)', marginBottom: 10 }}><div className="row"><h3 style={{ margin: 0 }}>היסטוריית פעילות</h3><span className="sp" />{w && <button className="btn sm pri" onClick={() => setSub('act')}>✓ רישום פעילות שבוצעה</button>}</div>
      <ul className="list">{(l.activities ?? []).length ? [...l.activities].reverse().map((a: any) => <li key={a.id}><span><b>{a.kind}</b>{a.summary ? ` · ${a.summary}` : ''}{a.stage && <> <span className="tag b">→ {a.stage}</span></>}<div className="note">{name(a.byId)}</div></span><span className="note">{date(String(a.at))}</span></li>) : <li className="note">עדיין לא נרשמו פעילויות</li>}</ul></div>}
    <div className="fx"><Field label="חברה *">{inp('company')}</Field><Field label="תחום">{inp('industry')}</Field><Field label="איש קשר" wide>{inp('contact')}</Field>
      <Field label="מקור הליד"><select value={v.source ?? ''} onChange={e => setV({ ...v, source: e.target.value })}><option value="">—</option>{sources.map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="מנהל הליד"><select value={v.ownerId ?? ''} onChange={e => setV({ ...v, ownerId: e.target.value })}><option value="">—</option>{(emps.data ?? []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></Field>
      <Field label="מוצרים רלוונטיים" wide><div className="chips" style={{ margin: 0 }}>{PRODUCTS.map(p => <button key={p} type="button" className={v.products.includes(p) ? 'on' : ''} onClick={() => toggle(p)}>{p}</button>)}</div></Field>
      <Field label="צורך עסקי" wide>{inp('need')}</Field><Field label="פוטנציאל (₪)">{inp('potential', 'number')}</Field>
      <Field label="רמת עניין"><select value={v.interest ?? ''} onChange={e => setV({ ...v, interest: e.target.value })}>{['נמוכה', 'בינונית', 'גבוהה'].map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="שלב נוכחי"><select value={v.status} onChange={e => setV({ ...v, status: e.target.value })}>{LEAD_STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field><Field label="פעילות אחרונה">{inp('lastActivityAt', 'date')}</Field>
      <Field label="▶ סוג הפעולה הבאה"><select value={v.nextActionType ?? ''} onChange={e => setV({ ...v, nextActionType: e.target.value })}><option value="">—</option>{NEXT_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field>
      <Field label="▶ השלב הבא (אם תצליח)"><select value={v.nextStage ?? ''} onChange={e => setV({ ...v, nextStage: e.target.value })}><option value="">ללא שינוי</option>{LEAD_STATUSES.map(t => <option key={t}>{t}</option>)}</select></Field>
      <Field label="▶ מה בדיוק לעשות" wide>{inp('nextAction')}</Field><Field label="▶ מתי – תאריך">{inp('nextActionDue', 'date')}</Field><Field label="▶ מתי – שעה">{inp('nextActionTime', 'time')}</Field><Field label="הערות" wide><textarea value={v.notes ?? ''} onChange={e => setV({ ...v, notes: e.target.value })} /></Field></div></Modal>;
}

/** "Done": log the activity, move the stage, schedule the next step. `l` = a saved lead (needs id, company, status, next* fields). */
export function ActivityModal({ l, onClose }: { l: any; onClose: () => void }) {
  const [a, setA] = useState({ type: l.nextActionType || 'שיחת טלפון', note: l.nextAction || '', date: todayIso(), stage: l.nextStage || l.status });
  const [n, setN] = useState({ type: 'Follow-up', action: '', due: addDays(todayIso(), 3), time: '', stage: '' }); const [none, setNone] = useState(false);
  const save = useAction(() => api(`/sales/leads/${l.id}/activities`, { method: 'POST', body: { ...a, next: none ? null : n } }), onClose);
  const sel = (val: string, set: (x: string) => void, opts: string[], blank?: string) => <select value={val} onChange={e => set(e.target.value)}>{blank !== undefined && <option value="">{blank}</option>}{opts.map(o => <option key={o}>{o}</option>)}</select>;
  return <Modal title={`רישום פעילות · ${l.company}`} onClose={onClose} footer={<><button className="btn pri" disabled={!none && !n.due} onClick={() => save.mutate(undefined)}>שמירה</button><label className="note" style={{ display: 'flex', flexDirection: 'row', gap: 6, alignItems: 'center' }}><input type="checkbox" style={{ width: 18, height: 18 }} checked={none} onChange={e => setNone(e.target.checked)} /> אין פעולה הבאה (ליד נסגר)</label></>}>
    <h3>✓ מה בוצע</h3><div className="fx"><Field label="סוג">{sel(a.type, x => setA({ ...a, type: x }), NEXT_TYPES)}</Field><Field label="תאריך"><input type="date" value={a.date} onChange={e => setA({ ...a, date: e.target.value })} /></Field>
      <Field label="סיכום – מה עלה" wide><textarea value={a.note} onChange={e => setA({ ...a, note: e.target.value })} /></Field><Field label="שלב אחרי הפעילות" wide>{sel(a.stage, x => { setA({ ...a, stage: x }); if (CLOSED.includes(x)) setNone(true); }, LEAD_STATUSES)}</Field></div>
    {!none && <><h3>▶ הפעולה הבאה</h3><div className="fx"><Field label="סוג">{sel(n.type, x => setN({ ...n, type: x }), NEXT_TYPES)}</Field><Field label="השלב הבא">{sel(n.stage, x => setN({ ...n, stage: x }), LEAD_STATUSES, 'ללא שינוי')}</Field>
      <Field label="מה בדיוק לעשות" wide><input value={n.action} onChange={e => setN({ ...n, action: e.target.value })} /></Field><Field label="מתי – תאריך"><input type="date" value={n.due} onChange={e => setN({ ...n, due: e.target.value })} /></Field><Field label="מתי – שעה"><input type="time" value={n.time} onChange={e => setN({ ...n, time: e.target.value })} /></Field></div></>}
  </Modal>;
}

/* ---------- Pipeline ---------- */
export function Pipeline() {
  const { data, isLoading, error } = useApi<any>('/sales/opportunities'); const leads = useApi<any[]>('/sales/leads'); const custs = useApi<any[]>('/customers'); const { openAi } = useAi(); const { can } = useAuth(); const w = can('sales');
  const [edit, setEdit] = useState<any>(null);
  const move = useAction(({ id, stage }: { id: string; stage: string }) => api(`/sales/opportunities/${id}`, { method: 'PATCH', body: { stage } }));
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const { opportunities: os, metrics: m } = data; const ls = leads.data ?? [];
  const drop = (id: string, stage: string) => { const o = os.find((x: any) => x.id === id); if (!o || o.stage === stage) return; move.mutate({ id, stage }); if (stage === 'זכייה') alertBox('זכייה! ממירים ללקוח ולפרויקט ממסך הצעות המחיר'); };
  const bySrc = [...ls.reduce((g, l) => { const k = l.source || '—'; const x = g.get(k) ?? { n: 0, pot: 0, won: 0 }; x.n++; x.pot += l.potential || 0; if (l.status === 'זכייה') x.won++; return g.set(k, x); }, new Map<string, { n: number; pot: number; won: number }>())].sort((a, b) => b[1].pot - a[1].pot);
  const upsell = (custs.data ?? []).filter(c => c.status === 'פעיל' && !c.isInternal).map(c => ({ c, miss: PRODUCTS.filter(p => !(c.products ?? []).includes(p)) })).filter(x => x.miss.length);
  return <><div className="row"><div><h1>צבר משוקלל {kMoney(m.weighted)}</h1><p className="sub">{m.open} הזדמנויות פתוחות · {os.filter((o: any) => o.stalled).length} ללא התקדמות</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi('הכן תחזית מכירות לרבעון והמלץ על פעילות לשבוע הקרוב.')}>✦ תחזית מכירות</button>{w && <button className="btn pri" onClick={() => setEdit({})}>+ הזדמנות</button>}</div>
    <div className="kpis"><Kpi hero label="שווי צבר" value={kMoney(m.pipeline)} note="הקמה + 12 חודשי הכנסה חוזרת" /><Kpi label="פוטנציאל MRR" value={kMoney(m.mrrPotential)} note={`ARR ${kMoney(m.arrPotential)}`} /><Kpi label="תחזית הקמות (משוקלל)" value={kMoney(m.forecastSetup)} />
      <Kpi label="שיעור המרה" value={pct(m.conversion.rate)} note={`${m.conversion.won} זכיות · ${m.conversion.lost} הפסדים`} /><Kpi label="משך מחזור מכירה" value={m.cycleDays == null ? '—' : `${m.cycleDays} ימים`} /><Kpi label="הצעות פתוחות" value={m.openQuotes} to="/quotes" /></div>
    <div className="kan">{STAGES.map(s => { const lane = os.filter((o: any) => o.stage === s); return <div key={s} className="lane" onDragOver={e => e.preventDefault()} onDrop={e => drop(e.dataTransfer.getData('text'), s)}><h3>{s}<span className="note">{kMoney(sumBy(lane, oppValue))}</span></h3>
      {lane.map((o: any) => <div key={o.id} className="kc click" draggable={w} onDragStart={e => e.dataTransfer.setData('text', o.id)} onClick={() => setEdit(o)}><b>{o.name}</b><div className="m">{money(o.setupAmount)} + {money(o.mrr)}/ח׳</div><div className="m"><span className="tag">{o.probability}%</span> {date(o.expectedClose)} {o.stalled && <Tag s="תקוע" cls="r" />}</div></div>)}</div>; })}</div>
    <div className="grid g2" style={{ marginTop: 14 }}><div className="card scroll"><h2>ביצועים לפי מקור ליד</h2><table><thead><tr><th>מקור</th><th className="n">לידים</th><th className="n">פוטנציאל</th><th className="n">זכיות</th></tr></thead><tbody>{bySrc.map(([k, x]) => <tr key={k}><td>{k}</td><td className="n">{x.n}</td><td className="n">{money(x.pot)}</td><td className="n">{x.won}</td></tr>)}</tbody></table></div>
      <div className="card"><h2>סיבות זכייה והפסד</h2><ul className="list">{ls.filter(l => CLOSED.includes(l.status)).map(l => <li key={l.id}><span><b>{l.company}</b><div className="note">{l.notes || '—'}</div></span><Tag s={l.status} /></li>)}{!ls.some(l => CLOSED.includes(l.status)) && <li className="empty">אין עדיין</li>}</ul>
        <h3 style={{ marginTop: 10 }}>הזדמנויות Upsell בלקוחות קיימים</h3>{upsell.length ? upsell.map(({ c, miss }) => <div key={c.id} className="note">• {c.name}: {miss.join(', ')}</div>) : <p className="note">אין כרגע</p>}</div></div>
    {edit && <OppModal o={edit} onClose={() => setEdit(null)} />}</>;
}

/** Opportunity card. `o` = an opportunity from GET /sales/opportunities, or {} / partial fields (leadId, name, product, setupAmount…) for a new one. */
export function OppModal({ o, onClose }: { o: any; onClose: () => void }) {
  const { me, can } = useAuth(); const w = can('sales'); const emps = useApi<any[]>('/employees/names'); const leads = useApi<any[]>('/sales/leads'); const custs = useApi<any[]>('/customers');
  const [v, setV] = useState<any>(() => o.id ? { ...o } : { stage: 'בתהליך בירור צרכים', probability: 20, ownerId: me?.employeeId, expectedClose: addDays(todayIso(), 60), lastActivityAt: todayIso(), setupAmount: 0, mrr: 0, ...o });
  const [sub, setSub] = useState<'' | 'quote' | 'del'>('');
  const save = useAction(() => { const { id, createdAt, updatedAt, stalled, lastActivityAt, ...b } = v; void createdAt; void updatedAt; void stalled;
    const body: any = { ...clean(b), setupAmount: num(b.setupAmount) ?? 0, mrr: num(b.mrr) ?? 0, probability: Math.round(num(b.probability) ?? 0) }; if (!id || lastActivityAt !== o.lastActivityAt) body.lastActivityAt = lastActivityAt || null;
    return id ? api(`/sales/opportunities/${id}`, { method: 'PATCH', body }) : api('/sales/opportunities', { method: 'POST', body }); }, onClose);
  const del = useAction(() => api(`/sales/opportunities/${o.id}`, { method: 'DELETE' }), onClose);
  if (sub === 'quote') return <QuoteModal q={{ opportunityId: o.id, items: [{ desc: `הקמה והטמעה – ${o.product || ''}`.trim(), qty: 1, price: o.setupAmount || 0, recurring: false }, ...(o.mrr > 0 ? [{ desc: 'רישוי / מנוי חודשי', qty: 1, price: o.mrr, recurring: true }] : [])] }} onClose={onClose} />;
  if (sub === 'del') return <Confirm title="מחיקת הזדמנות" text={`למחוק את ההזדמנות "${o.name}"?`} yes="מחיקה" onYes={() => del.mutate(undefined)} onClose={() => setSub('')} />;
  const inp = (k: string, type = 'text', list?: string) => <input type={type} list={list} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} />;
  const sel = (k: string, opts: { id: string; name: string }[], blank = '—') => <select value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })}><option value="">{blank}</option>{opts.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>;
  return <Modal title={o.id ? o.name : 'הזדמנות חדשה'} onClose={onClose} footer={w && <><button className="btn pri" disabled={!v.name} onClick={() => save.mutate(undefined)}>שמירה</button>{o.id && <button className="btn" onClick={() => setSub('quote')}>יצירת הצעת מחיר ←</button>}<span className="sp" />{o.id && <button className="btn danger" onClick={() => setSub('del')}>מחיקה</button>}</>}>
    <div className="fx"><Field label="שם ההזדמנות *" wide>{inp('name')}</Field><Field label="ליד">{sel('leadId', (leads.data ?? []).map(l => ({ id: l.id, name: l.company })))}</Field><Field label="לקוח קיים">{sel('customerId', custs.data ?? [])}</Field>
      <Field label="מוצר / שירות">{inp('product', 'text', 'am2-products')}<datalist id="am2-products">{PRODUCTS.map(p => <option key={p} value={p} />)}</datalist></Field><Field label="גורם אחראי">{sel('ownerId', emps.data ?? [])}</Field>
      <Field label="סכום הקמה חד־פעמי (₪)">{inp('setupAmount', 'number')}</Field><Field label="הכנסה חודשית צפויה (₪)">{inp('mrr', 'number')}</Field><Field label="הסתברות לסגירה %">{inp('probability', 'number')}</Field><Field label="מועד סגירה משוער">{inp('expectedClose', 'date')}</Field>
      <Field label="שלב"><select value={v.stage} onChange={e => setV({ ...v, stage: e.target.value })}>{STAGES.map(s => <option key={s}>{s}</option>)}</select></Field><Field label="פעילות אחרונה">{inp('lastActivityAt', 'date')}</Field>
      <Field label="מתחרים">{inp('competitors')}</Field><Field label="חסמים">{inp('blockers')}</Field><Field label="פעולה הבאה" wide>{inp('nextAction')}</Field></div></Modal>;
}

/* ---------- Quotes ---------- */
export function Quotes() {
  const { data, isLoading, error } = useApi<any[]>('/sales/quotations'); const opps = useApi<any>('/sales/opportunities'); const { can } = useAuth(); const nav = useNavigate(); const name = useNames(); const w = can('sales');
  const [edit, setEdit] = useState<any>(null);
  const act = useAction(({ id, path, body }: { id: string; path: string; body?: unknown }) => api(`/sales/quotations/${id}${path}`, { method: path ? 'POST' : 'PATCH', body }));
  const convert = useAction(async (id: string) => { const r = await api(`/sales/quotations/${id}/convert`, { method: 'POST' }); nav(`/projects/${r.projectId}`); });
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const oppName = (id: string) => opps.data?.opportunities.find((o: any) => o.id === id)?.name ?? '—';
  const list = [...data!].sort((a, b) => String(b.date).localeCompare(String(a.date))); const t = todayIso();
  return <><div className="row"><div><h1>הצעות מחיר</h1><p className="sub">{list.filter(q => q.status === 'נשלחה').length} הצעות פתוחות אצל לקוחות · {list.filter(q => q.status === 'טיוטה').length} טיוטות</p></div><span className="sp" />{w && <button className="btn pri" onClick={() => setEdit({ items: [{ desc: '', qty: 1, price: 0, recurring: false }] })}>+ הצעה</button>}</div>
    <div className="card scroll"><table className="stack"><thead><tr><th>מספר</th><th>הזדמנות</th><th>גרסה</th><th>תאריך</th><th className="n">הקמה</th><th className="n">חודשי</th><th>סטטוס</th><th>אישור</th><th /></tr></thead><tbody>
      {list.map(q => <tr key={q.id}><td><b>{q.number}</b></td><td>{oppName(q.opportunityId)}</td><td>v{q.version}</td><td>{date(q.date)}</td><td className="n">{money(qTotal(q.items, false))}</td><td className="n">{money(qTotal(q.items, true))}</td><td><Tag s={q.status} /></td><td>{q.approvedBy ? <Tag s={name(q.approvedBy)} cls="g" /> : <Tag s="ממתינה" cls="a" />}</td>
        <td style={{ whiteSpace: 'nowrap' }}><button className="btn sm" onClick={() => setEdit(q)}>פתיחה</button>{w && <> <button className="btn sm" onClick={() => act.mutate({ id: q.id, path: '/version' })}>גרסה חדשה</button></>}
          {!q.approvedBy && can('quote.approve') && <> <button className="btn sm" onClick={() => act.mutate({ id: q.id, path: '/approve' })}>אישור</button></>}
          {w && q.approvedBy && q.status === 'טיוטה' && <> <button className="btn sm" onClick={() => act.mutate({ id: q.id, path: '', body: { status: 'נשלחה' } })}>נשלחה</button></>}
          {w && ['נשלחה', 'אושרה'].includes(q.status) && !q.convertedProjectId && <> <button className="btn sm ai" onClick={() => convert.mutate(q.id)}>{q.status === 'נשלחה' ? 'זכייה → פרויקט' : 'המרה ללקוח ופרויקט'}</button></>}
          {q.status === 'נשלחה' && q.date && days(q.date, t) > 7 && <> <Tag s="Follow-up" cls="r" /></>}</td></tr>)}</tbody></table></div>
    {edit && <QuoteModal q={edit} onClose={() => setEdit(null)} />}</>;
}

/** Quote dialog. `q` = a quotation from GET /sales/quotations, or a new one: { items, opportunityId?, notes? }.
 *  Approve / send / won / lost / new version keep it open on the live row; convert goes to the new project. */
export function QuoteModal({ q, onClose }: { q: any; onClose: () => void }) {
  const { can } = useAuth(); const w = can('sales'); const nav = useNavigate(); const { openAi } = useAi(); const name = useNames();
  const quotes = useApi<any[]>('/sales/quotations'); const opps = useApi<any>('/sales/opportunities');
  const [id, setId] = useState<string | undefined>(q.id); const [items, setItems] = useState<any[]>(q.items ?? []); const [opp, setOpp] = useState(q.opportunityId ?? ''); const [notes, setNotes] = useState(q.notes ?? (q.id ? '' : 'תוקף ההצעה 30 יום'));
  const cur = (id && quotes.data?.find(x => x.id === id)) || q; const status = cur.status ?? 'טיוטה';
  const save = useAction(() => id ? api(`/sales/quotations/${id}`, { method: 'PATCH', body: { items, notes, opportunityId: opp || null } }) : api('/sales/quotations', { method: 'POST', body: { opportunityId: opp || null, items, notes } }), onClose);
  const act = useAction(({ path, body }: { path: string; body?: unknown }) => api(`/sales/quotations/${id}${path}`, { method: path ? 'POST' : 'PATCH', body }));
  const version = useAction(async () => { const r = await api(`/sales/quotations/${id}/version`, { method: 'POST' }); setId(r.id); setItems(r.items); setNotes(r.notes ?? ''); setOpp(r.opportunityId ?? ''); });
  const convert = useAction(async () => { const r = await api(`/sales/quotations/${id}/convert`, { method: 'POST' }); onClose(); nav(`/projects/${r.projectId}`); });
  const upd = (i: number, k: string, v: unknown) => setItems(items.map((x, j) => j === i ? { ...x, [k]: v } : x));
  const one = qTotal(items, false), rec = qTotal(items, true), oName = opps.data?.opportunities.find((o: any) => o.id === opp)?.name ?? '';
  const text = () => `הצעת מחיר ${cur.number ?? ''} (גרסה ${cur.version ?? 1})${oName ? ` – ${oName}` : ''}\nתאריך: ${date(cur.date ?? todayIso())}\n\n${items.map(i => `• ${i.desc}: ${i.qty} × ${money(i.price)}${i.recurring ? ' לחודש' : ''}`).join('\n')}\n\nסה״כ הקמה חד־פעמית: ${money(one)} + מע״מ\nסה״כ הכנסה חוזרת: ${money(rec)} לחודש + מע״מ\n${notes || ''}\n\nAspect Information Systems`;
  const copy = () => navigator.clipboard.writeText(text()).then(() => alertBox('נוסח ההצעה הועתק'), () => alertBox('ההעתקה נכשלה'));
  const ai = () => { onClose(); openAi(`כתוב טיוטת מכתב נלווה להצעת מחיר ${cur.number ?? ''} עבור "${oName}". פריטים: ${items.map(i => `${i.desc} ${i.qty}×${i.price}${i.recurring ? ' לחודש' : ''}`).join('; ')}. הדגש ערך עסקי, הפרד הקמה מהכנסה חוזרת.`); };
  return <Modal title={<>{cur.number ?? 'הצעה חדשה'} · גרסה {cur.version ?? 1} <Tag s={status} /></>} onClose={onClose} footer={<>{w && <button className="btn pri" disabled={!items.length} onClick={() => save.mutate(undefined)}>שמירה</button>}
    {w && id && <button className="btn" onClick={() => version.mutate(undefined)}>גרסה חדשה</button>}
    {id && !cur.approvedBy && can('quote.approve') && <button className="btn" onClick={() => act.mutate({ path: '/approve' })}>אישור הצעה</button>}
    {w && id && cur.approvedBy && status === 'טיוטה' && <button className="btn" onClick={() => act.mutate({ path: '', body: { status: 'נשלחה' } })}>סימון כנשלחה</button>}
    {w && id && status === 'נשלחה' && <><button className="btn" onClick={() => act.mutate({ path: '/outcome', body: { result: 'won' } })}>זכייה</button><button className="btn danger" onClick={() => act.mutate({ path: '/outcome', body: { result: 'lost' } })}>הפסד</button></>}
    {w && id && ['נשלחה', 'אושרה'].includes(status) && !cur.convertedProjectId && <button className="btn ai" onClick={() => convert.mutate(undefined)}>המרה ללקוח ופרויקט</button>}
    <button className="btn" onClick={copy}>העתקת נוסח</button><button className="btn ai" onClick={ai}>✦ טיוטה עם AI</button></>}>
    <div className="fx"><Field label="הזדמנות"><select value={opp} onChange={e => setOpp(e.target.value)}><option value="">—</option>{(opps.data?.opportunities ?? []).map((o: any) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field><Field label="הערות"><input value={notes} onChange={e => setNotes(e.target.value)} /></Field></div>
    <table><thead><tr><th>פריט</th><th>כמות</th><th>מחיר</th><th>חוזר</th><th /></tr></thead><tbody>{items.map((it, i) => <tr key={i}><td><input value={it.desc} onChange={e => upd(i, 'desc', e.target.value)} /></td><td><input type="number" value={it.qty} onChange={e => upd(i, 'qty', +e.target.value)} style={{ width: 70 }} /></td><td><input type="number" value={it.price} onChange={e => upd(i, 'price', +e.target.value)} style={{ width: 110 }} /></td><td><input type="checkbox" checked={it.recurring} onChange={e => upd(i, 'recurring', e.target.checked)} /></td><td><button className="btn sm danger" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button></td></tr>)}</tbody></table>
    <div className="row" style={{ margin: '8px 0' }}><button className="btn sm" onClick={() => setItems([...items, { desc: '', qty: 1, price: 0, recurring: false }])}>+ פריט</button><span className="sp" /><b>הקמה: {money(one)} · חוזר: {money(rec)} לחודש</b></div>
    <p className="note">{oName ? `הזדמנות: ${oName} · ` : ''}{cur.approvedBy ? `אושרה ע״י ${name(cur.approvedBy)}` : 'טרם אושרה ע״י גורם מוסמך'}</p></Modal>;
}
