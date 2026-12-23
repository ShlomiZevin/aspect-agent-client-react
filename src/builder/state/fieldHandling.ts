/**
 * Field setup (#1022) — what happens to a field after it was collected. The
 * client's copy of the rules the Builder shows; the engine is the server's
 * `builder/runtime/fieldHandling.js` (partOf, canHide, the defaults) — change both.
 */

import type { FieldDef, FieldHandling } from '../types';

export const HANDLING_DEFAULTS: Required<FieldHandling> = { steps: 'value', save: 'value', message: 'keep' };

/** Pinned fields are set by the author, never collected: nothing to set up. */
export const canHandle = (def: Pick<FieldDef, 'source'>): boolean => def.source !== 'pinned';
/** Only words the customer wrote can be found in what they wrote. */
export const canHide = (def: Pick<FieldDef, 'source' | 'type'>): boolean =>
  def.source === 'explicit' && (def.type === 'string' || def.type === 'int');

/** All three choices, with what can't apply to this field back at its default. */
export function choicesOf(def: Pick<FieldDef, 'source' | 'type'>, handling: FieldHandling | undefined): Required<FieldHandling> {
  if (!canHandle(def)) return { ...HANDLING_DEFAULTS };
  const out = { ...HANDLING_DEFAULTS, ...(handling ?? {}) };
  if (out.message === 'hide' && !canHide(def)) out.message = 'keep';
  return out;
}

/** As it is stored: defaults left out, nothing set = absent. */
export function tidyHandling(h: Required<FieldHandling>): FieldHandling | undefined {
  const out: FieldHandling = {
    ...(h.steps !== 'value' ? { steps: h.steps } : {}),
    ...(h.save !== 'value' ? { save: h.save } : {}),
    ...(h.message !== 'keep' ? { message: h.message } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** A field whose type or source changed: keep only what still applies to it. */
export function handlingAfterChange(next: Pick<FieldDef, 'source' | 'type' | 'handling'>): FieldHandling | undefined {
  return next.handling ? tidyHandling(choicesOf(next, next.handling)) : undefined;
}

/** "Part of it": the last 4 digits, or the first word. null = there is no smaller part. */
export function partOf(value: string | number): string | null {
  const text = String(value).trim();
  const digits = text.replace(/\D/g, '');
  const letters = /\p{L}/u.test(text);
  if (!letters) return digits.length >= 5 ? digits.slice(-4) : null;
  const first = text.split(/\s+/)[0];
  return first && first !== text ? first : null;
}

const STEPS_SHORT: Record<Required<FieldHandling>['steps'], string> = { value: 'the value', part: 'part of it', code: 'a code', nothing: 'nothing' };
const SAVE_SHORT: Record<Required<FieldHandling>['save'], string> = { value: 'the value', steps: 'what the steps got', none: 'not saved' };
const MESSAGE_SHORT: Record<Required<FieldHandling>['message'], string> = { keep: 'kept', hide: 'value hidden', remove: 'removed' };

/** One line for the field's row. */
export function handlingSummary(def: Pick<FieldDef, 'source' | 'type'>, handling: FieldHandling | undefined): string {
  if (!canHandle(def)) return 'Pinned — set by you, nothing to set up';
  const c = choicesOf(def, handling);
  if (!tidyHandling(c)) return 'As always';
  return `Next steps: ${STEPS_SHORT[c.steps]} · Saved: ${SAVE_SHORT[c.save]} · Message: ${MESSAGE_SHORT[c.message]}`;
}

/** What was done with the customer's message for one field, as the server reports it. */
export interface FieldHandlingResult {
  field: string;
  message: 'hide' | 'remove';
  result: 'hidden' | 'removed' | 'removed_turn' | 'not_found' | 'recollected' | 'not_done';
  messageId: number | null;
  /** The same words were in the reply of that turn, and are hidden there. */
  replyHidden?: boolean;
  late?: boolean;
}

const RESULT_WORDS: Record<FieldHandlingResult['result'], string> = {
  hidden: 'hidden in the message',
  removed: 'the message was removed',
  removed_turn: "not found, so this turn's message was removed",
  not_found: 'not found, the message was not touched',
  recollected: 'collected again, its words are in no message of the customer',
  not_done: 'not done — the turn broke off and the value was not kept',
};

export function resultText(r: FieldHandlingResult): string {
  return `${r.field}: ${RESULT_WORDS[r.result] ?? r.result}${r.replyHidden ? ', and hidden in the reply' : ''}`;
}
