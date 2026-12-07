/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useMemo, useState } from 'react';
import { Link } from '../router';
import { api } from '../api';
import { useApi, useAction, alertBox } from '../hooks';
import { useAuth } from '../auth';
import { Tag } from '../components/ui';
import { ACTIVITY_TYPES, addDays, date, hrs, todayIso } from '../format';

const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const fromMin = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const TYPE_BY_CAT: Record<string, string> = { AI: 'פיתוח', BI: 'פיתוח', 'פיתוח': 'פיתוח', 'תמיכה': 'תמיכה', 'תחזוקה': 'תחזוקה', 'הדרכה': 'הדרכה', 'הטמעה': 'הטמעה', 'ניהול': 'ניהול פרויקט', 'מכירות': 'מכירות ושיווק' };

/** Employee link (/report): from–to, customer, project, task. Mobile-first, no sidebar. */
export function QuickReport() {
  const { me } = useAuth(); const [day, setDay] = useState(todayIso());
  const opts = useApi<any>('/report/options'); const entries = useApi<any[]>(`/time?employeeId=me&from=${day}&to=${day}`);
  const sorted = useMemo(() => [...(entries.data ?? [])].sort((a, b) => String(a.startTime ?? '99').localeCompare(String(b.startTime ?? '99'))), [entries.data]);
  const lastEnd = sorted.map(e => e.endTime).filter(Boolean).sort().pop();
  const now = Math.min(23 * 60 + 45, Math.round((new Date().getHours() * 60 + new Date().getMinutes()) / 15) * 15);
  const o = opts.data;
  const [f, setF] = useState<any>({}); const v = { startTime: lastEnd ?? '09:00', activityType: 'פיתוח', billable: true, ...f };
  if (!f.endTime && !v.endTime) v.endTime = fromMin(Math.max(toMin(v.startTime) + 60, day === todayIso() ? now : 0));
  const set = (p: any) => setF({ ...v, ...p });
  const save = useAction(() => api('/time', { method: 'POST', body: { date: day, startTime: v.startTime, endTime: v.endTime, customerId: v.customerId, projectId: v.projectId || null, taskId: v.taskId || null, activityType: v.activityType, description: v.description?.trim() || o?.tasks.find((t: any) => t.id === v.taskId)?.title || o?.projects.find((p: any) => p.id === v.projectId)?.name || 'עבודה', billable: v.billable, source: 'report' } }), () => { alertBox('נשמר ✓'); setF({ startTime: v.endTime, customerId: v.customerId, projectId: v.projectId, activityType: v.activityType, billable: v.billable }); });
  const del = useAction((id: string) => api(`/time/${id}`, { method: 'DELETE' }));
  const dur = (toMin(v.endTime) - toMin(v.startTime)) / 60;
  const projects = (o?.projects ?? []).filter((p: any) => p.customerId === v.customerId).sort((a: any, b: any) => +b.mine - +a.mine);
  const tasks = (o?.tasks ?? []).filter((t: any) => v.projectId ? t.projectId === v.projectId : t.customerId === v.customerId).sort((a: any, b: any) => +b.mine - +a.mine);
  const locked = o?.locked.includes(day.slice(0, 7)); const total = sorted.reduce((t, e) => t + e.hours, 0);
  const field: React.CSSProperties = { height: 48, fontSize: 17, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--bg)', padding: '0 10px', color: 'var(--ink)' };
  return <div style={{ maxWidth: 680, margin: '0 auto', padding: 16 }}>
    <div className="row"><div className="brand" style={{ padding: 0 }}><i>A</i></div><div><h1 style={{ fontSize: 24 }}>דיווח שעות</h1><p className="sub" style={{ margin: 0 }}>{me?.name}</p></div><span className="sp" /><Link className="btn sm" to="/">למערכת המלאה</Link></div>
    <div className="row" style={{ margin: '14px 0' }}><button className="btn sm" onClick={() => setDay(addDays(day, -1))}>→ יום קודם</button><input type="date" value={day} max={todayIso()} onChange={e => setDay(e.target.value)} style={{ ...field, height: 40 }} /><button className="btn sm" disabled={day >= todayIso()} onClick={() => setDay(addDays(day, 1))}>יום הבא ←</button><span className="sp" /><span>סה״כ <b>{hrs(total)}</b> ש׳</span></div>
    {locked ? <div className="insight r">החודש נעול לדיווח. לתיקון פנה למנהל.</div> :
    <form className="card" style={{ display: 'grid', gap: 10 }} onSubmit={e => { e.preventDefault(); if (!(dur > 0)) return alertBox('שעת הסיום חייבת להיות אחרי שעת ההתחלה'); if (!v.customerId) return alertBox('בחר לקוח'); save.mutate(undefined); }}>
      <div className="grid g2" style={{ gridTemplateColumns: '1fr 1fr' }}><label className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>משעה<input type="time" step={900} value={v.startTime} onChange={e => set({ startTime: e.target.value })} style={field} /></label><label className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>עד שעה<input type="time" step={900} value={v.endTime} onChange={e => set({ endTime: e.target.value })} style={field} /></label></div>
      <div style={{ fontSize: 30, fontWeight: 800, textAlign: 'center' }} className={dur > 0 ? '' : 'bad'}>{dur > 0 ? `${hrs(dur)} שעות` : 'שעת הסיום לפני ההתחלה'}</div>
      <label className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>לקוח<select style={field} value={v.customerId ?? ''} onChange={e => { const c = o.customers.find((x: any) => x.id === e.target.value); set({ customerId: e.target.value, projectId: '', taskId: '', billable: !c?.internal }); }}><option value="">בחר לקוח…</option>{(o?.customers ?? []).sort((a: any, b: any) => +b.mine - +a.mine).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>פרויקט<select style={field} value={v.projectId ?? ''} onChange={e => set({ projectId: e.target.value, taskId: '' })}><option value="">{projects.length ? 'בחר פרויקט…' : 'אין פרויקטים פעילים'}</option>{projects.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>משימה<select style={field} value={v.taskId ?? ''} onChange={e => { const t = o.tasks.find((x: any) => x.id === e.target.value); set({ taskId: e.target.value, ...(t ? { activityType: TYPE_BY_CAT[t.category] ?? v.activityType, billable: t.billable } : {}) }); }}><option value="">ללא משימה מסוימת</option>{tasks.map((t: any) => <option key={t.id} value={t.id}>#{t.num} {t.title}{t.mine ? ' ★' : ''}</option>)}</select></label>
      <label className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>סוג פעילות<select style={field} value={v.activityType} onChange={e => set({ activityType: e.target.value })}>{ACTIVITY_TYPES.map(a => <option key={a}>{a}</option>)}</select></label>
      <label className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>מה עשיתי<textarea style={{ ...field, height: 70, padding: 10 }} value={v.description ?? ''} onChange={e => set({ description: e.target.value })} placeholder="לא חובה אם נבחרה משימה" /></label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!v.billable} onChange={e => set({ billable: e.target.checked })} style={{ width: 22, height: 22 }} /> לחיוב לקוח</label>
      <button className="btn pri" style={{ height: 54, fontSize: 18, justifyContent: 'center' }} disabled={save.isPending}>שמירת דיווח</button>
    </form>}
    <div className="card" style={{ marginTop: 14 }}><h2>הדיווחים של {day === todayIso() ? 'היום' : date(day)}</h2><ul className="list">
      {sorted.map(e => <li key={e.id}><span><b>{e.startTime ? `${e.startTime}–${e.endTime}` : ''}</b> {e.customer}{e.project ? ` · ${e.project}` : ''}<div className="note" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{e.task ?? e.description}</div></span><span className="row" style={{ flexWrap: 'nowrap' }}><b>{hrs(e.hours)}</b><Tag s={e.status} />{e.status !== 'approved' && !e.locked && <button className="btn sm danger" onClick={() => del.mutate(e.id)} aria-label="מחיקה">✕</button>}</span></li>)}
      {!sorted.length && <li className="empty">עוד אין דיווחים ליום זה</li>}</ul></div>
    <p className="note" style={{ textAlign: 'center' }}>כל דיווח נכנס מיד למערכת ומחכה לאישור המנהל. ★ = משימה שאתה אחראי עליה.</p>
  </div>;
}
