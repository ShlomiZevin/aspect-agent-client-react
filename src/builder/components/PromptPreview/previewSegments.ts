/**
 * previewSegments — turn an addon's FULL assembled prompt (its
 * `promptTemplate` with `{{prompt}}` filled by `config.prompt`) into a
 * tree of render nodes for the read-only Prompt Preview.
 *
 * The classes mirror what the runtime does, but render for a human:
 *   - prose        — literal template text.
 *   - static       — a token whose value is known at author time
 *                    (persona, param, enum, extractor schema, …). The
 *                    resolved text is inlined and highlighted so you see
 *                    WHERE it came from. Resolved text is itself
 *                    re-segmented (nested tokens render too).
 *   - snippet      — gated static content: shown as a block with its
 *                    content AND its `if` (filter) — the same treatment
 *                    the snippet-expand pioneered, now applied uniformly.
 *   - dynamic      — a runtime-only token (field / memory / thinking /
 *                    summary / dc). No author-time value, so it renders
 *                    as a chip describing what it resolves to at runtime.
 *                    `dc` carries enough to open an in-place branch viewer.
 *
 * Resolution of the STATIC classes mirrors the server assembler
 * (aspect-agent-server/builder/runtime/promptAssembler.js) so the
 * preview matches what actually runs.
 */

import type {
  AddonFilter,
  AddonInstance,
  EnumTypeDef,
  FieldDef,
  ParameterDef,
  PersonaDef,
  SnippetDef,
} from '../../types';
import { isMultiField } from '../../state/multiValue';

export type PreviewNode =
  | { kind: 'prose'; text: string }
  | { kind: 'static'; token: string; children: PreviewNode[] }
  | {
      kind: 'snippet';
      name: string;
      filterText: string;
      gated: boolean;
      missing: boolean;
      children: PreviewNode[];
    }
  | {
      kind: 'dynamic';
      token: string;
      dkind: 'field' | 'memory' | 'thinking' | 'summary' | 'dc' | 'kb' | 'live';
      label: string;
      field?: string;
      section?: string;
    };

export interface PreviewContext {
  instance: AddonInstance;
  /** Live config (the working copy being edited), preferred over instance.config.
   *  Only `prompt` is read here; a plain shape keeps typed plugin configs
   *  assignable without forcing an index signature on each interface. */
  config: { prompt?: string };
  pluginFieldMode: 'none' | 'extractor' | undefined;
  personas: PersonaDef[];
  parameters: ParameterDef[];
  enums: EnumTypeDef[];
  /** Agent + crew fields in scope (for {{dc:…}} lookups + extractor schema). */
  fieldPool: FieldDef[];
  /** The fields THIS extractor instance writes (resolved from extractsFields). */
  extractorFields: FieldDef[];
  snippets: SnippetDef[];
}

const MAX_DEPTH = 4;

// One token: {{prefix}} or {{prefix:rest}} (rest may itself contain ':').
// NOTE: build a FRESH RegExp per `segment` call — a shared /g regex's
// `lastIndex` would be clobbered by recursive calls and loop forever.
const TOKEN_SRC = '\\{\\{([a-z_]+)(?::([^}]+))?\\}\\}';

// `{{# note }}` builder-only comments (task #831) — mirror of the server's
// stripPromptComments: space after `#` required (`{{#name}}` is a formula
// parameter, not a comment), body can't contain `}}`, whole-line comments
// take their newline. Removed from the preview because the LLM never sees them.
const COMMENT_LINE_RE = /^[ \t]*\{\{#\s(?:(?!\}\})[\s\S])*\}\}[ \t]*(?:\r?\n|$)/gm;
const COMMENT_RE = /\{\{#\s(?:(?!\}\})[\s\S])*\}\}/g;

export function stripPromptComments(text: string): string {
  if (typeof text !== 'string' || !text.includes('{{#')) return text;
  return text.replace(COMMENT_LINE_RE, '').replace(COMMENT_RE, '');
}

const STATIC_NO_ARG = new Set([
  'fields_schema', 'fields_current', 'this_field', 'enum_values', 'these_fields', 'today',
]);

/** `{{today}}` — same line the server writes (promptAssembler formatToday):
 *  "Sunday, 8 November 2026, 14:05 (Israel time)". */
const TODAY_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem',
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export function formatToday(date: Date = new Date()): string {
  const p: Record<string, string> = {};
  for (const part of TODAY_FMT.formatToParts(date)) p[part.type] = part.value;
  return `${p.weekday}, ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} (Israel time)`;
}
// 'live' (#1058): a live source's text — rewritten on its own schedule, so
// it has no author-time value either.
const DYNAMIC_PREFIXES = new Set(['field', 'memory', 'thinking', 'summary', 'dc', 'kb', 'live']);

// ─── Static resolvers (mirror the server) ──────────────────────────

function applicablePersonas(personas: PersonaDef[], pluginId: string): PersonaDef[] {
  return (personas ?? []).filter(p => {
    const a = Array.isArray(p.appliesTo) ? p.appliesTo : [];
    return a.includes('*') || a.includes(pluginId);
  });
}

function buildPersonaBlock(list: PersonaDef[]): string {
  const items = list
    .map(p => ({ name: p.name, content: (p.content ?? '').trim() }))
    .filter(p => p.content);
  if (items.length === 0) return '';
  if (items.length === 1) return `## Persona\n${items[0].content}`;
  return items.map(p => `## Persona: ${p.name}\n${p.content}`).join('\n\n');
}

function resolveParam(name: string, parameters: ParameterDef[]): string {
  const found = (parameters ?? []).find(p => p.name === name);
  if (!found) return '';
  return typeof found.value === 'string' ? found.value : JSON.stringify(found.value);
}

function findEnumById(enums: EnumTypeDef[], id: string | undefined): EnumTypeDef | null {
  if (!id) return null;
  return (enums ?? []).find(e => e.id === id) ?? null;
}
function findEnumByName(enums: EnumTypeDef[], name: string): EnumTypeDef | null {
  return (enums ?? []).find(e => e.name === name) ?? null;
}

/** `{{enum:NAME[:SECTION|:values]}}` aggregate — mirrors the server, and
 *  `NAME=VALUE[:SECTION]` — one specific value (task #867). Disabled
 *  values are skipped, exactly as the runtime skips them. */
function resolveEnumAggregate(rawArg: string, enums: EnumTypeDef[]): string | null {
  const eq = rawArg.indexOf('=');
  if (eq !== -1) {
    const enumName = rawArg.slice(0, eq);
    const rest = rawArg.slice(eq + 1);
    const c = rest.indexOf(':');
    const valueName = (c === -1 ? rest : rest.slice(0, c)).trim();
    const section = c === -1 ? null : rest.slice(c + 1);
    const def = findEnumByName(enums, enumName);
    const v = def?.values.find(x => x && String(x.value) === valueName);
    if (!def || !v) return null;
    if (v.enabled === false) return '';
    const raw = section ? (v.sectionTexts ?? {})[section] : v.umbrellaText;
    return typeof raw === 'string' ? raw.trim() : '';
  }
  const colon = rawArg.indexOf(':');
  const enumName = colon === -1 ? rawArg : rawArg.slice(0, colon);
  const section  = colon === -1 ? null   : rawArg.slice(colon + 1);
  const def = findEnumByName(enums, enumName);
  if (!def) return null;
  const values = def.values.filter(v => v && v.enabled !== false);
  if (section === 'values') {
    return values.map(v => v?.value).filter(Boolean).join(', ');
  }
  const blocks: string[] = [];
  for (const v of values) {
    if (!v?.value) continue;
    const body = section === null
      ? (v.umbrellaText ?? '').trim()
      : (typeof (v.sectionTexts ?? {})[section] === 'string' ? (v.sectionTexts ?? {})[section].trim() : '');
    if (!body) continue;
    blocks.push(`### ${v.value}\n${body}`);
  }
  if (blocks.length === 0) return '';
  const header = section === null ? `## ${def.name}` : `## ${def.name} — ${section}`;
  return `${header}\n\n${blocks.join('\n\n')}`;
}

function buildFieldsSchema(fields: FieldDef[], enums: EnumTypeDef[]): string {
  if (fields.length === 0) return '';
  return fields.map(f => {
    const props: string[] = [`type=${f.type}`];
    if (f.type === 'enum') {
      const def = findEnumById(enums, f.enumType);
      const vals = def ? def.values.map(v => v.value).filter(Boolean) : [];
      if (vals.length > 0) props.push(`values=[${vals.join(', ')}]`);
      // Mirrors the server's schema line for a multi-value field (#947).
      if (isMultiField(f)) props.push('multiple=true');
    }
    props.push(`source=${f.source}`);
    const head = `- ${f.name} (${props.join(', ')})`;
    const how = (f.howToExtract ?? '').trim();
    const line = how ? `${head}: ${how}` : head;
    return isMultiField(f)
      ? `${line}\n  (several values: return a JSON array of EVERY value that applies now — the full list, it replaces the previous one; [] clears it; leave the key out when nothing changed)`
      : line;
  }).join('\n');
}

function snippetFilterText(filter: AddonFilter | undefined, summary: (f: AddonFilter | undefined) => string): string {
  return summary(filter);
}

// ─── Segmenter ──────────────────────────────────────────────────────

interface ResolveDeps {
  filterSummary: (f: AddonFilter | undefined) => string;
  /** Tokens being expanded on the way down to here (task #867). A token
   *  inside its own expansion stays literal — the runtime does the same. */
  expanding?: string[];
}

/** Runtime-equivalent key: `enum:` and `targetedkb:` are one token. */
function expandKey(token: string): string {
  return token.replace(/^\{\{enum:/, '{{targetedkb:');
}

/** A static node that remembers it is expanding `token`. */
function keyedNode(token: string, resolved: string, ctx: PreviewContext, deps: ResolveDeps, depth: number): PreviewNode {
  const next = { ...deps, expanding: [...(deps.expanding ?? []), expandKey(token)] };
  return { kind: 'static', token, children: segment(resolved, ctx, next, depth + 1) };
}

function isExpanding(token: string, deps: ResolveDeps): boolean {
  return (deps.expanding ?? []).includes(expandKey(token));
}

function segment(rawText: string, ctx: PreviewContext, deps: ResolveDeps, depth: number): PreviewNode[] {
  if (typeof rawText !== 'string' || rawText.length === 0) return [];
  // Every text the preview renders passes here (the prompt, snippet bodies,
  // resolved static values), so one strip covers comments anywhere.
  const text = stripPromptComments(rawText);
  if (text.length === 0) return [];
  if (depth > MAX_DEPTH) return [{ kind: 'prose', text }];

  const out: PreviewNode[] = [];
  let last = 0;
  // Fresh regex per call so recursion can't corrupt our lastIndex.
  const re = new RegExp(TOKEN_SRC, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ kind: 'prose', text: text.slice(last, m.index) });
    last = m.index + m[0].length;
    const token = m[0];
    const prefix = m[1];
    const arg = m[2];
    out.push(classify(token, prefix, arg, ctx, deps, depth));
  }
  if (last < text.length) out.push({ kind: 'prose', text: text.slice(last) });
  return out;
}

function staticNode(token: string, resolved: string, ctx: PreviewContext, deps: ResolveDeps, depth: number): PreviewNode {
  return { kind: 'static', token, children: segment(resolved, ctx, deps, depth + 1) };
}

function classify(
  token: string, prefix: string, arg: string | undefined,
  ctx: PreviewContext, deps: ResolveDeps, depth: number,
): PreviewNode {
  const isExtractor = ctx.pluginFieldMode === 'extractor';

  // ── Dynamic (runtime-only) ──
  if (DYNAMIC_PREFIXES.has(prefix)) {
    if (prefix === 'dc') {
      const colon = (arg ?? '').indexOf(':');
      const field = colon === -1 ? (arg ?? '') : (arg ?? '').slice(0, colon);
      const section = colon === -1 ? undefined : (arg ?? '').slice(colon + 1);
      return { kind: 'dynamic', token, dkind: 'dc', label: arg ?? '', field, section };
    }
    return { kind: 'dynamic', token, dkind: prefix as 'field' | 'memory' | 'thinking' | 'summary' | 'kb' | 'live', label: arg ?? '' };
  }

  // ── Snippet (gated static) ──
  if (prefix === 'snippet') {
    if (isExpanding(token, deps)) return { kind: 'prose', text: token };
    const name = arg ?? '';
    const snip = ctx.snippets.find(s => s.name === name);
    if (!snip) {
      return { kind: 'snippet', name, filterText: 'missing — resolves to empty', gated: false, missing: true, children: [] };
    }
    const gated = !!snip.filter && Array.isArray(snip.filter.conditions) && snip.filter.conditions.length > 0;
    return {
      kind: 'snippet',
      name,
      filterText: snippetFilterText(snip.filter, deps.filterSummary),
      gated,
      missing: false,
      children: segment(snip.content ?? '', ctx, { ...deps, expanding: [...(deps.expanding ?? []), expandKey(token)] }, depth + 1),
    };
  }

  // ── Static, no-arg ──
  if (STATIC_NO_ARG.has(prefix)) {
    if (prefix === 'today') return staticNode(token, formatToday(), ctx, deps, depth);
    if (prefix === 'fields_schema') return staticNode(token, isExtractor ? buildFieldsSchema(ctx.extractorFields, ctx.enums) : '', ctx, deps, depth);
    if (prefix === 'fields_current') return staticNode(token, isExtractor ? '{}' : '', ctx, deps, depth);
    if (prefix === 'this_field') return staticNode(token, isExtractor && ctx.extractorFields[0] ? ctx.extractorFields[0].name : '', ctx, deps, depth);
    if (prefix === 'these_fields') return staticNode(token, isExtractor ? ctx.extractorFields.map(f => f?.name).filter(Boolean).join(', ') : '', ctx, deps, depth);
    if (prefix === 'enum_values') {
      const f0 = ctx.extractorFields[0];
      let vals = '';
      if (isExtractor && f0 && f0.type === 'enum') {
        const def = findEnumById(ctx.enums, f0.enumType);
        vals = def ? def.values.map(v => v.value).filter(Boolean).join(', ') : '';
      }
      return staticNode(token, vals, ctx, deps, depth);
    }
  }

  // ── Static with arg ──
  if (prefix === 'persona') {
    if (arg) {
      if (isExpanding(token, deps)) return { kind: 'prose', text: token };
      const p = ctx.personas.find(x => x.name === arg);
      return keyedNode(token, p ? (p.content ?? '').trim() : '', ctx, deps, depth);
    }
    return staticNode(token, buildPersonaBlock(applicablePersonas(ctx.personas, ctx.instance.pluginId)), ctx, deps, depth);
  }
  if (prefix === 'param') {
    return staticNode(token, resolveParam(arg ?? '', ctx.parameters), ctx, deps, depth);
  }
  if (prefix === 'fieldname') {
    // Resolves to the LITERAL field name (not its memory value).
    // Used when authors want to mention a field's name in prose
    // without misusing {{field:NAME}} (which substitutes the value).
    // Unknown names stay literal so typos surface in the preview.
    const f = (ctx.fieldPool ?? []).find(x => x && x.name === (arg ?? ''));
    if (!f) return { kind: 'prose', text: token };
    return staticNode(token, f.name, ctx, deps, depth);
  }
  // `enum` is the legacy prefix; `targetedkb` is the new vocabulary the
  // UI has migrated to. The server routes BOTH to the same resolver
  // (promptAssembler.js), so the preview must resolve both too —
  // otherwise `{{targetedkb:…}}` renders as literal, unresolved text.
  if (prefix === 'enum' || prefix === 'targetedkb') {
    if (isExpanding(token, deps)) return { kind: 'prose', text: token };
    const resolved = resolveEnumAggregate(arg ?? '', ctx.enums);
    // Unknown enum → leave the token literal as prose so the typo shows.
    if (resolved === null) return { kind: 'prose', text: token };
    return keyedNode(token, resolved, ctx, deps, depth);
  }
  // `{{tag:NAME[:values|:names]}}` — walks the field pool, filters by
  // tag membership. Block form (`names` / bare) is static (we know it
  // at author time); the `:values` form depends on live memory and so
  // renders as a runtime chip like other dynamic tokens.
  if (prefix === 'tag') {
    const rawArg = arg ?? '';
    const colon = rawArg.indexOf(':');
    const tagName = colon === -1 ? rawArg : rawArg.slice(0, colon);
    const shape   = colon === -1 ? null   : rawArg.slice(colon + 1);
    if (!tagName) return { kind: 'prose', text: token };
    const tagged = (ctx.fieldPool ?? []).filter(
      f => f && Array.isArray(f.tags) && f.tags.includes(tagName),
    );
    if (shape === 'values') {
      // Expand to `field_a: {{field:field_a}}, field_b: {{field:field_b}}`
      // and let the segmenter recurse — each `{{field:N}}` becomes its
      // own dynamic chip, so the preview shows one chip per field's
      // live value instead of a single opaque "tag" chip.
      if (tagged.length === 0) return { kind: 'prose', text: token };
      const resolved = tagged
        .map(f => `${f.name}: {{field:${f.name}}}`)
        .join(', ');
      return staticNode(token, resolved, ctx, deps, depth);
    }
    if (tagged.length === 0) {
      // No field carries the tag → resolves to empty at runtime.
      // Render the token literally so the author notices.
      return { kind: 'prose', text: token };
    }
    if (shape === 'names') {
      return staticNode(token, tagged.map(f => f.name).join(', '), ctx, deps, depth);
    }
    if (shape === null) {
      const lines = tagged.map(f => {
        const how = (typeof f.howToExtract === 'string' && f.howToExtract.trim())
          ? f.howToExtract.trim()
          : (typeof f.definition === 'string' ? f.definition.trim() : '');
        return how ? `- ${f.name} — ${how}` : `- ${f.name}`;
      });
      return staticNode(token, `### tag — ${tagName}\n${lines.join('\n')}`, ctx, deps, depth);
    }
    // Unknown shape — leave token literal so the typo surfaces.
    return { kind: 'prose', text: token };
  }

  // Unknown token — leave literal.
  return { kind: 'prose', text: token };
}

/**
 * Build the full preview node tree. `{{prompt}}` is filled with the
 * live `config.prompt` first (so the user's own tokens get segmented),
 * then the whole assembled template is segmented.
 */
export function buildPreviewNodes(ctx: PreviewContext, filterSummary: (f: AddonFilter | undefined) => string): PreviewNode[] {
  const template = (ctx.instance.promptTemplate ?? '').split('{{prompt}}').join(String(ctx.config.prompt ?? ''));
  return segment(template, ctx, { filterSummary }, 0);
}
