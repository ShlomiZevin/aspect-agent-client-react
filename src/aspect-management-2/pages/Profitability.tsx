/* eslint-disable @typescript-eslint/no-explicit-any -- ported as-is from the original (Itzik's code) */
import { useNavigate } from '../router';
import { useApi, useAi } from '../hooks';
import { Kpi, Loading, ErrorBox } from '../components/ui';
import { money, kMoney, hrs, pct } from '../format';

export function Profitability() {
  const { data: d, isLoading, error } = useApi<any>('/finance/profitability'); const nav = useNavigate(); const { openAi } = useAi();
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const t = d.totals; const byMargin = (a: any, b: any) => (a.margin ?? 9) - (b.margin ?? 9);
  return <><div className="row"><div><h1>רווחיות גולמית {pct(t.margin)} על הכנסות של {kMoney(t.revenue)}</h1><p className="sub">{d.method}</p></div><span className="sp" /><button className="btn ai" onClick={() => openAi('נתח את רווחיות הלקוחות והפרויקטים והמלץ על שיפורים.')}>✦ הזדמנויות לשיפור</button></div>
    <div className="kpis"><Kpi hero label="רווח גולמי" value={kMoney(t.grossProfit)} /><Kpi label="MRR / ARR" value={kMoney(t.mrr)} note={`ARR ${kMoney(t.arr)}`} /><Kpi label="הכנסה לשעה לחיוב" value={money(t.avgRevenuePerBillableHour)} /><Kpi label="שעות לקוח שלא חויבו" value={hrs(t.unbilledCustomerHours)} /></div>
    <div className="card scroll"><h2>לפי פרויקט</h2><table className="stack"><thead><tr><th>פרויקט</th><th>לקוח</th><th className="n">הכנסות</th><th className="n">שעות</th><th className="n">עלות</th><th className="n">רווח</th><th className="n">שיעור</th></tr></thead><tbody>
      {[...d.projects].sort(byMargin).map((p: any) => <tr key={p.id} className="click" onClick={() => nav(`/projects/${p.id}`)}><td><b>{p.name}</b></td><td>{p.customer}</td><td className="n">{money(p.revenue)}</td><td className="n">{hrs(p.hours)}</td><td className="n">{money(p.cost)}</td><td className={`n ${p.grossProfit < 0 ? 'bad' : ''}`}>{money(p.grossProfit)}</td><td className={`n ${p.margin != null && p.margin < 0.25 ? 'bad' : 'good'}`}>{pct(p.margin)}</td></tr>)}</tbody></table></div>
    <div className="card scroll" style={{ marginTop: 14 }}><h2>לפי שותף</h2><table className="stack"><thead><tr><th>שותף</th><th className="n">לקוחות</th><th className="n">הכנסות</th><th className="n">שעות</th><th className="n">רווח גולמי</th><th className="n">שיעור</th></tr></thead><tbody>{d.byPartner.map((p: any) => <tr key={p.name}><td><b>{p.name}</b></td><td className="n">{p.customers}</td><td className="n">{money(p.revenue)}</td><td className="n">{hrs(p.hours)}</td><td className="n">{money(p.grossProfit)}</td><td className="n">{pct(p.margin)}</td></tr>)}</tbody></table></div>
    <div className="card scroll" style={{ marginTop: 14 }}><h2>לפי לקוח</h2><table className="stack"><tbody>{d.customers.map((c: any) => <tr key={c.id} className="click" onClick={() => nav(`/customers/${c.id}`)}><td><b>{c.name}</b></td><td>{c.partner}</td><td>{c.model}</td><td className="n">{money(c.revenue)}</td><td className="n">{money(c.grossProfit)}</td><td className="n">{pct(c.margin)}</td></tr>)}</tbody></table></div></>;
}
