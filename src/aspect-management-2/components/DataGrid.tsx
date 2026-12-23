import { useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Sortable + filterable table. Click a header to sort (again to reverse, a third time to clear).
 * Under each header: a dropdown for categories, a text box for everything else.
 * Number filters accept >, <, >=, <=, = (e.g. ">100", "<25%").
 * `filter: false` on a column (e.g. row buttons) leaves its filter cell empty; `listRef` receives the rows as shown (for an export).
 */
export interface GridCol<T> { key: string; label: string; type?: 'text' | 'num' | 'cat'; get: (r: T) => string | number | null | undefined; cell?: (r: T) => ReactNode; placeholder?: string; filter?: false }

export function DataGrid<T>({ cols, rows, onRow, rowKey, listRef }: { cols: GridCol<T>[]; rows: T[]; onRow?: (r: T) => void; rowKey: (r: T) => string; listRef?: { current: T[] } }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const list = useMemo(() => {
    let l = rows.filter(r => cols.every(c => {
      const q = (f[c.key] ?? '').trim(); if (!q) return true; const v = c.get(r) ?? '';
      if (c.type === 'cat') return String(v) === q;
      if (c.type === 'num') { const m = q.match(/^([<>]=?|=)\s*(-?[\d.,]+)(%?)$/); if (m) { const n = parseFloat(m[2].replace(/,/g, '')) / (m[3] ? 100 : 1), x = Number(v); return m[1] === '>' ? x > n : m[1] === '<' ? x < n : m[1] === '>=' ? x >= n : m[1] === '<=' ? x <= n : x === n; } }
      return String(v).toLowerCase().includes(q.toLowerCase());
    }));
    if (sort) { const c = cols.find(x => x.key === sort.key)!; l = [...l].sort((a, b) => { const x = c.get(a) ?? '', y = c.get(b) ?? ''; return sort.dir * (c.type === 'num' ? Number(x) - Number(y) : String(x).localeCompare(String(y), 'he', { numeric: true })); }); }
    return l;
  }, [rows, cols, f, sort]);
  useEffect(() => { if (listRef) listRef.current = list; }, [list, listRef]);
  const active = sort || Object.values(f).some(v => v.trim());
  const ctl: React.CSSProperties = { width: '100%', minWidth: 70, height: 32, fontSize: 13, fontWeight: 400, borderRadius: 7, border: '1px solid var(--line)', background: 'var(--bg)', padding: '0 6px' };
  return <>
    <div className="row" style={{ marginBottom: 6 }}><span className="note">מציג {list.length} מתוך {rows.length}{sort && ` · ממוין לפי ${cols.find(c => c.key === sort.key)?.label}`}</span><span className="sp" />{active && <button className="btn sm" onClick={() => { setSort(null); setF({}); }}>ניקוי סינון ומיון</button>}</div>
    <div className="card scroll" style={{ padding: '0 8px 8px' }}><table className="stack"><thead>
      <tr>{cols.map(c => <th key={c.key} className={c.type === 'num' ? 'n' : ''}><button style={{ all: 'unset', cursor: 'pointer', minHeight: 32, display: 'inline-flex', gap: 4, alignItems: 'center' }} onClick={() => setSort(s => !s || s.key !== c.key ? { key: c.key, dir: 1 } : s.dir === 1 ? { key: c.key, dir: -1 } : null)}>{c.label}<span style={{ opacity: sort?.key === c.key ? 1 : 0.3 }}>{sort?.key === c.key ? (sort.dir === 1 ? '▲' : '▼') : '⇅'}</span></button></th>)}</tr>
      <tr>{cols.map(c => <th key={c.key} style={{ paddingTop: 0 }}>{c.filter === false ? null : c.type === 'cat'
        ? <select style={ctl} value={f[c.key] ?? ''} onChange={e => setF({ ...f, [c.key]: e.target.value })}><option value="">הכל</option>{[...new Set(rows.map(r => String(c.get(r) ?? '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he')).map(v => <option key={v}>{v}</option>)}</select>
        : <input style={ctl} dir={c.type === 'num' ? 'ltr' : undefined} value={f[c.key] ?? ''} placeholder={c.placeholder ?? (c.type === 'num' ? '>100' : 'סינון')} onChange={e => setF({ ...f, [c.key]: e.target.value })} />}</th>)}</tr>
    </thead><tbody>
      {list.map(r => <tr key={rowKey(r)} className={onRow ? 'click' : ''} onClick={() => onRow?.(r)}>{cols.map(c => <td key={c.key} data-l={c.label} className={c.type === 'num' ? 'n' : ''}>{c.cell ? c.cell(r) : c.get(r)}</td>)}</tr>)}
      {!list.length && <tr><td colSpan={cols.length} className="empty">אין שורות שמתאימות לסינון</td></tr>}
    </tbody></table></div></>;
}
