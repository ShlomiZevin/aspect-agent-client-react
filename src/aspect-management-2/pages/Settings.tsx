/* eslint-disable @typescript-eslint/no-explicit-any -- same style as the other screens */
/**
 * "הגדרות" (admin): customers, employees and partners in one place — add, edit, "לא פעיל", delete
 * (only when nothing points at it; the server answers 409 otherwise) — and the Excel paste import.
 */
import { useState, type CSSProperties } from 'react';
import { useSearchParams } from '../router';
import { api } from '../api';
import { useApi, useAction, alertBox } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Loading, ErrorBox, Tag } from '../components/ui';
import { CustomerModal, CustomerActions, DeleteCustomer } from './Customers';
import { EmployeeModal } from './Admin';

const ROLE_HE: Record<string, string> = { ceo: 'מנכ״ל', admin: 'מנהל מערכת', dept: 'מנהל מחלקה', pm: 'מנהל פרויקט', emp: 'עובד', finance: 'כספים', sales: 'מכירות' };
const EMP_COLS = ['שם', 'תפקיד', 'מחלקה', 'מנהל ישיר', 'תאריך תחילה', 'היקף משרה', 'שעות שבועיות', 'הרשאה', 'עלות שעה', 'תעריף חיוב', 'מיומנויות', 'אימייל'];
const CUST_COLS = ['שם', 'שותף', 'תחום', 'סטטוס', 'מודל התקשרות', 'תעריף שעתי', 'הכנסה חודשית', 'בנק שעות', 'מנהל לקוח', 'איש קשר', 'תפקיד איש קשר', 'אימייל', 'מוצרים', 'הערות'];
const heCount = (parts: [number, string][]) => { const p = parts.filter(([n]) => n).map(([n, w]) => `${n} ${w}`); return p.length > 1 ? `${p.slice(0, -1).join(', ')} ו-${p[p.length - 1]}` : (p[0] ?? ''); };
const search: CSSProperties = { height: 40, border: '1px solid var(--line)', borderRadius: 9, background: 'var(--bg)', padding: '0 10px', fontSize: 15, minWidth: 220 };

type Tab = 'customers' | 'employees' | 'partners' | 'import';
export function Settings() {
  const { can } = useAuth(); const [params, setParams] = useSearchParams(); const tab = (params.get('tab') as Tab) || 'customers';
  const custs = useApi<any[]>(can('admin') ? '/customers' : null); const users = useApi<any[]>(can('admin') ? '/admin/users' : null); const partners = useApi<any[]>('/partners');
  if (!can('admin')) return <ErrorBox error={new Error('אין הרשאה: ניהול מערכת')} />;
  if (custs.isLoading || users.isLoading) return <Loading />; if (custs.error || users.error) return <ErrorBox error={custs.error || users.error} />;
  const tabs: [Tab, string][] = [['customers', `לקוחות (${custs.data!.length})`], ['employees', `עובדים (${users.data!.length})`], ['partners', `שותפים (${partners.data?.length ?? 0})`], ['import', 'ייבוא מ-Excel']];
  return <><h1>הגדרות</h1><p className="sub">הוספה, עריכה והסרה של לקוחות, עובדים ושותפים · כל שינוי נרשם ביומן הפעולות</p>
    <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setParams(k === 'customers' ? {} : { tab: k }, { replace: true })}>{l}</button>)}</div>
    {tab === 'customers' ? <CustomersTab list={custs.data!} /> : tab === 'employees' ? <EmployeesTab rows={users.data!} /> : tab === 'partners' ? <Partners list={partners.data ?? []} /> : <Import rows={users.data!} />}</>;
}

function CustomersTab({ list }: { list: any[] }) {
  const [q, setQ] = useState(''); const [edit, setEdit] = useState<any>(null); const [del, setDel] = useState<any>(null);
  const t = q.trim(); const rows = list.filter(c => !t || c.name.includes(t) || (c.industry ?? '').includes(t));
  return <><div className="row" style={{ marginBottom: 10 }}><input type="search" placeholder="חיפוש לקוח" value={q} onChange={e => setQ(e.target.value)} style={search} /><span className="sp" /><button className="btn pri" onClick={() => setEdit({})}>+ הוספת לקוח</button></div>
    <div className="card scroll"><table className="stack"><thead><tr><th>לקוח</th><th>שותף</th><th>תחום</th><th>סטטוס</th><th>מודל</th><th>מנהל לקוח</th><th>איש קשר</th><th className="n">פרויקטים</th><th /></tr></thead><tbody>
      {rows.map(c => <tr key={c.id}><td data-l="לקוח"><b>{c.name}</b></td><td data-l="שותף">{c.partner ?? '—'}</td><td data-l="תחום">{c.industry}</td><td data-l="סטטוס"><Tag s={c.status} /></td><td data-l="מודל">{c.engagementModel}</td><td data-l="מנהל לקוח">{c.accountManager ?? '—'}</td><td data-l="איש קשר">{c.contacts?.[0]?.name ?? '—'}</td><td data-l="פרויקטים" className="n">{c.refs?.projects ?? 0}</td>
        <td><CustomerActions c={c} onEdit={() => setEdit(c)} onDelete={() => setDel(c)} /></td></tr>)}
      {!rows.length && <tr><td colSpan={9} className="empty">אין לקוחות</td></tr>}</tbody></table></div>
    <p className="note">"לא פעיל" מסתיר את הלקוח מרשימות הבחירה ושומר את כל ההיסטוריה. מחיקה אפשרית רק ללקוח בלי פרויקטים, דיווחים ומשימות.</p>
    {edit && <CustomerModal c={edit} onClose={() => setEdit(null)} />}
    {del && <DeleteCustomer c={del} onClose={() => setDel(null)} />}</>;
}

function EmployeesTab({ rows }: { rows: any[] }) {
  const { me } = useAuth(); const [q, setQ] = useState(''); const [edit, setEdit] = useState<any>(null); const [del, setDel] = useState<any>(null);
  const active = useAction(({ id, on }: { id: string; on: boolean }) => api(`/admin/employees/${id}`, { method: 'PATCH', body: { active: on } }));
  const t = q.trim(); const list = rows.filter(r => !t || r.name.includes(t) || (r.title ?? '').includes(t) || (r.employee?.department ?? '').includes(t));
  const nameOf = (id?: string | null) => rows.find(r => r.employeeId === id)?.name ?? '—';
  return <><div className="row" style={{ marginBottom: 10 }}><input type="search" placeholder="חיפוש עובד" value={q} onChange={e => setQ(e.target.value)} style={search} /><span className="sp" /><button className="btn pri" onClick={() => setEdit({})}>+ הוספת עובד</button></div>
    <div className="card scroll"><table className="stack"><thead><tr><th>עובד</th><th>תפקיד</th><th>מחלקה</th><th>מנהל ישיר</th><th>הרשאת מערכת</th><th className="n">שעות שבועיות</th><th>מצב</th><th /></tr></thead><tbody>
      {list.map(r => <tr key={r.employeeId}><td data-l="עובד"><b>{r.name}</b></td><td data-l="תפקיד">{r.title}</td><td data-l="מחלקה">{r.employee?.department ?? '—'}</td><td data-l="מנהל ישיר">{nameOf(r.employee?.managerId)}</td><td data-l="הרשאה">{r.user ? ROLE_HE[r.user.systemRole] ?? r.user.systemRole : <span className="note">אין התחברות</span>}</td><td data-l="שעות שבועיות" className="n">{r.employee?.hoursPerWeek}</td>
        <td data-l="מצב">{r.employeeActive ? <Tag s="פעיל" cls="g" /> : <Tag s="לא פעיל" cls="r" />}</td>
        <td style={{ whiteSpace: 'nowrap' }}><button className="btn sm" onClick={() => setEdit(r)}>עריכה</button> {r.employeeId === me?.employeeId ? <span className="note">זה אתה</span> : <><button className="btn sm" disabled={active.isPending} onClick={() => active.mutate({ id: r.employeeId, on: !r.employeeActive })}>{r.employeeActive ? 'לא פעיל' : 'הפעלה'}</button> <button className="btn sm danger" onClick={() => setDel(r)}>מחיקה</button></>}</td></tr>)}
      {!list.length && <tr><td colSpan={8} className="empty">אין עובדים</td></tr>}</tbody></table></div>
    <p className="note">לעובד שעזב עדיף לסמן "לא פעיל": הוא לא יוכל להיכנס, והשעות שלו נשארות בדוחות. הרשאות והתחברות – במסך "הרשאות ומשתמשים".</p>
    {edit && <EmployeeModal row={edit} all={rows} onClose={() => setEdit(null)} />}
    {del && <DeleteEmployee r={del} onClose={() => setDel(null)} />}</>;
}

/** Delete only an employee nothing points at; their open tasks move to "ללא אחראי". Otherwise offer "לא פעיל". */
function DeleteEmployee({ r, onClose }: { r: any; onClose: () => void }) {
  const x = r.refs ?? {}; const used = heCount([[x.time, 'דיווחי שעות'], [x.projects, 'פרויקטים בניהולו'], [x.customers, 'לקוחות בניהולו'], [x.doneTasks, 'משימות שהושלמו'], [x.sales, 'רישומי מכירות'], [x.other, 'תגובות ואישורים']]);
  const del = useAction(() => api(`/admin/employees/${r.employeeId}`, { method: 'DELETE' }), onClose);
  const off = useAction(() => api(`/admin/employees/${r.employeeId}`, { method: 'PATCH', body: { active: false } }), onClose);
  return <Modal title={`מחיקת עובד · ${r.name}`} onClose={onClose} footer={used
    ? <>{r.employeeActive && <button className="btn pri" disabled={off.isPending} onClick={() => off.mutate(undefined)}>סימון "לא פעיל"</button>}<button className="btn" onClick={onClose}>ביטול</button></>
    : <><button className="btn danger" disabled={del.isPending} onClick={() => del.mutate(undefined, { onSuccess: (res: any) => res?.unassignedTasks && alertBox(`${r.name} נמחק. ${res.unassignedTasks} משימות פתוחות עברו ל"ללא אחראי"`) })}>מחיקה</button><button className="btn" onClick={onClose}>ביטול</button></>}>
    {used ? <p>לעובד יש {used}, ולכן אי אפשר למחוק. "לא פעיל" סוגר את הכניסה שלו ושומר את הנתונים.</p>
      : <p>למחוק את {r.name}?{x.openTasks ? ` ${x.openTasks} המשימות הפתוחות שלו יעברו ל"ללא אחראי".` : ''} אי אפשר לבטל.</p>}</Modal>;
}

/** Sales channels: Aspect direct / Verifone / Priority… The first one is the default for a new customer. */
function Partners({ list }: { list: any[] }) {
  const [name, setName] = useState(''); const [rename, setRename] = useState<any>(null); const [remove, setRemove] = useState<any>(null);
  const add = useAction(() => api('/admin/partners', { method: 'POST', body: { name: name.trim() } }), () => setName(''));
  const patch = useAction(({ id, body }: { id: string; body: unknown }) => api(`/admin/partners/${id}`, { method: 'PATCH', body }));
  const up = useAction((id: string) => api(`/admin/partners/${id}/up`, { method: 'POST' }));
  const def = list.find(p => p.isDirect) ?? list[0];
  return <div className="card" style={{ maxWidth: 640 }}><p>דרך מי הגיע כל לקוח: ישיר של אספקט, או דרך שותף תוכנה. השותף הראשון ברשימה הוא ברירת המחדל ללקוח חדש.</p>
    <ul className="list">{list.map((p, i) => <li key={p.id}><span><b>{p.name}</b> {p.isDirect && <Tag s="ברירת מחדל" />}<div className="note">{p.customers ?? 0} לקוחות</div></span><span className="row" style={{ flexWrap: 'nowrap' }}>
      {i > 0 && <button className="btn sm" disabled={up.isPending} onClick={() => up.mutate(p.id)} aria-label="למעלה">↑</button>}
      <button className="btn sm" onClick={() => setRename(p)}>שינוי שם</button>
      {!p.isDirect && <><button className="btn sm" onClick={() => patch.mutate({ id: p.id, body: { isDirect: true } })}>קבע כברירת מחדל</button><button className="btn sm danger" onClick={() => setRemove(p)}>הסרה</button></>}</span></li>)}</ul>
    <div className="row filters" style={{ marginTop: 10 }}><input value={name} onChange={e => setName(e.target.value)} placeholder="שותף חדש, למשל SAP Business One" style={{ flex: 1 }} /><button className="btn pri" disabled={name.trim().length < 2 || add.isPending} onClick={() => add.mutate(undefined)}>הוספה</button></div>
    {rename && <RenamePartner p={rename} onClose={() => setRename(null)} />}
    {remove && <RemovePartner p={remove} to={def?.name} onClose={() => setRemove(null)} />}</div>;
}
function RenamePartner({ p, onClose }: { p: any; onClose: () => void }) {
  const [name, setName] = useState(p.name);
  const save = useAction(() => api(`/admin/partners/${p.id}`, { method: 'PATCH', body: { name: name.trim() } }), onClose);
  return <Modal title="שינוי שם שותף" onClose={onClose} footer={<button className="btn pri" disabled={name.trim().length < 2 || name.trim() === p.name || save.isPending} onClick={() => save.mutate(undefined)}>שמירה</button>}>
    <div className="fx"><Field label="שם" wide><input value={name} onChange={e => setName(e.target.value)} /></Field></div></Modal>;
}
function RemovePartner({ p, to, onClose }: { p: any; to?: string; onClose: () => void }) {
  const del = useAction(() => api(`/admin/partners/${p.id}`, { method: 'DELETE' }), onClose);
  return <Modal title={`הסרת שותף · ${p.name}`} onClose={onClose} footer={<><button className="btn danger" disabled={del.isPending} onClick={() => del.mutate(undefined)}>הסרה</button><button className="btn" onClick={onClose}>ביטול</button></>}>
    <p>{p.customers ? `${p.customers} לקוחות יעברו ל"${to}". להסיר?` : `להסיר את ${p.name}?`}</p></Modal>;
}

/** Table text pasted from Excel (tab-separated) or a CSV: quotes, "" inside quotes and line breaks inside a quoted cell. */
function parseTable(txt: string): Record<string, string>[] {
  const text = txt.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const firstLine = text.split('\n').find(l => l.trim()) ?? '';
  const sep = firstLine.includes('\t') ? '\t' : ','; const out: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"' && cur === '') q = true;
    else if (ch === sep) { row.push(cur.trim()); cur = ''; }
    else if (ch === '\n') { row.push(cur.trim()); out.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  row.push(cur.trim()); out.push(row);
  const lines = out.filter(r => r.some(c => c));
  if (lines.length < 2) return [];
  const head = lines[0].map(h => h.replace(/^\uFEFF/, '').trim());
  return lines.slice(1).map(v => Object.fromEntries(head.map((h, i) => [h, v[i] ?? ''])));
}

function Import({ rows }: { rows: any[] }) {
  const [emp, setEmp] = useState(''); const [cust, setCust] = useState(''); const [res, setRes] = useState<Record<string, string[]>>({});
  const [one, setOne] = useState<'' | 'emp' | 'cust'>('');
  const run = useAction(({ kind, text }: { kind: 'employees' | 'customers'; text: string }) => api(`/admin/import/${kind}`, { method: 'POST', body: { rows: parseTable(text) } }));
  const go = (kind: 'employees' | 'customers', text: string, clear: () => void) => {
    const parsed = parseTable(text);
    if (!parsed.length || !('שם' in parsed[0])) { setRes({ ...res, [kind]: ['לא נמצאו שורות. ודא שהשורה הראשונה היא שורת הכותרות, ושיש בה עמודת "שם".'] }); return; }
    run.mutate({ kind, text }, { onSuccess: (r: any) => { clear(); setRes({ ...res, [kind]: [
      `נוצרו ${r.created} · עודכנו ${r.updated}${r.errors.length ? ` · ${r.errors.length} שורות עם שגיאה` : ''}`,
      ...r.errors.map((e: any) => `✖ שורה ${e.row}: ${e.error}`), ...r.warnings.map((w: string) => `• ${w}`),
      ...(r.withoutEmail ? [`${r.withoutEmail} עובדים בלי אימייל: נשמרו בלי התחברות. מוסיפים מייל בכרטיס העובד.`] : []),
      ...(r.users ? [`${r.users} עובדים קיבלו משתמש. סיסמה נותנים בכפתור "סיסמה חדשה" במסך הרשאות ומשתמשים.`] : []),
      ...(r.newPartners?.length ? [`שותפים חדשים: ${r.newPartners.join(', ')}`] : [])] }); } });
  };
  const copy = (cols: string[]) => navigator.clipboard?.writeText(cols.join('\t')).then(() => alertBox('שורת הכותרות הועתקה. מדביקים אותה בשורה הראשונה ב-Excel.'));
  const ta: CSSProperties = { width: '100%', border: '1px solid var(--line)', borderRadius: 9, background: 'var(--bg)', padding: 8, fontSize: 14, minHeight: 150, resize: 'vertical' };
  const card = (kind: 'employees' | 'customers', title: string, cols: string[], note: string, text: string, setText: (s: string) => void, single: 'emp' | 'cust', singleLabel: string) =>
    <div className="card"><h2>{title}</h2><p className="note">מעתיקים טבלה מ-Excel כולל שורת הכותרות ומדביקים כאן. עמודות: {cols.join(' · ')}. {note}</p>
      <textarea value={text} onChange={e => setText(e.target.value)} placeholder={cols.join('\t')} style={ta} dir="auto" />
      <div className="row" style={{ marginTop: 8 }}><button className="btn pri" disabled={!text.trim() || run.isPending} onClick={() => go(kind, text, () => setText(''))}>ייבוא</button><button className="btn" onClick={() => copy(cols)}>העתקת שורת כותרות</button><button className="btn" onClick={() => setOne(single)}>{singleLabel}</button></div>
      {res[kind] && <ul className="list" style={{ marginTop: 8 }}>{res[kind].map((l, i) => <li key={i} className={l.startsWith('✖') ? 'bad' : ''}>{l}</li>)}</ul>}</div>;
  return <><p className="sub">קודם מייבאים עובדים, ואחר כך לקוחות (מנהל הלקוח הוא שם של עובד). שם קיים מתעדכן, שם חדש נוצר.</p>
    <div className="grid g2">
      {card('employees', 'ייבוא עובדים', EMP_COLS, 'הרשאה: מנכ״ל / מנהל מערכת / מנהל מחלקה / מנהל פרויקט / עובד / כספים / מכירות (ריק = עובד). אימייל = שם המשתמש להתחברות.', emp, setEmp, 'emp', '+ עובד יחיד')}
      {card('customers', 'ייבוא לקוחות', CUST_COLS, 'מודל: פרויקט / בנק שעות / ריטיינר / SaaS. שותף ריק = ברירת המחדל.', cust, setCust, 'cust', '+ לקוח יחיד')}
    </div>
    <p className="note" style={{ marginTop: 12 }}>כל ייבוא נרשם ביומן הפעולות.</p>
    {one === 'emp' && <EmployeeModal row={{}} all={rows} onClose={() => setOne('')} />}
    {one === 'cust' && <CustomerModal c={{}} onClose={() => setOne('')} />}</>;
}
