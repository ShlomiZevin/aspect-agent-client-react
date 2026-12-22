/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useApi } from '../hooks';
import { useAuth } from '../auth';
import { Loading, ErrorBox, Tag } from '../components/ui';

/* The server writes short English codes; the screen shows Hebrew. Unknown codes are shown as they are. */
const ACTION: Record<string, string> = { create: 'יצירה', update: 'עדכון', delete: 'מחיקה', cancel: 'ביטול', status: 'שינוי סטטוס', transfer: 'העברת אחריות', activity: 'רישום פעילות', approve: 'אישור', reject: 'דחייה', version: 'גרסה חדשה', convert: 'המרה ללקוח ופרויקט', won: 'זכייה', lost: 'הפסד', lock: 'נעילת תקופה', unlock: 'פתיחת תקופה', remind: 'תזכורת', login: 'כניסה למערכת', password: 'סיסמה חדשה', permissions: 'שינוי הרשאות', permissions_reset: 'איפוס הרשאות', deactivate: 'השבתה', activate: 'הפעלה', ai_query: 'שאלה לעוזר AI', ai_tool: 'שאילתת AI', ai_action_cancelled: 'פעולת AI בוטלה' };
const ENTITY: Record<string, string> = { lead: 'ליד', opportunity: 'הזדמנות', quotation: 'הצעת מחיר', customer: 'לקוח', contact: 'איש קשר', project: 'פרויקט', milestone: 'אבן דרך', task: 'משימה', time_entry: 'דיווח שעות', time: 'דיווח שעות', period: 'תקופת דיווח', employee: 'עובד', user: 'משתמש', role: 'תפקיד', partner: 'ערוץ מכירה', department: 'מחלקה', absence: 'היעדרות', revenue: 'הכנסה', ai: 'עוזר AI' };
const FIELD: Record<string, string> = { company: 'חברה', industry: 'תחום', contact: 'איש קשר', source: 'מקור', ownerId: 'אחראי', products: 'מוצרים', need: 'צורך', potential: 'פוטנציאל', interest: 'רמת עניין', status: 'סטטוס', nextActionType: 'סוג הפעולה הבאה', nextAction: 'הפעולה הבאה', nextActionDue: 'מועד הפעולה הבאה', nextActionTime: 'שעת הפעולה הבאה', nextStage: 'השלב הבא', notes: 'הערות', lastActivityAt: 'פעילות אחרונה',
  leadId: 'ליד', customerId: 'לקוח', name: 'שם', product: 'מוצר', setupAmount: 'סכום הקמה', mrr: 'הכנסה חודשית', probability: 'הסתברות', expectedClose: 'מועד סגירה', stage: 'שלב', competitors: 'מתחרים', blockers: 'חסמים', lostReason: 'סיבת הפסד', items: 'פריטים', opportunityId: 'הזדמנות',
  title: 'כותרת', description: 'תיאור', projectId: 'פרויקט', parentId: 'משימת אב', category: 'קטגוריה', priority: 'עדיפות', startDate: 'תאריך התחלה', dueDate: 'תאריך יעד', estimateHours: 'הערכת שעות', percent: 'אחוז ביצוע', billable: 'לחיוב', deliverable: 'תוצר', recurrence: 'חזרתיות', requiresApproval: 'דורש אישור', participants: 'משתתפים', dependsOn: 'תלויות', comment: 'תגובה',
  employeeId: 'עובד', date: 'תאריך', hours: 'שעות', startTime: 'משעה', endTime: 'עד שעה', taskId: 'משימה', activityType: 'סוג פעילות', partnerId: 'ערוץ מכירה', accountManagerId: 'מנהל לקוח', engagementModel: 'מודל התקשרות', sla: 'SLA', type: 'סוג', pmId: 'מנהל פרויקט', endDate: 'תאריך סיום', progress: 'התקדמות', risks: 'סיכונים', team: 'צוות',
  price: 'מחיר', costBudget: 'תקציב עלות', hoursBudget: 'תקציב שעות', directCosts: 'עלויות ישירות', email: 'אימייל', managerId: 'מנהל ישיר', departmentId: 'מחלקה', department: 'מחלקה', hoursPerWeek: 'שעות שבועיות', fte: 'אחוז משרה', skills: 'מיומנויות', costPerHour: 'עלות שעה', billRate: 'תעריף', systemRole: 'הרשאה', active: 'פעיל', permissions: 'הרשאות', isDirect: 'ישיר', monthlyFee: 'דמי מנוי', rate: 'תעריף', hourlyRate: 'תעריף' };
const MONEY = new Set(['price', 'costBudget', 'directCosts', 'costPerHour', 'billRate', 'monthlyFee', 'rate', 'hourlyRate']);
const TOOL: Record<string, string> = { company_overview: 'תמונת מצב', find_tasks: 'חיפוש משימות', list_projects: 'פרויקטים', customer_360: 'תמונת לקוח', hours_report: 'דוח שעות', profitability: 'רווחיות', employee_load: 'עומסי עובדים', timesheet_compliance: 'השלמת דיווחי שעות', sales_pipeline: 'צבר מכירות', create_task: 'יצירת משימה', update_task: 'עדכון משימה', log_time: 'דיווח שעות', create_lead: 'יצירת ליד' };

export function Audit() {
  const { data, isLoading, error } = useApi<any[]>('/audit'); const emps = useApi<any[]>('/employees/names'); const { can } = useAuth(); const fin = can('finance.read');
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const name = (id: string) => emps.data?.find(e => e.id === id)?.name ?? id;
  const val = (k: string, v: any): string => v == null || v === '' ? '—' : MONEY.has(k) && !fin ? '•••' : typeof v === 'boolean' ? (v ? 'כן' : 'לא') : Array.isArray(v) ? v.map(x => typeof x === 'object' ? '…' : k === 'participants' || k === 'team' ? name(String(x)) : String(x)).join(', ') : typeof v === 'object' ? '…' : /Id$/.test(k) && emps.data?.some(e => e.id === v) ? name(v) : String(v).slice(0, 60);
  /** English field names in a summary ("#1023 status, ownerId") → Hebrew; an update's new values under it. */
  const details = (a: any) => {
    if (a.action === 'ai_tool' && a.after?.tool) { const inp = Object.entries(a.after.input ?? {}).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · '); return <><b>{TOOL[a.after.tool] ?? a.after.tool}</b> <span className="note">{a.after.tool}</span>{inp && <div className="note">{inp}</div>}</>; }
    const text = String(a.summary ?? '').replace(/\b[a-z][A-Za-z]+\b/g, w => FIELD[w] ?? w);
    const vals = ['update', 'status', 'transfer'].includes(a.action) && a.after && typeof a.after === 'object' && !Array.isArray(a.after) ? Object.entries(a.after).filter(([k]) => FIELD[k]).slice(0, 8) : [];
    return <>{text}{vals.length > 0 && <div className="note">{vals.map(([k, v]) => `${FIELD[k] ?? k}: ${val(k, v)}`).join(' · ')}</div>}</>;
  };
  return <><h1>יומן פעולות</h1><p className="sub">תיעוד פעולות משתמשים ופעולות AI · {data!.length} רשומות אחרונות</p><div className="card scroll"><table className="stack"><thead><tr><th>מועד</th><th>משתמש</th><th>פעולה</th><th>ישות</th><th>פרטים</th><th>מקור</th></tr></thead><tbody>
    {data!.map(a => <tr key={a.id}><td style={{ whiteSpace: 'nowrap' }}>{new Date(a.at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</td><td>{a.actorId ? name(a.actorId) : '—'}</td><td>{ACTION[a.action] ?? a.action}</td><td>{ENTITY[a.entityType] ?? a.entityType}</td><td>{details(a)}</td><td>{a.viaAi ? <Tag s="AI" cls="b" /> : 'משתמש'}</td></tr>)}
    {!data!.length && <tr><td colSpan={6} className="empty">אין פעולות עדיין. כל יצירה, עדכון, אישור ופעולת AI יתועדו כאן.</td></tr>}</tbody></table></div></>;
}
