/**
 * The `brain.summary` slot a Summarizer writes (task #1080).
 *
 * Its `domain`; when it has none (made before #1080), its `name`,
 * which was the slot then; `main` when both are empty. This slot is
 * what `{{summary:SLOT}}` and `since_summarizer.summarizerName` point
 * at. Mirrors `summarySlotOf` in the server plugin
 * (`aspect-agent-server/builder/plugins/summarizer/addon.summarizer.js`)
 * — keep the two equal.
 */

import type { SummarizerConfig } from '../../types';

export function summarySlot(cfg: Partial<SummarizerConfig> | undefined): string {
  const pick = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return pick(cfg?.domain) || pick(cfg?.name) || 'main';
}
