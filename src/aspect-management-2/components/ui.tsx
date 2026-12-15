import { useEffect, type ReactNode } from 'react';
import { useNavigate } from '../router';
import { hrs, date as fdate } from '../format';

export function Kpi({ label, value, note, to, hero }: { label: string; value: ReactNode; note?: ReactNode; to?: string; hero?: boolean }) {
  const nav = useNavigate();
  return <button className={`kpi ${hero ? 'hero' : ''}`} onClick={() => to && nav(to)}><span>{label}</span><b>{value}</b>{note && <em>{note}</em>}</button>;
}

const TAG: Record<string, string> = { 'הושלמה': 'g', 'הושלם': 'g', 'זכייה': 'g', approved: 'g', 'אושרה': 'g', 'בביצוע': 'b', 'בבדיקה': 'b', 'בבדיקות': 'b', 'משא ומתן': 'b', 'נשלחה': 'b', 'ממתינה ללקוח': 'a', 'ממתין ללקוח': 'a', pending: 'a', 'טיוטה': 'a', 'ממתינה להחלטת הנהלה': 'r', 'בסיכון': 'r', 'הפסד': 'r', rejected: 'r', 'נדחתה': 'r' };
const HE: Record<string, string> = { approved: 'מאושר', pending: 'ממתין לאישור', rejected: 'נדחה' };
export const Tag = ({ s, cls }: { s: string; cls?: string }) => <span className={`tag ${cls ?? TAG[s] ?? ''}`}>{HE[s] ?? s}</span>;
export const Prio = ({ p }: { p: string }) => <Tag s={p} cls={p === 'קריטית' ? 'r' : p === 'גבוהה' ? 'a' : ''} />;
export const Bar = ({ v, cls }: { v: number; cls?: string }) => <div className="bar"><i className={cls} style={{ width: `${Math.max(0, Math.min(100, v * 100))}%` }} /></div>;
export const Empty = ({ children = 'אין נתונים להצגה' }: { children?: ReactNode }) => <p className="empty">{children}</p>;
export const Loading = () => <p className="empty">טוען…</p>;
export const ErrorBox = ({ error }: { error: unknown }) => <p className="empty bad">{(error as Error)?.message || 'שגיאה'}</p>;

/** Stacked monthly columns: dark = v, grey = v2. */
export function Cols({ data, fmt = hrs }: { data: { label: string; v: number; v2?: number }[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...data.map(d => d.v + (d.v2 || 0)));
  return <><div className="cols">{data.map(d => <div className="c" key={d.label}><b>{fmt(d.v + (d.v2 || 0))}</b>{d.v2 ? <i className="s" style={{ height: `${d.v2 / max * 85}%` }} /> : null}<i style={{ height: `${d.v / max * 85}%` }} /></div>)}</div>
    <div className="collab">{data.map(d => <span key={d.label}>{d.label}</span>)}</div></>;
}
export function HBars({ rows, fmt = r => hrs(r.v) }: { rows: { label: string; v: number; max?: number; cls?: string; onClick?: () => void }[]; fmt?: (r: { v: number }) => string }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  return <div className="hbars">{rows.map(r => <div className="hb" key={r.label} onClick={r.onClick} style={{ cursor: r.onClick ? 'pointer' : undefined }}><span>{r.label}</span><Bar v={r.v / (r.max || max)} cls={r.cls} /><span style={{ textAlign: 'end' }}>{fmt(r)}</span></div>)}</div>;
}

/** A dialog that always fits the screen: the title stays on top, the save buttons stay at the bottom and
    only the middle scrolls (small laptop screens hid "שמירה"). Clicking the grey background does NOT close
    it — grabbing the scrollbar there used to throw away what was typed. Close = ✕ or Esc. */
export function Modal({ title, onClose, children, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return <div className="ov show"><div className="modal" role="dialog" aria-modal="true">
    <div className="row mh"><h2 style={{ margin: 0 }}>{title}</h2><span className="sp" /><button className="btn sm" onClick={onClose} aria-label="סגירה">✕</button></div>
    <div className="mb">{children}</div>
    {footer && <div className="row mf">{footer}</div>}</div></div>;
}

export interface TaskRow { id: string; num: number; title: string; customer?: string; project?: string; owner?: string; priority: string; status: string; dueDate?: string; late: boolean; lateDays: number; actualHours: number; estimateHours?: number; blockers?: string }
export function TaskTable({ rows, onOpen, noCustomer }: { rows: TaskRow[]; onOpen: (id: string) => void; noCustomer?: boolean }) {
  if (!rows.length) return <Empty>אין משימות להצגה</Empty>;
  return <div className="scroll"><table className="stack"><thead><tr><th>#</th><th>משימה</th>{!noCustomer && <th>לקוח / פרויקט</th>}<th>אחראי</th><th>עדיפות</th><th>סטטוס</th><th>יעד</th><th className="n">שעות</th></tr></thead><tbody>
    {rows.map(t => <tr key={t.id} className="click" onClick={() => onOpen(t.id)}>
      <td data-l="#">{t.num}</td><td data-l="משימה"><b>{t.title}</b>{t.blockers && <div className="note bad">⛔ {t.blockers}</div>}</td>
      {!noCustomer && <td data-l="לקוח">{t.customer}<div className="note">{t.project}</div></td>}
      <td data-l="אחראי">{t.owner ?? <Tag s="ללא אחראי" cls="r" />}</td><td data-l="עדיפות"><Prio p={t.priority} /></td><td data-l="סטטוס"><Tag s={t.status} /></td>
      <td data-l="יעד" className={t.late ? 'bad' : ''} style={{ whiteSpace: 'nowrap' }}>{fdate(t.dueDate)}{t.late ? ` · ${t.lateDays} ימי איחור` : ''}</td>
      <td data-l="שעות" className={`n ${t.estimateHours && t.actualHours > t.estimateHours ? 'bad' : ''}`}>{hrs(t.actualHours)} / {hrs(t.estimateHours)}</td></tr>)}
  </tbody></table></div>;
}

/** Generic labelled field for forms. */
export function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <label className={wide ? 'w' : undefined}>{label}{children}</label>;
}
