/**
 * "הגדרת שדות" (#1022) — per field of the agent: what the next steps get, what
 * is saved, and what happens to the customer's message it was written in.
 * The Lybi team (an every-agent grant) edits; anyone else with access reads.
 * A save is a new version of the agent, from the latest one, and customers get
 * it after Publish. If the agent changed since the page loaded the server
 * refuses (409) and the page loads it again — nothing is overwritten.
 * Data: GET / POST /api/manage/agents/:slug/field-setup
 * (builder/services/fieldSetup.js, the same one the Builder MCP uses).
 */

import { useEffect, useState } from 'react';
import type { FieldSetupField, FieldSetupResponse } from '../../../types/manage';
import { ManageApiError, manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import { IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { FieldSetupModal } from './FieldSetupModal';
import { F, FIELDS_MENU_LABEL, MESSAGE, SAVE, STEPS, labelOf } from './fieldsCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import s from './FieldsPage.module.css';

type Loaded = { key: string; data?: FieldSetupResponse; error?: unknown };

const rowKey = (f: FieldSetupField) => `${f.crewId ?? ''}:${f.field}`;

export function FieldsPage({ scope, agentSlug, me }: ManagePageProps) {
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState<FieldSetupField | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const key = `${agentSlug}|${tick}`;

  useEffect(() => {
    if (!agentSlug) return;
    let alive = true;
    manageService.getFieldSetup(agentSlug)
      .then(data => { if (alive) setLoaded({ key, data }); })
      .catch(error => { if (alive) setLoaded({ key, error }); });
    return () => { alive = false; };
  }, [agentSlug, key]);

  const current = loaded && loaded.key === key ? loaded : null;
  const data = current?.data || loaded?.data;
  const loading = !!agentSlug && !current;
  const error = current?.error;
  const scopeName = scope === 'all' ? COPY.allAgents : (me.agents.find(a => a.slug === agentSlug)?.name || agentSlug || '');

  /** An error text for the window, or null when it is done (or the page took over). */
  const save = async (f: FieldSetupField, handling: FieldSetupField['handling']): Promise<string | null> => {
    if (!agentSlug || !data) return F.failed;
    try {
      const next = await manageService.changeFieldSetup(agentSlug, {
        token: data.token,
        changes: [{ field: f.field, crewId: f.crewId, handling }],
      });
      setLoaded({ key, data: next });
      setNotice(next.saved ? { text: F.saved(next.version, f.live === 'at_once') } : null);
      setEditing(null);
      return null;
    } catch (err) {
      if (err instanceof ManageApiError && err.code === 'changed') {
        setEditing(null);
        setNotice({ text: F.conflict, bad: true });
        setTick(n => n + 1);
        return null;
      }
      return err instanceof ManageApiError && err.status === 403 ? F.notAllowed : F.failed;
    }
  };

  return (
    <div className={u.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{FIELDS_MENU_LABEL}</h1>
          <span className={p.scopeName} dir="auto">{scopeName}</span>
        </div>
        {agentSlug && (
          <div className={p.controls}>
            <button type="button" className={p.refresh} onClick={() => { setNotice(null); setTick(n => n + 1); }} title={COPY.refresh}>
              <IconRefresh size={14} className={loading ? p.spin : undefined} />
              <span>{COPY.refresh}</span>
            </button>
          </div>
        )}
      </header>

      {!agentSlug ? (
        <div className={p.message}>{F.pickAgent}</div>
      ) : error && !data ? (
        <div className={p.message}>
          {error instanceof ManageApiError && (error.code === 'no_agent' || error.code === 'no_agent_access') ? COPY.noAgentAccess : COPY.loadFailed}
        </div>
      ) : !data ? (
        <div className={p.message}>{COPY.loading}</div>
      ) : (
        <>
          <p className={s.line}>{F.line}</p>
          {/* Reserved line: what happened never moves the table. */}
          <p className={`${s.notice} ${notice?.bad ? s.noticeBad : ''}`} role="status">
            {notice ? notice.text : data.canEdit ? ' ' : F.readOnly}
          </p>
          <section className={`${p.card} ${u.card} ${loading ? p.stale : ''}`}>
            <div className={p.tableWrap}>
              <table className={`${u.table} ${s.table}`}>
                <thead>
                  <tr>
                    <th className={s.cField}>{F.colField}</th>
                    <th>{F.colSteps}</th>
                    <th>{F.colSave}</th>
                    <th>{F.colMessage}</th>
                    {data.canEdit && <th className={s.cEdit} aria-label={F.edit} />}
                  </tr>
                </thead>
                <tbody>
                  {data.fields.length === 0 ? (
                    <tr className={u.emptyRow}><td colSpan={data.canEdit ? 5 : 4}>{F.empty}</td></tr>
                  ) : data.fields.map(f => (
                    <tr key={rowKey(f)}>
                      <td data-label={F.colField}>
                        <bdi className={s.name}>{f.field}</bdi>
                        {f.crewName && <span className={s.crew}>{F.crew(f.crewName)}</span>}
                      </td>
                      {f.canHandle ? (
                        <>
                          <td data-label={F.colSteps}><Pill set={f.handling.steps !== 'value'}>{labelOf(STEPS, f.handling.steps)}</Pill></td>
                          <td data-label={F.colSave}><Pill set={f.handling.save !== 'value'}>{labelOf(SAVE, f.handling.save)}</Pill></td>
                          <td data-label={F.colMessage}><Pill set={f.handling.message !== 'keep'}>{labelOf(MESSAGE, f.handling.message)}</Pill></td>
                        </>
                      ) : (
                        <td colSpan={3} className={s.pinned}>{F.pinned}</td>
                      )}
                      {data.canEdit && (
                        <td className={s.cEdit}>
                          <button type="button" className={u.act} disabled={!f.canHandle} onClick={() => { setNotice(null); setEditing(f); }}>{F.edit}</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {editing && <FieldSetupModal key={rowKey(editing)} field={editing} onSave={h => save(editing, h)} onClose={() => setEditing(null)} />}
    </div>
  );
}

function Pill({ set, children }: { set: boolean; children: string }) {
  return <span className={`${s.pill} ${set ? s.pillSet : ''}`}>{children}</span>;
}
