/**
 * usePublishedSaveGuard — an update INTO the published version asks first
 * (board #1093, Noa: "עדכון בגרסת PUBLISH דורש אישור נוסף").
 *
 * A save writes into the version that is open. When that version is the
 * one customers run (the entity's `viewingVersionId === publishedVersionId`),
 * the save goes live at once — so every save path in the Builder asks
 * through this guard before it saves:
 *
 *   const guard = usePublishedSaveGuard();
 *   if (await guard(agentId, [null, crewId])) saveSomething();
 *
 * `targets` are the entities the save writes: `null` = the agent itself, an
 * id = that crew. Resolves true at once (no window) when none of them is
 * the open published version with a change in it — versions that are not
 * published behave exactly as before. Otherwise our confirm window: Cancel
 * = false (nothing saved, the edits stay unsaved on screen), Confirm = true.
 *
 * Auto-save never asks: it skips the open published version
 * (`isPublishedOpen`) and leaves the edits for a manual save.
 */

import { useCallback, useRef } from 'react';
import { useBuilder } from '../state/BuilderContext';
import { useConfirm } from '../components/Confirm/Confirm';
import type { ID, ProjectDoc } from '../types';

/** Is the version open for this agent (crewId null) or crew the published one? */
export function isPublishedOpen(doc: ProjectDoc, agentId: ID, crewId: ID | null): boolean {
  const agent = doc.agents.find(a => a.id === agentId);
  if (!agent) return false;
  const entity = crewId === null ? agent : agent.crews.find(c => c.id === crewId);
  return !!entity && !!entity.publishedVersionId && entity.viewingVersionId === entity.publishedVersionId;
}

export interface GuardOptions {
  /** The caller has just changed these entities in the same handler (a
   *  move, a removal), so the dirty flags of this render can't see it yet:
   *  treat every published target as changed. */
  changed?: boolean;
}

export function usePublishedSaveGuard() {
  const { doc, isAgentDirty, isCrewDirty } = useBuilder();
  const confirm = useConfirm();
  const ref = useRef({ doc, isAgentDirty, isCrewDirty });
  ref.current = { doc, isAgentDirty, isCrewDirty };

  return useCallback(async (agentId: ID, targets: (ID | null)[], opts: GuardOptions = {}): Promise<boolean> => {
    const { doc: d, isAgentDirty: agentDirty, isCrewDirty: crewDirty } = ref.current;
    const live = targets.filter(t =>
      isPublishedOpen(d, agentId, t)
      && (opts.changed || (t === null ? agentDirty(agentId) : crewDirty(agentId, t))));
    if (live.length === 0) return true;
    const agent = d.agents.find(a => a.id === agentId);
    const open = agent?.versions.find(v => v.id === agent.viewingVersionId);
    // The saved name — the one customers know — not a rename still on screen.
    const name = open?.body?.name?.trim() || agent?.name?.trim() || 'this agent';
    return confirm({
      title:        'Save into the published version?',
      message:      `Version ${open?.number ?? ''} of “${name}” is the published version — the one customers run. `
        + 'This change goes live: live conversations (the site, WhatsApp, links) use it from their next message.',
      confirmLabel: 'Save — goes live',
    });
  }, [confirm]);
}
