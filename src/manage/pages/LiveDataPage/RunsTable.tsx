/**
 * "הרצות" — a source's runs, newest first: when · source · (agent) · how
 * (automatic / by hand / through MCP) · status · items read · cost · time.
 * A row opens the run in full (LiveRunWindow).
 */

import type { LiveRun } from '../../../builder/types';
import { cost } from '../../../builder/components/LiveDataScreen/liveFormat';
import { shortWhen } from '../../when';
import { L } from './liveDataCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import l from './LiveDataPage.module.css';

const RUN_TONE: Record<LiveRun['status'], string> = {
  running: l.toneRunning, updated: l.toneOk, unchanged: l.toneOff, failed: l.toneFailed,
};

export function RunsTable({ runs, showAgent, now, onOpen }: {
  runs: LiveRun[];
  showAgent: boolean;
  now: Date;
  onOpen: (run: LiveRun) => void;
}) {
  const cols = showAgent ? 9 : 8;
  return (
    <div className={p.tableWrap}>
      <table className={`${u.table} ${l.runs}`}>
        <thead>
          <tr>
            <th className={l.cWhen}>{L.colWhen}</th>
            {showAgent && <th className={l.cAgent}>{L.colAgent}</th>}
            <th>{L.colSource}</th>
            <th className={l.cHow}>{L.colHow}</th>
            <th className={l.cStatus}>{L.colStatus}</th>
            <th className={l.cNum}>{L.colItems}</th>
            <th className={l.cNum}>{L.colCost}</th>
            <th className={l.cNum}>{L.colTook}</th>
            <th className={l.cGo}><span className={p.srOnly}>{L.view}</span></th>
          </tr>
        </thead>
        <tbody>
          {runs.length === 0 ? (
            <tr className={u.emptyRow}><td colSpan={cols}>{L.noRuns}</td></tr>
          ) : runs.map(r => (
            <tr key={r.id} className={`${u.row} ${l.runRow}`} onClick={() => onOpen(r)}>
              <td className={l.cWhen} data-label={L.colWhen}>{shortWhen(r.startedAt, now)}</td>
              {showAgent && <td className={l.cAgent} data-label={L.colAgent}><span className={u.clip} dir="auto" title={r.agentName}>{r.agentName || r.agentSlug}</span></td>}
              <td data-label={L.colSource}><span className={l.runSource} dir="auto" title={r.sourceName}>{r.sourceName || r.sourceKey}</span></td>
              <td className={l.cHow} data-label={L.colHow}>
                <span className={u.clip} title={r.startedBy || undefined}>{L.trigger[r.trigger] || r.trigger}</span>
              </td>
              <td className={l.cStatus} data-label={L.colStatus}>
                <span className={`${l.chip} ${RUN_TONE[r.status]}`} title={r.error || L.runStatusTip[r.status]}>{L.runStatus[r.status]}</span>
              </td>
              <td className={`${l.cNum} ${r.itemsRead == null ? l.faint : ''}`} data-label={L.colItems}>{r.itemsRead == null ? '—' : r.itemsRead.toLocaleString('he-IL')}</td>
              <td className={`${l.cNum} ${r.costUsd == null ? l.faint : ''}`} data-label={L.colCost}><span dir="ltr">{cost(r.costUsd)}</span></td>
              <td className={`${l.cNum} ${r.durationMs == null ? l.faint : ''}`} data-label={L.colTook}>{r.durationMs == null ? '—' : L.seconds(r.durationMs / 1000)}</td>
              <td className={l.cGo}>
                <button type="button" className={p.view} onClick={e => { e.stopPropagation(); onOpen(r); }}>{L.view}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
