/**
 * thinkingDomains — the thinking domains an agent defines, with the result
 * each one holds in the open conversation (#1073).
 *
 * Pure. A domain is defined by an add-on that writes to the brain's
 * `thinking` section: the Thinker and the Field Interviewer. The key is
 * trimmed and defaulted exactly as those add-ons do when they write
 * (builder/plugins/thinker, builder/plugins/fieldInterviewer) — keep them in
 * step.
 *
 * The brain holds ONE slot per domain, replaced by every run. When several
 * add-ons share a domain, the result is shown only under the one that wrote
 * it last (`writers`), never under the others.
 */

import { THINKER_PLUGIN_ID, thinkerPlugin } from '../plugins/thinker/addon.thinker';
import { FIELD_INTERVIEWER_PLUGIN_ID, fieldInterviewerPlugin } from '../plugins/fieldInterviewer/addon.fieldInterviewer';
import type { AddonInstance, AgentDoc } from '../types';

/** Who wrote each thinking domain last: `{ [domain]: { instanceId } }`. */
export type ThinkingWriters = Record<string, { instanceId: string; at?: string | null }>;

const WRITERS: Record<string, { name: string; domain: string }> = {
  [THINKER_PLUGIN_ID]: { name: thinkerPlugin.name, domain: 'strategy' },
  [FIELD_INTERVIEWER_PLUGIN_ID]: { name: fieldInterviewerPlugin.name, domain: 'interview' },
};

export interface ThinkingRow {
  id: string;
  name: string;
  domain: string;
  off: boolean;
  /** What the domain holds now, when it belongs under this row. */
  result: Record<string, unknown> | null;
  /** Shown beside the domain key. */
  tag: string;
  /** The quiet line of a row without a result. */
  note: string;
}

export interface ThinkingGroup {
  id: string;
  title: string;
  rows: ThinkingRow[];
}

interface Entry { groupId: string; crew: string | null; id: string; name: string; domain: string; off: boolean }

export function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined || v === '') return true;
  if (typeof v !== 'object') return false;
  return Object.values(v).every(isEmptyValue);
}

function entriesOf(addons: AddonInstance[] | undefined, groupId: string, crew: string | null): Entry[] {
  return (addons ?? []).flatMap(a => {
    const kind = WRITERS[a.pluginId];
    if (!kind) return [];
    const cfg = (a.config ?? {}) as { name?: unknown; domain?: unknown };
    const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    return [{
      groupId, crew, id: a.instanceId,
      name: text(cfg.name) || kind.name,
      domain: text(cfg.domain) || kind.domain,
      off: a.enabled === false,
    }];
  });
}

export function thinkingGroups(
  agent: AgentDoc,
  thinking: Record<string, Record<string, unknown>>,
  writers: ThinkingWriters,
  hasChat: boolean,
): ThinkingGroup[] {
  const groups = [
    { id: '_agent', title: 'Every crew', entries: entriesOf(agent.cortex, '_agent', null) },
    ...agent.crews.map(c => ({ id: c.id, title: c.name, entries: entriesOf(c.addons, c.id, c.name) })),
  ];
  const all = groups.flatMap(g => g.entries);

  const rowOf = (e: Entry): ThinkingRow => {
    const row = { id: `${e.groupId}/${e.id}`, name: e.name, domain: e.domain, off: e.off };
    const quiet = e.off ? 'Switched off' : hasChat ? 'No result in this chat' : '';
    const bucket = hasChat ? thinking[e.domain] : undefined;
    if (!bucket || isEmptyValue(bucket)) return { ...row, result: null, tag: '', note: quiet };

    const sharing = all.filter(x => x.domain === e.domain);
    const writer = sharing.find(x => x.id === writers[e.domain]?.instanceId);
    // The crew says it best; the add-on's name when the crew can't tell them apart.
    const called = (x: Entry) =>
      x.crew !== null && sharing.filter(y => y.groupId === x.groupId).length === 1 ? x.crew : x.name;
    const holder = sharing.length === 1 ? e : writer ?? sharing[0];

    if (holder !== e) {
      return {
        ...row, result: null, tag: '',
        note: e.off ? 'Switched off'
          : writer ? `Shared domain. The current result is from ${called(writer)}`
            : `Shared domain. The current result is under ${called(holder)}`,
      };
    }
    const tags = [
      e.off ? 'Switched off' : '',
      sharing.length > 1 && !writer ? `Written by ${[...new Set(sharing.map(called))].join(' or ')}` : '',
    ];
    return { ...row, result: bucket, tag: tags.filter(Boolean).join(' · '), note: '' };
  };

  return groups.filter(g => g.entries.length > 0)
    .map(g => ({ id: g.id, title: g.title, rows: g.entries.map(rowOf) }));
}
