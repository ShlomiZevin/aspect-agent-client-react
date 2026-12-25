/**
 * "חיוב בפועל" (#1068 / #964) — what OpenAI and Anthropic really charged
 * Lybi, next to our own estimate. Every-agent grant only (pages.ts allOnly):
 * it is the organization's bill, not one agent's.
 *
 * Design: lybi-website/art-source/ui/model-spend-manage/c-where-money-goes
 * (one real number, then split by provider / day / API key / model, our
 * estimate always beside it).
 *
 *   tiles     actual · our estimate · the gap
 *   provider  actual, estimate, gap, and whether the provider is connected
 *             (no Admin key / refused — the env variable in the tooltip)
 *   by day    actual vs estimate, chart or table
 *   by key    each API key's tokens at the provider (and its cost — OpenAI
 *             only); this environment's key also shows our tokens + estimate
 *   by model  actual vs estimate per model, both providers
 *
 * The period: this month by default, or the center's today / week / range
 * (in the address; `range=today` is written out so it isn't read as the
 * month). UTC days, as the providers bill. Data: GET /api/manage/billing
 * (server builder/services/modelSpend.js + providerSpend.js).
 */

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ManageBillingResponse, ProblemPeriod, SpendProvider } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import { IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { agoText, dateLine } from '../../when';
import { israelToday, periodKey } from '../../period';
import { PeriodPicker } from '../../components/PeriodPicker/PeriodPicker';
import { compact, money, signedMoney, signedPct } from '../ModelUsagePage/usageFormat';
import { B } from './billingCopy';
import { DailyChart, type DayPoint } from './DailyChart';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../ModelUsagePage/ModelUsagePage.module.css';
import s from './BillingPage.module.css';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** This month so far (Israel days). */
function thisMonth(now = new Date()): ProblemPeriod {
  const today = israelToday(now);
  return { range: 'custom', from: `${today.slice(0, 8)}01`, to: today };
}

function billingPeriodFrom(sp: URLSearchParams): ProblemPeriod {
  const from = sp.get('from') || '';
  const to = sp.get('to') || '';
  if (DAY_RE.test(from) && DAY_RE.test(to)) return { range: 'custom', from, to };
  const r = sp.get('range');
  if (r === 'week' || r === 'today') return { range: r };
  return thisMonth();
}

function billingParams(x: ProblemPeriod, base: URLSearchParams): URLSearchParams {
  const sp = new URLSearchParams(base);
  sp.delete('range'); sp.delete('from'); sp.delete('to');
  if (x.range === 'custom') { sp.set('from', x.from); sp.set('to', x.to); } else sp.set('range', x.range);
  return sp;
}

const STATUS: Record<SpendProvider['status'], { text: string; cls: string }> = {
  ok: { text: B.statusOk, cls: p.statusOk },
  not_configured: { text: B.statusNotConfigured, cls: s.statusMuted },
  refused: { text: B.statusRefused, cls: p.statusAct },
  error: { text: B.statusError, cls: p.statusAct },
};

function Gap({ gap, pct }: { gap: number | null; pct: number | null }) {
  if (gap == null) return <span className={s.faint}>—</span>;
  return (
    <span className={u.ltr}>
      {signedMoney(gap)}
      {pct != null && <span className={s.pct}> {signedPct(pct)}</span>}
    </span>
  );
}

function sumDays(providers: SpendProvider[]): DayPoint[] {
  const out = new Map<string, DayPoint>();
  for (const pr of providers) {
    for (const d of pr.byDay) {
      const row = out.get(d.day) || { day: d.day, actual: null, estimate: 0 };
      row.estimate += d.estimate;
      if (d.actual != null) row.actual = (row.actual || 0) + d.actual;
      out.set(d.day, row);
    }
  }
  return [...out.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export function BillingPage(_props: ManagePageProps) {
  const [params, setParams] = useSearchParams();
  const period = billingPeriodFrom(params);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [loaded, setLoaded] = useState<{ key: string; data?: ManageBillingResponse; error?: unknown } | null>(null);
  const [asTable, setAsTable] = useState(false);
  const key = `${periodKey(period)}|${tick}`;

  useEffect(() => {
    let alive = true;
    manageService.getBilling(period)
      .then(data => { if (alive) { setLoaded({ key, data }); setNow(new Date()); } })
      .catch(error => { if (alive) setLoaded({ key, error }); });
    return () => { alive = false; };
    // `key` carries every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = loaded && loaded.key === key ? loaded : null;
  const data = current?.data || loaded?.data;
  const loading = !current;
  const setPeriod = (x: ProblemPeriod) => setParams(billingParams(x, params), { replace: true });

  const t = data?.totals;
  const providers = data?.providers || [];
  const days = sumDays(providers);
  const showActual = !!t && t.providersWithActual > 0;
  const models = providers.flatMap(pr => pr.byModel.map(m => ({ ...m, provider: pr.name, ok: pr.status === 'ok' })))
    .sort((a, b) => Math.max(b.actual || 0, b.estimate) - Math.max(a.actual || 0, a.estimate));
  const keys = providers.flatMap(pr => pr.byKey.map(k => ({ ...k, provider: pr.name, keyCostKnown: pr.keyCostKnown })));

  return (
    <div className={`${p.page} ${s.page}`}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{B.title}</h1>
          <span className={p.scopeName}>{B.scope}</span>
        </div>
        <div className={p.controls}>
          <span title={B.utcTip}><PeriodPicker period={period} onChange={setPeriod} now={now} /></span>
          <span className={p.date}>{dateLine(now)}</span>
          <button type="button" className={p.refresh} onClick={() => setTick(n => n + 1)} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.updated} {data ? agoText(data.checkedAt, now) : '…'}</span>
          </button>
        </div>
      </header>

      {current?.error && !data ? (
        <div className={p.message}>{B.failed}</div>
      ) : !data || !t ? (
        <div className={p.message}>{B.loading}</div>
      ) : (
        <div className={`${s.body} ${loading ? p.stale : ''}`}>
          <section className={`${p.tiles} ${s.tiles}`}>
            <div className={`${p.tile} ${s.tileHero}`} title={B.actualTip}>
              <span className={p.tileLabel}>{B.actual}</span>
              <span className={`${p.tileValue} ${s.heroValue} ${u.ltr}`}>{money(t.actual)}</span>
              <span className={p.tileUnit}>{B.actualNote(t.providersWithActual)}</span>
            </div>
            <div className={p.tile} title={B.estimateTip}>
              <span className={p.tileLabel}>{B.estimate}</span>
              <span className={`${p.tileValue} ${u.ltr}`}>{money(t.estimate)}</span>
              <span className={p.tileUnit}>{B.estimateNote}</span>
            </div>
            <div className={p.tile} title={B.gapTip}>
              <span className={p.tileLabel}>{B.gap}</span>
              <span className={`${p.tileValue} ${u.ltr}`}>{t.gap == null ? '—' : signedMoney(t.gap)}</span>
              <span className={p.tileUnit}><span className={u.ltr}>{signedPct(t.gapPct) || ' '}</span></span>
            </div>
          </section>

          <section className={p.card}>
            <header className={p.cardHead}><h2 className={p.cardTitle}>{B.byProvider}</h2></header>
            <table className={`${p.table} ${s.table}`}>
              <thead>
                <tr>
                  <th>{B.colProvider}</th>
                  <th className={s.cMoney}>{B.colActual}</th>
                  <th className={s.cMoney}>{B.colEstimate}</th>
                  <th className={s.cGap}>{B.colGap}</th>
                  <th className={s.cStatus}>{B.colStatus}</th>
                </tr>
              </thead>
              <tbody>
                {providers.map(pr => {
                  const st = STATUS[pr.status];
                  const tip = pr.status === 'not_configured' ? B.notConfiguredTip(pr.envName) : pr.error;
                  const estTip = [pr.vertexCalls ? B.vertexTip(money(pr.vertexEstimate), pr.vertexCalls) : '', pr.unpriced ? B.unpricedTip(pr.unpriced) : '']
                    .filter(Boolean).join(' · ') || undefined;
                  return (
                    <tr key={pr.provider}>
                      <td className={s.strong}>{pr.name}</td>
                      <td className={s.cMoney}><span className={u.ltr}>{money(pr.actual)}</span></td>
                      <td className={s.cMoney} title={estTip}><span className={u.ltr}>{money(pr.estimate)}</span>{estTip && <span className={u.mark}>*</span>}</td>
                      <td className={s.cGap}><Gap gap={pr.gap} pct={pr.gapPct} /></td>
                      <td className={s.cStatus}><span className={`${p.status} ${st.cls}`} title={tip}>{st.text}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <div className={s.pair}>
            <section className={p.card}>
              <header className={p.cardHead}>
                <h2 className={p.cardTitle}>{B.byDay}</h2>
                <div className={u.switch} role="group">
                  {[false, true].map(v => (
                    <button key={String(v)} type="button" aria-pressed={asTable === v} className={`${u.switchBtn} ${asTable === v ? u.switchOn : ''}`}
                      onClick={() => setAsTable(v)}>
                      {v ? B.showTable : B.showChart}
                    </button>
                  ))}
                </div>
              </header>
              {asTable ? (
                <div className={`${p.tableWrap} ${s.dayTable}`}>
                  <table className={`${p.table} ${s.table}`}>
                    <thead><tr><th>{B.colDay}</th>{showActual && <th className={s.cMoney}>{B.colActual}</th>}<th className={s.cMoney}>{B.colEstimate}</th></tr></thead>
                    <tbody>
                      {[...days].reverse().map(d => (
                        <tr key={d.day}>
                          <td className={u.ltr}>{d.day.slice(8, 10)}.{d.day.slice(5, 7)}</td>
                          {showActual && <td className={s.cMoney}><span className={u.ltr}>{money(d.actual)}</span></td>}
                          <td className={s.cMoney}><span className={u.ltr}>{money(d.estimate)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <DailyChart days={days} showActual={showActual} />
              )}
            </section>

            <section className={p.card}>
              <header className={p.cardHead}><h2 className={p.cardTitle}>{B.byKey}</h2></header>
              <div className={p.tableWrap}>
                {keys.length === 0 ? <div className={u.empty}>{B.emptyKeys}</div> : (
                  <table className={`${p.table} ${s.table}`}>
                    <thead>
                      <tr>
                        <th>{B.colKey}</th>
                        <th className={s.cMoney}>{B.colActual}</th>
                        <th className={s.cTokens}>{B.colProviderTokens}</th>
                        <th className={s.cTokens}>{B.colOurTokens}</th>
                        <th className={s.cMoney}>{B.colEstimate}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {keys.map(k => (
                        <tr key={`${k.provider}|${k.id}`}>
                          <td>
                            <span className={u.main} dir="auto">{k.name || B.unnamedKey}</span>
                            <span className={s.keySub}>
                              {k.provider}
                              {k.thisEnvironment && <span className={s.envTag} title={B.thisEnvironmentTip}>{B.thisEnvironment}</span>}
                            </span>
                          </td>
                          <td className={s.cMoney} title={k.keyCostKnown ? undefined : B.noKeyCost}><span className={u.ltr}>{k.keyCostKnown ? money(k.usd) : '—'}</span></td>
                          <td className={s.cTokens} title={B.tokensTip(k.input, k.output, k.cachedInput)}><span className={u.ltr}>{compact(k.input)} / {compact(k.output)}</span></td>
                          <td className={s.cTokens} title={k.ourInput != null ? B.ourTokensTip(k.ourInput, k.ourOutput || 0) : undefined}>
                            <span className={u.ltr}>{k.ourInput != null ? `${compact(k.ourInput)} / ${compact(k.ourOutput || 0)}` : '—'}</span>
                          </td>
                          <td className={s.cMoney}><span className={u.ltr}>{k.estimate != null ? money(k.estimate) : '—'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>

          <section className={p.card}>
            <header className={p.cardHead}><h2 className={p.cardTitle}>{B.byModel} <span className={p.count}>({models.length})</span></h2></header>
            <div className={p.tableWrap}>
              {models.length === 0 ? <div className={u.empty}>{B.empty}</div> : (
                <table className={`${p.table} ${s.table}`}>
                  <thead>
                    <tr>
                      <th>{B.colModel}</th>
                      <th className={s.cProvider}>{B.colProvider}</th>
                      <th className={s.cMoney}>{B.colActual}</th>
                      <th className={s.cMoney}>{B.colEstimate}</th>
                      <th className={s.cGap}>{B.colGap}</th>
                      <th className={s.cTokens}>{B.colProviderTokens}</th>
                      <th className={s.cTokens}>{B.colOurTokens}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map(m => (
                      <tr key={`${m.provider}|${m.model}`}>
                        <td title={m.model}><span className={u.main} dir="ltr">{m.label}</span></td>
                        <td className={s.cProvider}>{m.provider}</td>
                        <td className={s.cMoney}><span className={u.ltr}>{m.ok ? money(m.actual) : '—'}</span></td>
                        <td className={s.cMoney}><span className={u.ltr}>{money(m.estimate)}</span></td>
                        <td className={s.cGap}><Gap gap={m.ok ? m.gap : null} pct={m.ok ? m.gapPct : null} /></td>
                        <td className={s.cTokens}><span className={u.ltr}>{m.providerInput || m.providerOutput ? `${compact(m.providerInput)} / ${compact(m.providerOutput)}` : '—'}</span></td>
                        <td className={s.cTokens}><span className={u.ltr}>{m.ourInput || m.ourOutput ? `${compact(m.ourInput)} / ${compact(m.ourOutput)}` : '—'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
