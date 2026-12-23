/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useState } from 'react';
import { api, BASE } from '../api';
import { useNavigate } from '../router';
import { useApi, useAction } from '../hooks';
import { useAuth } from '../auth';
import { Modal, Field, Loading, ErrorBox, Tag } from '../components/ui';
import { date } from '../format';

const SHORT: Record<string, string> = { report: 'דיווח שעות', ai: 'עוזר AI', 'ops.read.all': 'צפייה בהכל', 'ops.write.all': 'עריכת הכל', 'time.approve': 'אישור שעות', 'time.lock': 'נעילת תקופות', 'people.read': 'עובדים', 'finance.read': 'כספים', sales: 'מכירות', 'quote.approve': 'אישור הצעות', 'audit.read': 'יומן', admin: 'ניהול מערכת' };
const ROLE_HE: Record<string, string> = { ceo: 'מנכ״ל', admin: 'מנהל מערכת', dept: 'מנהל מחלקה', pm: 'מנהל פרויקט', emp: 'עובד', finance: 'כספים', sales: 'מכירות' };

/** Users & permissions: per-user role, personal add/deny, activate/deactivate; editable role matrix. */
export function Admin() {
  const [tab, setTab] = useState<'users' | 'roles' | 'requests' | 'share'>('users'); const [adding, setAdding] = useState(false); const nav = useNavigate();
  const perms = useApi<any>('/admin/permissions'); const users = useApi<any[]>('/admin/users'); const reqs = useApi<any[]>('/admin/access-requests');
  if (perms.isLoading || users.isLoading) return <Loading />; if (perms.error) return <ErrorBox error={perms.error} />; if (users.error) return <ErrorBox error={users.error} />;
  const rows = users.data!, n = reqs.data?.length ?? 0;
  const tabs: [typeof tab, string][] = [['users', 'משתמשים'], ['roles', 'הרשאות לפי תפקיד'], ['requests', `בקשות גישה${n ? ` (${n})` : ''}`], ['share', 'שיתוף וקישור דיווח']];
  return <><div className="row"><div><h1>הרשאות ומשתמשים</h1><p className="sub">{rows.filter(r => r.user).length} מתוך {rows.length} עובדים עם התחברות · {rows.filter(r => !r.employeeActive || r.user?.active === false).length} מושבתים · שינוי נכנס לתוקף מיידית ונרשם ביומן הפעולות</p></div><span className="sp" /><button className="btn pri" onClick={() => setAdding(true)}>+ עובד חדש</button></div>
    {adding && <EmployeeModal row={{}} all={rows} onClose={() => setAdding(false)} />}
    <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}<button onClick={() => nav('/settings?tab=partners')}>שותפים ←</button></div>
    {tab === 'users' ? <Users rows={rows} catalogue={perms.data.catalogue} roles={perms.data.roles} /> : tab === 'roles' ? <Roles data={perms.data} /> : tab === 'requests' ? <Requests list={reqs.data ?? []} rows={rows} /> : <Share />}</>;
}

function Users({ rows, catalogue, roles }: { rows: any[]; catalogue: { key: string; label: string }[]; roles: Record<string, string[]> }) {
  const { me } = useAuth(); const [edit, setEdit] = useState<any>(null); const [create, setCreate] = useState<any>(null); const [reset, setReset] = useState<any>(null); const [emp, setEmp] = useState<any>(null); const [login, setLogin] = useState<any>(null);
  const patch = useAction(({ id, body }: { id: string; body: unknown }) => api(`/admin/users/${id}`, { method: 'PATCH', body }));
  const label = (k: string) => SHORT[k] ?? catalogue.find(c => c.key === k)?.label ?? k;
  return <><div className="card scroll"><table className="stack"><thead><tr><th>עובד</th><th>התחברות</th><th>תפקיד</th><th>הרשאות בפועל</th><th>גישה</th><th /></tr></thead><tbody>
    {rows.map(r => <tr key={r.employeeId}><td><b>{r.name}</b><div className="note">{r.title}</div></td>
      <td>{r.user ? <>{r.user.email}<div className="note">כניסה אחרונה: {r.user.lastLoginAt ? date(r.user.lastLoginAt) : '—'}</div><div className="note">{loginNote(r.user.login)}</div></> : <button className="btn sm" onClick={() => setCreate({ employeeId: r.employeeId, name: r.name, email: '', systemRole: 'emp' })}>יצירת משתמש</button>}</td>
      <td>{r.user && <select value={r.user.systemRole} onChange={e => patch.mutate({ id: r.user.id, body: { systemRole: e.target.value } })}>{Object.entries(ROLE_HE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</td>
      <td>{r.user?.effective.map((p: string) => <span key={p} className={`tag ${r.user.extraPermissions.includes(p) ? 'b' : ''}`}>{label(p)}</span>)}{r.user?.deniedPermissions.length ? <div className="note bad">נחסם: {r.user.deniedPermissions.map(label).join(', ')}</div> : null}</td>
      <td>{r.user && (r.user.active ? <Tag s="פעיל" cls="g" /> : <Tag s="מושבת" cls="r" />)}</td>
      <td style={{ whiteSpace: 'nowrap' }}><button className="btn sm" onClick={() => setEmp(r)}>עריכה</button> {r.user && <><button className="btn sm" onClick={() => setEdit(r)}>התאמה אישית</button> <button className="btn sm" onClick={() => setReset(r)}>סיסמה חדשה</button> {r.user.id !== me?.userId && <><button className="btn sm" onClick={() => setLogin(r)}>החלפה / ניתוק</button> </>}{r.user.id !== me?.userId && <button className={`btn sm ${r.user.active ? 'danger' : ''}`} onClick={() => patch.mutate({ id: r.user.id, body: { active: !r.user.active } })}>{r.user.active ? 'השבתה' : 'הפעלה'}</button>}</>}</td></tr>)}
  </tbody></table></div><p className="note">רוצה להסיר עובד? לוחצים "השבתה" בשורה שלו. הוא לא יוכל להתחבר, והשעות והמשימות שלו נשמרות. תגית כחולה: הרשאה שנוספה אישית. כל משתמש מתחבר עם האימייל שלו וסיסמה.</p>
    {edit && <Override row={edit} catalogue={catalogue} rolePerms={roles[edit.user.systemRole] ?? []} onClose={() => setEdit(null)} />}
    {login && <LoginModal row={login} onClose={() => setLogin(null)} />}
    {create && <CreateUser v={create} onClose={() => setCreate(null)} />}
    {reset && <ResetPassword row={reset} onClose={() => setReset(null)} />}
    {emp && <EmployeeModal row={emp} all={rows} onClose={() => setEmp(null)} />}</>;
}

function Override({ row, catalogue, rolePerms, onClose }: { row: any; catalogue: { key: string; label: string }[]; rolePerms: string[]; onClose: () => void }) {
  const [state, setState] = useState<Record<string, '' | 'add' | 'deny'>>(Object.fromEntries(catalogue.map(c => [c.key, row.user.extraPermissions.includes(c.key) ? 'add' : row.user.deniedPermissions.includes(c.key) ? 'deny' : ''])));
  const save = useAction(() => api(`/admin/users/${row.user.id}`, { method: 'PATCH', body: { extraPermissions: Object.keys(state).filter(k => state[k] === 'add'), deniedPermissions: Object.keys(state).filter(k => state[k] === 'deny') } }), onClose);
  return <Modal title={`התאמה אישית · ${row.name}`} onClose={onClose} footer={<button className="btn pri" onClick={() => save.mutate(undefined)}>שמירה</button>}>
    <p className="note">התפקיד ({ROLE_HE[row.user.systemRole]}) קובע את ברירת המחדל. כאן מוסיפים או חוסמים הרשאה לעובד הזה בלבד.</p>
    <table><thead><tr><th>הרשאה</th><th style={{ textAlign: 'center' }}>מהתפקיד</th><th>החלטה לעובד</th></tr></thead><tbody>{catalogue.map(c => <tr key={c.key}><td>{c.label}</td><td style={{ textAlign: 'center' }}>{rolePerms.includes(c.key) ? '✓' : ''}</td><td><select value={state[c.key]} onChange={e => setState({ ...state, [c.key]: e.target.value as any })}><option value="">לפי התפקיד</option><option value="add">הוספה</option><option value="deny">חסימה</option></select></td></tr>)}</tbody></table></Modal>;
}

/* Aspect: people sign in with the platform's login (their email) and a password. Itzik's people
   can't handle complex passwords, so a generated one is "aspect" + 4 digits; he can type his own
   instead (8 characters at least). Shown once — only its hash is kept. */
const loginNote = (l?: { exists: boolean; active?: boolean; hasPassword?: boolean }) =>
  !l?.exists ? 'אין עדיין התחברות – "סיסמה חדשה" תיצור אותה' : !l.active ? 'ההתחברות חסומה' : l.hasPassword ? 'מתחבר/ת עם סיסמה' : 'אין סיסמה';

function PasswordChoice({ own, setOwn, value, setValue }: { own: boolean; setOwn: (b: boolean) => void; value: string; setValue: (s: string) => void }) {
  return <Field label="סיסמה" wide><div className="row">
    <label><input type="radio" checked={!own} onChange={() => setOwn(false)} /> סיסמה פשוטה אוטומטית (aspect ו-4 ספרות)</label>
    <label><input type="radio" checked={own} onChange={() => setOwn(true)} /> אקליד סיסמה בעצמי</label></div>
    {own && <input value={value} onChange={e => setValue(e.target.value)} placeholder="8 תווים לפחות" dir="ltr" autoComplete="new-password" />}</Field>;
}

function Reveal({ email, password }: { email: string; password: string }) {
  const [copied, setCopied] = useState(false);
  return <div style={{ textAlign: 'center' }}><p>שם המשתמש: <b dir="ltr">{email}</b></p>
    <div dir="ltr" style={{ fontSize: 34, fontWeight: 800, letterSpacing: 2, padding: '14px 10px', border: '2px dashed var(--line)', borderRadius: 12, margin: '8px 0 12px', userSelect: 'all', fontFamily: 'Manrope, monospace' }}>{password}</div>
    <button className="btn pri" onClick={() => { navigator.clipboard?.writeText(password).then(() => setCopied(true)); }}>{copied ? 'הועתק ✓' : 'העתקת הסיסמה'}</button>
    <p className="note">הסיסמה מוצגת עכשיו בלבד. העבר/י אותה לעובד/ת.</p></div>;
}

function CreateUser({ v: v0, onClose }: { v: any; onClose: () => void }) {
  const [v, setV] = useState(v0); const [own, setOwn] = useState(false); const [pw, setPw] = useState(''); const [done, setDone] = useState<any>(null);
  const save = useAction(() => api('/admin/users', { method: 'POST', body: { employeeId: v.employeeId, email: v.email, systemRole: v.systemRole, ...(own ? { password: pw } : {}) } }));
  if (done) return <Modal title={`נוצר משתמש · ${v.name}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>סגירה</button>}>
    {done.login.password ? <Reveal email={done.login.email} password={done.login.password} /> : <p>להתחברות <b dir="ltr">{done.login.email}</b> כבר יש סיסמה, והיא נשארת כמו שהיא. אפשר לקבוע חדשה בכפתור "סיסמה חדשה".</p>}</Modal>;
  return <Modal title={`משתמש חדש · ${v.name}`} onClose={onClose} footer={<button className="btn pri" disabled={!v.email.includes('@') || (own && pw.length < 8) || save.isPending} onClick={() => save.mutate(undefined, { onSuccess: r => setDone(r) })}>יצירה</button>}>
    <div className="fx"><Field label="אימייל (משמש גם כשם המשתמש להתחברות)"><input value={v.email} onChange={e => setV({ ...v, email: e.target.value })} dir="ltr" /></Field>
      <Field label="תפקיד"><select value={v.systemRole} onChange={e => setV({ ...v, systemRole: e.target.value })}>{Object.entries(ROLE_HE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <PasswordChoice own={own} setOwn={setOwn} value={pw} setValue={setPw} /></div></Modal>;
}

/* Add / edit an employee (Itzik 22.12: the full card — department, manager, hours, skills, cost).
   Aspect: a new employee also gets their user and a simple login in the same step (POST /admin/people),
   and the password is shown once. On edit the email stays — it is the person's sign-in. */
export function EmployeeModal({ row, all, onClose }: { row: any; all: any[]; onClose: () => void }) {
  const { can } = useAuth(); const fin = can('finance.read'); const isNew = !row.employeeId;
  const [v, setV] = useState<any>(isNew ? { name: row.name ?? '', email: row.email ?? '', startDate: '', title: '', department: '', managerId: '', hoursPerWeek: 43, fte: 100, systemRole: 'emp', skills: '' }
    : { name: row.name, email: row.user?.email ?? row.employee?.email ?? '', startDate: row.employee?.startDate ?? '', title: row.title ?? '', department: row.employee?.department ?? '', managerId: row.employee?.managerId ?? '', hoursPerWeek: row.employee?.hoursPerWeek ?? 43, fte: row.employee?.fte ?? 100, systemRole: row.user?.systemRole ?? 'emp', skills: (row.employee?.skills ?? []).join(', ') });
  const [own, setOwn] = useState(false); const [pw, setPw] = useState(''); const [done, setDone] = useState<any>(null);
  const card = () => ({ name: v.name.trim(), title: v.title || null, startDate: v.startDate || null, department: v.department || null, managerId: v.managerId || null, hoursPerWeek: Number(v.hoursPerWeek), fte: Number(v.fte), skills: String(v.skills).split(',').map((x: string) => x.trim()).filter(Boolean),
    ...(fin && v.costPerHour !== undefined && v.costPerHour !== '' ? { costPerHour: Number(v.costPerHour), billRate: v.billRate ? Number(v.billRate) : null } : {}) });
  const oldEmail = row.user?.email ?? row.employee?.email ?? ''; const emailChanged = !isNew && v.email.trim().toLowerCase() !== oldEmail;
  const save = useAction(async () => {
    if (isNew) return api('/admin/people', { method: 'POST', body: { ...card(), email: v.email.trim(), systemRole: v.systemRole, ...(own ? { password: pw } : {}) } });
    await api(`/admin/employees/${row.employeeId}`, { method: 'PATCH', body: { ...card(), ...(row.user ? { systemRole: v.systemRole } : {}) } });
    // a new email is a new sign-in: card + user change, the new email gets a login (password shown once), the old one closes
    return emailChanged ? api(`/admin/employees/${row.employeeId}/email`, { method: 'PUT', body: { email: v.email.trim() } }) : null;
  });
  const inp = (k: string, type = 'text', ltr = false) => <input type={type} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} dir={ltr ? 'ltr' : undefined} />;
  if (done) return <Modal title={isNew ? `נוסף/ה · ${v.name}` : `מייל חדש · ${v.name}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>סגירה</button>}>
    {done.login.password ? <Reveal email={done.login.email} password={done.login.password} /> : <p>להתחברות <b dir="ltr">{done.login.email}</b> כבר יש סיסמה, והיא נשארת כמו שהיא. אפשר לקבוע חדשה בכפתור "סיסמה חדשה".</p>}</Modal>;
  const ok = v.name.trim().length >= 2 && v.email.includes('@') && !(isNew && own && pw.length < 8) && !save.isPending;
  return <Modal title={isNew ? 'עובד חדש' : `עריכה · ${row.name}`} onClose={onClose} footer={<button className="btn pri" disabled={!ok} onClick={() => save.mutate(undefined, { onSuccess: (r: any) => (isNew || r?.login ? setDone(r) : onClose()) })}>{isNew ? 'הוספה' : 'שמירה'}</button>}>
    <div className="fx">
      <Field label="שם מלא *">{inp('name')}</Field>
      <Field label="אימייל * (משמש גם כשם המשתמש להתחברות)">{inp('email', 'email', true)}{emailChanged && row.user && <div className="note">שמירה תיצור התחברות למייל החדש ותסגור את הישן.</div>}</Field>
      <Field label="תפקיד בחברה">{inp('title')}</Field><Field label="מחלקה">{inp('department')}</Field><Field label="תחילת עבודה">{inp('startDate', 'date')}</Field>
      <Field label="מנהל ישיר"><select value={v.managerId} onChange={e => setV({ ...v, managerId: e.target.value })}><option value="">—</option>{all.filter(x => x.employeeId !== row.employeeId).map(x => <option key={x.employeeId} value={x.employeeId}>{x.name}</option>)}</select></Field>
      {(isNew || row.user) && <Field label="הרשאות"><select value={v.systemRole} onChange={e => setV({ ...v, systemRole: e.target.value })}>{Object.entries(ROLE_HE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
      <Field label="שעות עבודה בשבוע">{inp('hoursPerWeek', 'number')}</Field><Field label="היקף משרה %">{inp('fte', 'number')}</Field>
      {fin && <><Field label="עלות שעה פנימית (₪)">{inp('costPerHour', 'number')}</Field><Field label="תעריף חיוב (₪)">{inp('billRate', 'number')}</Field></>}
      <Field label="מיומנויות (מופרד בפסיק)" wide>{inp('skills')}</Field>
      {isNew && <PasswordChoice own={own} setOwn={setOwn} value={pw} setValue={setPw} />}
    </div>
    {fin && !isNew && <p className="note">עדכון עלות שעה נשמר מהיום והלאה. ההיסטוריה נשמרת לחישובי רווחיות קודמים.</p>}</Modal>;
}

function ResetPassword({ row, onClose }: { row: any; onClose: () => void }) {
  const [own, setOwn] = useState(false); const [pw, setPw] = useState(''); const [done, setDone] = useState<any>(null);
  const save = useAction(() => api(`/admin/users/${row.user.id}/password`, { method: 'POST', body: own ? { password: pw } : {} }));
  if (done) return <Modal title={`סיסמה חדשה · ${row.name}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>סגירה</button>}><Reveal email={done.email} password={done.password} /></Modal>;
  return <Modal title={`סיסמה חדשה · ${row.name}`} onClose={onClose} footer={<button className="btn pri" disabled={(own && pw.length < 8) || save.isPending} onClick={() => save.mutate(undefined, { onSuccess: r => setDone(r) })}>קביעת סיסמה</button>}>
    <p className="note">הסיסמה הקודמת של <b dir="ltr">{row.user.email}</b> תפסיק לעבוד.</p>
    <div className="fx"><PasswordChoice own={own} setOwn={setOwn} value={pw} setValue={setPw} /></div></Modal>;
}

function Roles({ data }: { data: any }) {
  const put = useAction(({ role, permissions }: { role: string; permissions: string[] }) => api(`/admin/roles/${role}`, { method: 'PUT', body: { permissions } }));
  const reset = useAction(() => api('/admin/roles/reset', { method: 'POST' }));
  const roles = Object.keys(ROLE_HE);
  return <><div className="card scroll"><table><thead><tr><th>הרשאה</th>{roles.map(r => <th key={r} style={{ textAlign: 'center' }}>{ROLE_HE[r]}</th>)}</tr></thead><tbody>
    {data.catalogue.map((c: any) => <tr key={c.key}><td>{c.label}</td>{roles.map(r => { const on = data.roles[r].includes(c.key); return <td key={r} style={{ textAlign: 'center' }}><input type="checkbox" checked={on} style={{ width: 22, height: 22 }} onChange={() => put.mutate({ role: r, permissions: on ? data.roles[r].filter((x: string) => x !== c.key) : [...data.roles[r], c.key] })} /></td>; })}</tr>)}
  </tbody></table></div><div className="row" style={{ marginTop: 10 }}><button className="btn" onClick={() => reset.mutate(undefined)}>שחזור ברירת מחדל</button><span className="note">אי אפשר להסיר ניהול מערכת מהתפקיד שלך, כדי שלא תינעל בחוץ.</span></div>
    <div className="card" style={{ marginTop: 14 }}><h3>מה כל תפקיד רואה, בקצרה</h3><p className="note">עובד: רק המשימות והפרויקטים שלו ודיווח השעות שלו. מנהל פרויקט: גם כל מה שבפרויקטים שהוא מנהל, ואישור שעות של הצוות. מנהל מחלקה: כל הפרויקטים והמשימות, ואישור שעות. כספים: כל הנתונים הכספיים. מכירות: לידים, הזדמנויות והצעות מחיר. מנהל מערכת: משתמשים והרשאות. מנכ״ל: הכל.</p></div></>;
}

/** A person's sign-in: a new email (the new one gets a login, password shown once; the old one closes), or remove the login and keep the employee. */
function LoginModal({ row, onClose }: { row: any; onClose: () => void }) {
  const [email, setEmail] = useState(row.user.email); const [done, setDone] = useState<any>(null); const [sure, setSure] = useState(false);
  const change = useAction(() => api(`/admin/users/${row.user.id}`, { method: 'PATCH', body: { email: email.trim() } }));
  const remove = useAction(() => api(`/admin/users/${row.user.id}`, { method: 'DELETE' }), onClose);
  if (done) return <Modal title={`מייל חדש · ${row.name}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>סגירה</button>}>
    {done.login?.password ? <Reveal email={done.login.email} password={done.login.password} /> : <p>ההתחברות עכשיו עם <b dir="ltr">{email.trim().toLowerCase()}</b>.{done.login ? ' לחשבון הזה כבר יש סיסמה, והיא נשארת.' : ''}</p>}</Modal>;
  if (sure) return <Modal title={`ניתוק התחברות · ${row.name}`} onClose={onClose} footer={<><button className="btn danger" disabled={remove.isPending} onClick={() => remove.mutate(undefined)}>ניתוק</button><button className="btn" onClick={() => setSure(false)}>חזרה</button></>}>
    <p>{row.name} לא יוכל/תוכל להתחבר. כרטיס העובד, השעות והמשימות נשמרים, ואפשר ליצור משתמש מחדש בכל עת.</p></Modal>;
  const changed = email.trim().toLowerCase() !== row.user.email;
  return <Modal title={`התחברות · ${row.name}`} onClose={onClose} footer={<><button className="btn pri" disabled={!changed || !email.includes('@') || change.isPending} onClick={() => change.mutate(undefined, { onSuccess: (r: any) => setDone(r) })}>החלפת מייל</button><span className="sp" /><button className="btn danger" onClick={() => setSure(true)}>ניתוק ההתחברות</button></>}>
    <div className="fx"><Field label="מייל ההתחברות" wide><input value={email} onChange={e => setEmail(e.target.value)} dir="ltr" /></Field></div>
    <p className="note">למייל החדש תיווצר התחברות עם סיסמה חדשה, וההתחברות הישנה תיסגר.</p></Modal>;
}

/** People who signed in on Aspect but have no user here: link them to an employee, add them as a new one, or dismiss. */
function Requests({ list, rows }: { list: any[]; rows: any[] }) {
  const [pick, setPick] = useState<Record<string, string>>({}); const [link, setLink] = useState<any>(null); const [add, setAdd] = useState<any>(null);
  const dismiss = useAction((id: string) => api(`/admin/access-requests/${id}`, { method: 'DELETE' }));
  const free = rows.filter(r => !r.user);
  if (!list.length) return <p className="empty">אין בקשות גישה ממתינות. מי שמתחבר בפעם הראשונה בלי משתמש במערכת מופיע כאן.</p>;
  return <><div className="card"><ul className="list">{list.map(r => <li key={r.id}><span><b dir="ltr">{r.email}</b>{r.name && <> · {r.name}</>}<div className="note">ניסה להתחבר ב-{date(r.lastAt)}{r.attempts > 1 ? ` · ${r.attempts} פעמים` : ''}</div></span>
    <span className="row" style={{ flexWrap: 'nowrap' }}><select value={pick[r.id] ?? ''} onChange={e => setPick({ ...pick, [r.id]: e.target.value })}><option value="">בחירת עובד לקישור…</option>{free.map(e => <option key={e.employeeId} value={e.employeeId}>{e.name}</option>)}</select>
      <button className="btn sm pri" disabled={!pick[r.id]} onClick={() => setLink({ employeeId: pick[r.id], name: free.find(e => e.employeeId === pick[r.id])?.name, email: r.email, systemRole: 'emp' })}>קישור</button>
      <button className="btn sm" onClick={() => setAdd({ email: r.email, name: r.name ?? '' })}>עובד חדש</button>
      <button className="btn sm danger" disabled={dismiss.isPending} onClick={() => dismiss.mutate(r.id)}>דחייה</button></span></li>)}</ul></div>
    <p className="note">קישור יוצר לעובד משתמש עם המייל הזה. בכניסה הבאה הוא נכנס בהרשאות שלו.</p>
    {link && <CreateUser v={link} onClose={() => setLink(null)} />}
    {add && <EmployeeModal row={add} all={rows} onClose={() => setAdd(null)} />}</>;
}

/** The quick hour-report link, to send to the team. */
function Share() {
  const link = `${location.origin}${BASE}/report`; const [copied, setCopied] = useState(false);
  return <div className="card" style={{ maxWidth: 640 }}><h2>קישור הדיווח לעובדים</h2><p>מסך פשוט לנייד ולמחשב: משעה עד שעה, לקוח, פרויקט ומשימה. כל דיווח נכנס מיד למערכת.</p>
    <div className="row"><code dir="ltr" style={{ padding: 8, background: 'var(--bg2)', borderRadius: 8, flex: 1, overflowWrap: 'anywhere' }}>{link}</code><button className="btn pri" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true))}>{copied ? 'הועתק ✓' : 'העתקה'}</button></div>
    <p className="note">כל עובד נכנס עם המייל והסיסמה שלו ורואה רק את מה שהתפקיד שלו מתיר.</p></div>;
}
