/**
 * ThinkingScreen — /<agent>/builder/thinking (#1073).
 *
 * Every thinking domain the agent defines, by crew, with what it holds in
 * the open chat. Values change in place after each answer. Nothing here
 * blinks, counts, marks news or opens by itself (Noa's rule, #906): what is
 * open is only what the reader opened.
 */

import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBuilder } from '../../state/BuilderContext';
import { thinkingGroups, type ThinkingRow } from '../../state/thinkingDomains';
import { ThinkingFields, type TreeState } from './ThinkingValue';
import { previewOf, valueMatches } from './thinkingText';
import styles from './ThinkingScreen.module.css';

function toggled(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

const NONE: ReadonlySet<string> = new Set();

export function ThinkingScreen() {
  const navigate = useNavigate();
  const { doc, conversationMemory, previewConversationId } = useBuilder();
  const agent = doc.agents[0];

  const [search, setSearch] = useState('');
  const [closedGroups, setClosedGroups] = useState(NONE);
  const [open, setOpen] = useState(NONE);
  const [full, setFull] = useState(NONE);
  const toggleOpen = useCallback((id: string) => setOpen(s => toggled(s, id)), []);
  const toggleFull = useCallback((id: string) => setFull(s => toggled(s, id)), []);

  const groups = useMemo(
    () => (agent
      ? thinkingGroups(agent, conversationMemory.thinking, conversationMemory.thinkingWriters ?? {}, previewConversationId !== null)
      : []),
    [agent, conversationMemory.thinking, conversationMemory.thinkingWriters, previewConversationId],
  );

  if (!agent) return null;

  const query = search.trim().toLowerCase();
  const tree: TreeState = { query, open, full, toggleOpen, toggleFull };
  const named = (r: ThinkingRow) => !!query && `${r.name}\n${r.domain}`.toLowerCase().includes(query);
  const found = (r: ThinkingRow) => !!query && !!r.result && valueMatches(r.result, query);
  const shown = groups
    .map(g => ({ ...g, rows: query ? g.rows.filter(r => named(r) || found(r)) : g.rows }))
    .filter(g => g.rows.length > 0);

  const openAll = () => {
    setClosedGroups(NONE);
    setOpen(s => new Set([...s, ...groups.flatMap(g => g.rows.filter(r => r.result).map(r => r.id))]));
  };
  const closeAll = () => { setOpen(NONE); setFull(NONE); };

  return (
    <div className={styles.screen}>
      <button type="button" className={styles.back} onClick={() => navigate(`/${agent.slug}/builder`)}>
        ← {agent.name}
      </button>
      <h1 className={styles.h1}>Thinking</h1>

      {groups.length === 0 ? (
        <p className={styles.none}>No thinking domains in this agent</p>
      ) : (
        <>
          <div className={styles.tools}>
            <input
              className={styles.search}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Find a domain, a field or a value"
              aria-label="Find a domain, a field or a value"
              dir="auto"
            />
            <button type="button" className={styles.tool} onClick={openAll}>Open all</button>
            <button type="button" className={styles.tool} onClick={closeAll}>Close all</button>
          </div>

          {shown.length === 0 && <p className={styles.none}>Nothing found</p>}

          {shown.map(g => {
            const groupOpen = !!query || !closedGroups.has(g.id);
            return (
              <section key={g.id} className={styles.group}>
                <button
                  type="button"
                  className={styles.groupHead}
                  aria-expanded={groupOpen}
                  onClick={() => setClosedGroups(s => toggled(s, g.id))}
                >
                  <span className={`${styles.arrow} ${groupOpen ? styles.arrowOpen : ''}`} />
                  <bdi>{g.title}</bdi>
                </button>
                {groupOpen && g.rows.map(r => {
                  const rowOpen = !!r.result && (open.has(r.id) || found(r));
                  const label = (
                    <span className={styles.label}>
                      <bdi className={styles.name}>{r.name}</bdi>
                      <span className={styles.domain}>
                        <bdi>{r.domain}</bdi>{r.tag && ` · ${r.tag}`}
                      </span>
                    </span>
                  );
                  return (
                    <div key={r.id} className={styles.row}>
                      {r.result ? (
                        <button
                          type="button"
                          className={`${styles.rowHead} ${rowOpen ? styles.rowHeadOpen : ''}`}
                          aria-expanded={rowOpen}
                          onClick={() => toggleOpen(r.id)}
                        >
                          <span className={`${styles.arrow} ${rowOpen ? styles.arrowOpen : ''}`} />
                          {label}
                          <span className={styles.preview}>{rowOpen ? '' : previewOf(r.result)}</span>
                        </button>
                      ) : (
                        <div className={`${styles.rowHead} ${styles.rowQuiet}`}>
                          <span />
                          {label}
                          <span className={styles.note}>{r.note}</span>
                        </div>
                      )}
                      {rowOpen && r.result && (
                        <div className={styles.rowBody}>
                          <ThinkingFields value={r.result} path={r.id} tree={tree} whole={named(r)} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
