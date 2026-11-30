/**
 * Lybi Gate (beta) — the management center page. One page for the whole
 * environment (one environment = one bank), the same under every scope.
 * Server: aspect-agent-server/gate/ (/api/gate). Not connected to the
 * agents yet — the banner says so.
 *
 * Top to bottom: what is happening now (numbers) · the connections between
 * the bank and Lybi (file, the bank's API key, the bank's APIs Lybi calls)
 * · the live log · the records of before #1035, if there are any, read only.
 * What happens to a field is not here: it is the Fields page (#1022).
 * Every change opens a window.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  gateApi, gateRoot, GateApiError,
  type GateConnection, type GateLogRow, type GateOverview, type GateRecord,
} from './gateApi';
import { G } from './gateCopy';
import { fmtTime, logDetails } from './gateFormat';
import { ConnectionModal, KeysModal, RecordModal, UploadModal } from './GateModals';
import { IconRefresh } from '../../icons';
import g from './GatePage.module.css';

const POLL_MS = 5000;

type Win =
  | { kind: 'keys' } | { kind: 'upload' } | { kind: 'connection'; conn: GateConnection | null } | { kind: 'record'; id: string } | null;

/** Registered with ManagePageProps but reads none: Gate is the same in every scope. */
export function GatePage() {
  const [overview, setOverview] = useState<GateOverview | null>(null);
  const [connections, setConnections] = useState<GateConnection[]>([]);
  const [records, setRecords] = useState<GateRecord[]>([]);
  const [log, setLog] = useState<GateLogRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [win, setWin] = useState<Win>(null);
  const [tests, setTests] = useState<Record<string, { busy?: boolean; text?: string; ok?: boolean }>>({});
  const [setupBusy, setSetupBusy] = useState(false);

  // Fetch first, set state in the promise's callbacks (never synchronously in an effect).
  const loadLive = useCallback(() => Promise.all([gateApi.overview(), gateApi.log()])
    .then(([o, l]) => { setOverview(o); setLog(l.log); setUpdatedAt(new Date()); }), []);
  const loadAll = useCallback(() => Promise.all([gateApi.connections(), gateApi.records()])
    .then(([c, r]) => { setConnections(c.connections); setRecords(r.records); return loadLive(); })
    .then(() => setError(null))
    .catch(err => setError(err instanceof GateApiError && err.code === 'gate_not_configured' ? G.notConfigured : G.loadFailed))
    .finally(() => setLoading(false)), [loadLive]);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => {
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') loadLive().catch(() => { /* next tick */ }); }, POLL_MS);
    return () => window.clearInterval(t);
  }, [loadLive]);

  const refreshAfter = () => { setWin(null); loadAll(); };
  const endpoint = `${gateRoot()}/v1/records`;

  const testConn = async (c: GateConnection) => {
    setTests(t => ({ ...t, [c.id]: { busy: true } }));
    try {
      const r = await gateApi.testConnection(c.id);
      setTests(t => ({ ...t, [c.id]: { ok: r.ok, text: r.ok ? G.testOk(r.ms) : `${G.testFail}${r.error ? ` · ${r.error}` : ''}` } }));
    } catch { setTests(t => ({ ...t, [c.id]: { ok: false, text: G.failed } })); }
    loadLive().catch(() => {});
  };
  const connectMock = async () => {
    setSetupBusy(true);
    try { await gateApi.setupMockBank(); await loadAll(); } catch { setError(G.failed); }
    setSetupBusy(false);
  };

  return (
    <div className={g.page}>
      <div className={g.head}>
        <div className={g.titleBlock}>
          <h1 className={g.title}>{G.title}</h1>
          <span className={g.betaPill}>{G.beta}</span>
          <span className={g.scopeNote}>{G.scopeNote}</span>
        </div>
        <button type="button" className={g.refresh} onClick={() => { setLoading(true); loadAll(); }} disabled={loading}>
          <IconRefresh size={14} className={loading ? g.spin : undefined} />
          <span>{updatedAt ? `${G.updated} ${fmtTime(updatedAt.toISOString())}` : G.refresh}</span>
        </button>
      </div>

      <div className={g.banner} role="note">
        <b>{G.bannerTitle}</b>
        <span>{G.bannerText}</span>
      </div>

      {error && <div className={g.errorBox}>{error}</div>}

      <Kpis overview={overview} />

      <section className={g.card}>
        <header className={g.cardHead}><h2>{G.connTitle}</h2>
          <button type="button" className={g.linkBtn} onClick={() => setWin({ kind: 'connection', conn: null })}>+ {G.newConnection}</button>
        </header>
        <div className={g.conns}>
          <div className={g.conn}>
            <div className={g.connTop}><span className={g.connDir}>הבנק ← Lybi</span><h3>{G.connFile}</h3></div>
            <p className={g.muted}>{G.connFileSub}</p>
            <p className={g.connStat}>{G.connToday(today(overview, ['file']))}</p>
            <div className={g.connBtns}><button type="button" className={g.primaryBtn} onClick={() => setWin({ kind: 'upload' })}>{G.upload}</button></div>
          </div>
          <div className={g.conn}>
            <div className={g.connTop}><span className={g.connDir}>הבנק ← Lybi</span><h3>{G.connApi}</h3></div>
            <p className={g.muted}>{G.connApiSub}</p>
            <p className={g.connStat}>{G.connKeys(overview?.keys.active || 0)} · {G.connToday(today(overview, ['inbound']))}</p>
            <div className={g.connBtns}><button type="button" className={g.primaryBtn} onClick={() => setWin({ kind: 'keys' })}>{G.manageKeys}</button></div>
          </div>
          {connections.map(c => {
            const t = tests[c.id];
            return (
              <div key={c.id} className={g.conn}>
                <div className={g.connTop}><span className={g.connDir}>{c.kind === 'lookup' ? 'Lybi → הבנק → Lybi' : 'Lybi → הבנק'}</span><h3>{c.name}</h3></div>
                <p className={g.muted}>{c.kind === 'lookup' ? G.kindLookup : G.kindHandoff}</p>
                <p className={`${g.connStat} ${t ? (t.ok ? g.okText : g.badText) : ''}`}>
                  {t?.busy ? G.testing : t?.text || (c.lastStatus ? `${G.lastCall}: ${fmtTime(c.lastCalledAt)} · ${c.lastStatus}` : G.never)}
                </p>
                <div className={g.connBtns}>
                  <button type="button" className={g.secondaryBtn} onClick={() => testConn(c)} disabled={t?.busy}>{G.test}</button>
                  <button type="button" className={g.linkBtn} onClick={() => setWin({ kind: 'connection', conn: c })}>{G.edit}</button>
                </div>
              </div>
            );
          })}
          {connections.length === 0 && (
            <div className={`${g.conn} ${g.connEmpty}`}>
              <div className={g.connTop}><span className={g.connDir}>Lybi → הבנק</span><h3>{G.noBank}</h3></div>
              <p className={g.muted}>{G.noBankSub}</p>
              <div className={g.connBtns}><button type="button" className={g.primaryBtn} onClick={connectMock} disabled={setupBusy}>{setupBusy ? G.working : G.connectMock}</button></div>
            </div>
          )}
        </div>
      </section>

      <section className={g.card}>
        <header className={g.cardHead}><h2><span className={g.liveDot} aria-hidden />{G.logTitle}</h2><span className={g.muted}>{G.logSub}</span></header>
        <div className={g.scrollBox}>
          <table className={g.table}>
            <thead><tr><th className={g.cTime}>{G.colTime}</th><th className={g.cNarrow}>{G.colDir}</th><th className={g.cKind}>{G.colKind}</th><th className={g.cNarrow}>{G.colStatus}</th><th>{G.colDetails}</th></tr></thead>
            <tbody>
              {log.length === 0 && <tr><td colSpan={5} className={g.muted}>{G.logEmpty}</td></tr>}
              {log.map(l => (
                <tr key={l.id}>
                  <td className={g.muted}>{fmtTime(l.at)}</td>
                  <td><span className={`${g.dir} ${g[`dir_${l.direction}`]}`}>{G.dir[l.direction]}</span></td>
                  <td>{G.kind[l.kind] || l.kind}</td>
                  <td><span className={`${g.pill} ${l.status === 'ok' ? g.ok : l.status === 'rejected' ? g.warn : g.bad}`}>{G.status[l.status]}{l.httpStatus ? ` · ${l.httpStatus}` : ''}</span></td>
                  <td className={g.details} title={logDetails(l)}>{logDetails(l)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {records.length > 0 && (
        <section className={g.card}>
          <header className={g.cardHead}><h2>{G.recTitle}</h2><span className={g.muted}>{G.recSub}</span></header>
          <div className={g.scrollBoxOld}>
            <table className={g.table}>
              <thead><tr><th className={g.cTime}>{G.colTime}</th><th className={g.cNarrow}>{G.colSource}</th><th>{G.colRef}</th><th>{G.colFields}</th><th className={g.cAction} /></tr></thead>
              <tbody>
                {records.map(r => (
                  <tr key={r.id} className={g.rowClick} onClick={() => setWin({ kind: 'record', id: r.id })}>
                    <td className={g.muted}>{fmtTime(r.createdAt)}</td>
                    <td><span className={`${g.pill} ${g.grey}`}>{G.src[r.source]}</span></td>
                    <td dir="ltr" className={g.ref}>{r.externalRef || r.id.slice(0, 8)}</td>
                    <td className={g.val}>{Object.keys(r.data).length}</td>
                    <td className={g.cAction}><span className={g.linkBtn}>{G.view}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {win?.kind === 'keys' && <KeysModal endpoint={endpoint} onChanged={() => loadLive().catch(() => {})} onClose={() => setWin(null)} />}
      {win?.kind === 'upload' && <UploadModal onDone={() => loadAll()} onClose={() => setWin(null)} />}
      {win?.kind === 'connection' && <ConnectionModal conn={win.conn} onSaved={refreshAfter} onClose={() => setWin(null)} />}
      {win?.kind === 'record' && <RecordModal recordId={win.id} onClose={() => setWin(null)} />}
    </div>
  );
}

/* ── Numbers ──────────────────────────────────────────────────────── */

/** Today's calls of these kinds. */
const today = (o: GateOverview | null, kinds: string[], status?: string) =>
  (o?.today || []).filter(t => kinds.includes(t.kind) && (!status || t.status === status)).reduce((s, t) => s + t.n, 0);

function Kpis({ overview }: { overview: GateOverview | null }) {
  const rejected = today(overview, ['inbound', 'file', 'bank_answer'], 'rejected');
  return (
    <div className={g.kpis}>
      <div className={g.kpi}>
        <span className={g.kpiLabel}>{G.kKeys}</span>
        <span className={g.kpiValue}>{overview?.keys.active ?? 0}</span>
        <span className={g.kpiSub}>{G.kKeysUnit}</span>
      </div>
      <div className={g.kpi}>
        <span className={g.kpiLabel}>{G.kIn}</span>
        <span className={g.kpiValue}>{today(overview, ['inbound', 'file'], 'ok')}</span>
        <span className={g.kpiSub}>{G.kCalls}</span>
      </div>
      <div className={g.kpi}>
        <span className={g.kpiLabel}>{G.kOut}</span>
        <span className={g.kpiValue}>{today(overview, ['bank_call', 'handoff'])}</span>
        <span className={g.kpiSub}>{G.kCalls}</span>
      </div>
      <div className={`${g.kpi} ${rejected ? g.kpiBad : ''}`}>
        <span className={g.kpiLabel}>{G.kRejected}</span>
        <span className={g.kpiValue}>{rejected}</span>
        <span className={g.kpiSub}>{G.kCalls}</span>
      </div>
    </div>
  );
}
