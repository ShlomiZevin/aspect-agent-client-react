/**
 * ThinkingValue — one thinking result as rows that fold at every level.
 * Names are alphabetical (the model's key order and the database's differ,
 * so any other order would jump); lists keep their own order.
 */

import { childrenOf, isBranch, previewOf, textOf, valueMatches } from './thinkingText';
import styles from './ThinkingScreen.module.css';

export interface TreeState {
  /** Lower-cased search text, '' when not searching. */
  query: string;
  open: ReadonlySet<string>;
  full: ReadonlySet<string>;
  toggleOpen: (path: string) => void;
  toggleFull: (path: string) => void;
}

const LONG_CHARS = 230;
const LONG_LINES = 3;

/** `whole`: something above already matched the search, so everything here shows. */
export function ThinkingFields({ value, path, tree, whole }: {
  value: Record<string, unknown> | unknown[];
  path: string;
  tree: TreeState;
  whole: boolean;
}) {
  const { query } = tree;
  return (
    <>
      {childrenOf(value).map(c => {
        const p = `${path}/${c.key}`;
        const named = !!query && c.name.toLowerCase().includes(query);
        const inside = !!query && valueMatches(c.value, query);
        if (query && !whole && !named && !inside) return null;

        if (isBranch(c.value)) {
          const open = tree.open.has(p) || inside;
          return (
            <div key={c.key} className={styles.branch}>
              <button type="button" className={styles.branchHead} aria-expanded={open} onClick={() => tree.toggleOpen(p)}>
                <span className={styles.branchName}>
                  <span className={`${styles.arrow} ${open ? styles.arrowOpen : ''}`} />
                  <bdi>{c.name}</bdi>
                </span>
                <span className={styles.preview}>{open ? '' : previewOf(c.value)}</span>
              </button>
              {open && (
                <div className={styles.branchBody}>
                  <ThinkingFields value={c.value} path={p} tree={tree} whole={whole || named} />
                </div>
              )}
            </div>
          );
        }

        const text = textOf(c.value);
        const long = text.length > LONG_CHARS || text.split('\n').length > LONG_LINES;
        const full = tree.full.has(p);
        return (
          <div key={c.key} className={styles.field}>
            <div className={styles.key}><bdi>{c.name}</bdi></div>
            <div className={styles.valueCell}>
              <div className={`${styles.value} ${long && !full ? styles.clamped : ''}`}>{text}</div>
              {long && (
                <button type="button" className={styles.more} onClick={() => tree.toggleFull(p)}>
                  {full ? 'Show less' : 'Show all'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
