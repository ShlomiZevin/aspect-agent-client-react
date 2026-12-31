/** Reading a thinking result: its parts in a fixed order, its text, search (#1073). */

import { isEmptyValue } from '../../state/thinkingDomains';

export const isBranch = (v: unknown): v is Record<string, unknown> | unknown[] => typeof v === 'object' && v !== null;

export function textOf(v: unknown): string {
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v).replace(/^#+\s*/gm, '').replace(/\n{2,}/g, '\n').trim();
}

/** What a list item is called: its own name when it has one, else its number. */
function itemName(v: unknown, index: number): string {
  if (isBranch(v) && !Array.isArray(v)) {
    const key = ['name', 'title', 'label'].find(k => typeof v[k] === 'string' && v[k])
      ?? Object.keys(v).sort().find(k => k.endsWith('_name') && typeof v[k] === 'string' && v[k]);
    if (key) return String(v[key]);
  }
  return `#${index + 1}`;
}

interface Child { key: string; name: string; value: unknown }

export function childrenOf(v: Record<string, unknown> | unknown[]): Child[] {
  const list = Array.isArray(v)
    ? v.map((value, i) => ({ key: String(i), name: itemName(value, i), value }))
    : Object.keys(v).sort((a, b) => a.localeCompare(b)).map(key => ({ key, name: key, value: v[key] }));
  return list.filter(c => !isEmptyValue(c.value));
}

function leaves(v: unknown): string[] {
  return isBranch(v) ? childrenOf(v).flatMap(c => leaves(c.value)) : [textOf(v)];
}

/** One line that says what is inside: the first sentence, else the first value. */
export function previewOf(v: unknown): string {
  const all = leaves(v).filter(Boolean);
  return (all.find(s => s.split(/\s+/).length > 3) ?? all[0] ?? '').replace(/\n/g, ' ');
}

/** Does any field name or value inside contain the search text? */
export function valueMatches(v: unknown, query: string): boolean {
  if (!isBranch(v)) return textOf(v).toLowerCase().includes(query);
  return childrenOf(v).some(c => c.name.toLowerCase().includes(query) || valueMatches(c.value, query));
}
