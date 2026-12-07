/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useApi } from '../hooks';
import { Loading, ErrorBox, Tag } from '../components/ui';

export function Audit() {
  const { data, isLoading, error } = useApi<any[]>('/audit'); const emps = useApi<any[]>('/employees');
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const name = (id: string) => emps.data?.find(e => e.id === id)?.name ?? id;
  return <><h1>יומן פעולות</h1><p className="sub">כל פעולות המשתמשים והעוזר AI</p><div className="card scroll"><table className="stack"><thead><tr><th>מועד</th><th>משתמש</th><th>פעולה</th><th>ישות</th><th>פרטים</th><th>מקור</th></tr></thead><tbody>
    {data!.map(a => <tr key={a.id}><td style={{ whiteSpace: 'nowrap' }}>{new Date(a.at).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</td><td>{name(a.actorId)}</td><td>{a.action}</td><td>{a.entityType}</td><td>{a.summary}</td><td>{a.viaAi ? <Tag s="AI" cls="b" /> : 'משתמש'}</td></tr>)}</tbody></table></div></>;
}
