import type { ReactNode } from 'react';

/** Minimal, safe markdown (bold, code, lists, headings, tables) – renders React nodes, never raw HTML. */
const inline = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) => p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p);
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = []; const lines = text.split('\n'); let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|/.test(l)) { const rows: string[] = []; while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]); const data = rows.filter(r => !/^\s*\|?[\s:\-|]+\|?\s*$/.test(r)).map(r => r.replace(/^\s*\||\|\s*$/g, '').split('|').map(c => c.trim()));
      out.push(<div className="scroll" key={i}><table><tbody>{data.map((r, ri) => <tr key={ri}>{r.map((c, ci) => ri ? <td key={ci}>{inline(c)}</td> : <th key={ci}>{inline(c)}</th>)}</tr>)}</tbody></table></div>); continue; }
    if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) { const ordered = /^\s*\d/.test(l); const items: string[] = []; while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*•]|\d+[.)])\s+/, ''));
      const L = ordered ? 'ol' : 'ul'; out.push(<L key={i}>{items.map((x, k) => <li key={k}>{inline(x)}</li>)}</L>); continue; }
    const h = l.match(/^#{1,4}\s+(.*)/);
    if (h) out.push(<h3 key={i} style={{ margin: '10px 0 4px' }}>{inline(h[1])}</h3>); else if (l.trim()) out.push(<p key={i}>{inline(l)}</p>);
    i++;
  }
  return <>{out}</>;
}
