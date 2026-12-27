/**
 * AddonModal — hosts a plugin's ConfigComponent for a specific
 * AddonInstance.
 *
 * Phase B v3: explicit commit / discard model.
 *   - On open, we snapshot the editable slice of the instance
 *     (config / context / outputType).
 *   - The inner ConfigComponent + the standard sections keep editing
 *     the live doc as today — that's what every sub-component already
 *     does and refactoring them all to a local-draft model would be a
 *     much bigger surgery.
 *   - Done   → save the crew version (commits the changes to the
 *              viewing version on the server) and closes the modal.
 *              No keystroke-level auto-save fires in between, so
 *              "Done" really is the moment the change becomes durable.
 *   - Cancel → restore the snapshot via the existing setters and
 *              close. Asks for confirmation when the user has actually
 *              changed something.
 *   - X / overlay click → same as Cancel.
 */

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Modal } from '../Modal/Modal';
import { getPlugin } from '../../registry/plugins';
import { useBuilder } from '../../state/BuilderContext';
import { useAddonMutations } from '../../state/useAddonMutations';
import { useCrewFields } from '../../state/useCrewFields';
import { useConfirm } from '../Confirm/Confirm';
import { usePublishedSaveGuard } from '../../hooks/usePublishedSaveGuard';
import { useBuilderSettings } from '../TopBar/BuilderSettings';
import { PromptRepoModal } from '../PromptRepo/PromptRepoModal';
import { MoveAddonModal } from './MoveAddonModal';
import { AddonContextSection } from '../AddonContext/AddonContextSection';
import { AddonOutputSection } from '../AddonOutput/AddonOutputSection';
import { AddonTriggerSection } from '../Trigger/AddonTriggerSection';
import { FilterModal } from '../Filter/FilterModal';
import { filterShortSummary, filterTooltip } from '../Filter/filterFormat';
import { useIsListField } from '../../state/useIsListField';
import { FIELD_REASONER_PLUGIN_ID } from '../../plugins/fieldReasoner/addon.fieldReasoner';
import type { AddonContext, AddonInstance, ID, OutputType } from '../../types';
import styles from './AddonModal.module.css';

interface Props {
  open: boolean;
  onClose: () => void;
  agentId: ID;
  /** null → agent-cortex scope. Otherwise → addon belongs to a crew. */
  crewId: ID | null;
  instance: AddonInstance | null;
  /** View-only mode. Hides Remove/Done/snapshot machinery, disables
   *  the inner ConfigComponent via a fieldset wrapper, and shows a
   *  banner with a link to the editable location (agent page). Used
   *  by the agent-cortex strip shown in CrewView. */
  readOnly?: boolean;
}

interface Snapshot {
  config:     unknown;
  context:    AddonContext;
  outputType: OutputType;
  excludedCrewIds: ID[];
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function AddonModal({ open, onClose, agentId, crewId, instance, readOnly = false }: Props) {
  const { saveCrewVersion, saveAgentVersion, setAgentAddonExcludedCrews, doc } = useBuilder();
  const isListField = useIsListField();
  const muts = useAddonMutations(agentId, crewId);
  const isAgentScope = crewId === null;
  const agent = doc.agents.find(a => a.id === agentId);
  const confirm = useConfirm();
  const [settings] = useBuilderSettings();
  const [repoOpen, setRepoOpen] = useState(false);
  // Filter editor lives in its own focused modal — see the comment on
  // the launcher button below for why we don't inline the section.
  const [filterOpen, setFilterOpen] = useState(false);
  // Move-to-another-lane/crew modal (footer "Move…" button).
  const [moveOpen, setMoveOpen] = useState(false);
  // For Field Reasoner cascade-delete — the linked field is owned by
  // this addon, so removing the addon also removes the field. Pulled
  // unconditionally; the helpers no-op when the plugin isn't a
  // reasoner. Uses '' as a sentinel crewId for agent-scope so
  // useCrewFields still resolves the agent field pool.
  const { allFields, removeField } = useCrewFields(agentId, crewId ?? '');

  const persistVersion = () => {
    if (isAgentScope) saveAgentVersion(agentId);
    else if (crewId)  saveCrewVersion(agentId, crewId);
  };
  // #1093: into the open PUBLISHED version only after the confirm window.
  // Cancel leaves the edits unsaved on screen (as with auto-save off).
  const guardPublished = usePublishedSaveGuard();
  const persistGuarded = async (changed = false) => {
    if (await guardPublished(agentId, [isAgentScope ? null : crewId], { changed })) persistVersion();
  };

  // Snapshot the editable slice on open. The ref pattern is used over
  // useState because the snapshot should never trigger a re-render —
  // it's compared against current values inside event handlers.
  const snapshotRef = useRef<{ instanceId: string; snap: Snapshot } | null>(null);
  if (open && instance && snapshotRef.current?.instanceId !== instance.instanceId) {
    snapshotRef.current = {
      instanceId: instance.instanceId,
      snap: {
        config:     structuredClone(instance.config),
        context:    structuredClone(instance.context),
        outputType: instance.outputType,
        excludedCrewIds: [...(instance.excludedCrewIds ?? [])],
      },
    };
  }
  // Drop the snapshot when the modal closes so the next open captures
  // a fresh one from whatever the addon looks like then.
  useEffect(() => {
    if (!open) snapshotRef.current = null;
  }, [open]);

  if (!instance) return null;
  const desc = getPlugin(instance.pluginId);
  if (!desc) {
    return (
      <Modal open={open} onClose={onClose} title={`Unknown plugin: ${instance.pluginId}`}>
        <p>This addon references a plugin that's not registered.</p>
      </Modal>
    );
  }

  const Config = desc.ConfigComponent;

  const isDirty = (): boolean => {
    const s = snapshotRef.current?.snap;
    if (!s) return false;
    return !deepEqual(s.config,     instance.config)
        || !deepEqual(s.context,    instance.context)
        ||  s.outputType !== instance.outputType
        || !deepEqual(s.excludedCrewIds, instance.excludedCrewIds ?? []);
  };

  const handleRemove = async () => {
    if (readOnly) return;
    // Field Reasoner cascade — the linked FieldDef is owned by this
    // addon, so deleting the addon also deletes the field.
    const isReasoner = instance.pluginId === FIELD_REASONER_PLUGIN_ID;
    const linkedFieldId = isReasoner
      ? ((instance.config as { extractsFields?: ID[] }).extractsFields ?? [])[0]
      : undefined;
    const linkedField = linkedFieldId
      ? allFields.find(cf => cf.field.id === linkedFieldId)
      : null;

    const ok = await confirm({
      title: linkedField
        ? `Delete "${linkedField.field.name}"?`
        : `Remove ${desc.name}?`,
      message: linkedField
        ? `This removes the Field Reasoner AND the field declaration it owns. Dynamic Context cases or prompts referencing "${linkedField.field.name}" will stop resolving.`
        : isAgentScope
          ? 'This removes the addon from the agent cortex. You can re-add it any time.'
          : 'This removes the addon from this crew. You can re-add it any time.',
      confirmLabel: linkedField ? 'Delete' : 'Remove',
      danger: true,
    });
    if (ok) {
      muts.remove(instance.instanceId);
      if (linkedField) {
        removeField(linkedField.scope, linkedField.ownerCrewId, linkedField.field.id);
      }
      onClose();
      if (settings.autoSave) void persistGuarded(true);
    }
  };

  const handleDone = () => {
    if (readOnly) { onClose(); return; }
    snapshotRef.current = null;
    onClose();
    if (settings.autoSave) void persistGuarded();
  };

  const handleCancel = async () => {
    if (readOnly) { onClose(); return; }
    if (isDirty()) {
      const ok = await confirm({
        title:        'Discard changes?',
        message:      'Your edits to this addon will be lost.',
        confirmLabel: 'Discard',
        danger:       true,
      });
      if (!ok) return;
    }
    const s = snapshotRef.current?.snap;
    if (s) {
      muts.updateConfig(instance.instanceId, s.config);
      muts.updateContext(instance.instanceId, s.context);
      muts.setOutputType(instance.instanceId, s.outputType);
      if (isAgentScope) setAgentAddonExcludedCrews(agentId, instance.instanceId, s.excludedCrewIds);
    }
    snapshotRef.current = null;
    onClose();
  };

  return (
    <>
      <Modal
        open={open}
        onClose={handleCancel}
        width={instance.pluginId === 'rules' ? 860 : 720}
        title={
          <>
            <span className={styles.titleIcon}>{desc.icon}</span>
            {desc.name}
          </>
        }
        badge={readOnly ? 'read-only · agent cortex' : instance.lane}
        footer={
          readOnly ? (
            <>
              {agent && (
                <Link
                  to={`/${agent.slug}/builder`}
                  onClick={onClose}
                  className={styles.secondaryBtn}
                  title="Open the agent page to edit the agent cortex"
                >
                  Edit at agent level ↗
                </Link>
              )}
              <span className={styles.spacer} />
              <button type="button" className={styles.primaryBtn} onClick={onClose}>
                Close
              </button>
            </>
          ) : (
            <>
              {/* Footer grammar: [destructive] | [addon utilities] … [dismiss].
                  Remove stands alone behind a divider so it can't be
                  fat-fingered from the utility cluster; ON / Move / Repo
                  are "manage this addon" utilities grouped together;
                  the right edge is exit-only (Cancel + primary Done). */}
              <button type="button" className={styles.dangerBtn} onClick={handleRemove}>
                Remove
              </button>
              <span className={styles.footerDivider} aria-hidden />
              {/* Enable / disable toggle — track-style switch matching
                  the chip-corner affordance, so authors can flip the
                  addon off without closing the modal first. Same
                  `setEnabled` mutator; disabled addons are skipped by
                  the engine. */}
              <button
                type="button"
                aria-pressed={instance.enabled !== false}
                className={`${styles.enableSwitch} ${instance.enabled === false ? styles.enableSwitchOff : styles.enableSwitchOn}`}
                onClick={e => {
                  muts.setEnabled(instance.instanceId, instance.enabled === false);
                  (e.currentTarget as HTMLElement).blur();
                }}
                title={instance.enabled === false
                  ? 'Disabled — click to enable'
                  : 'Enabled — click to disable (useful for testing)'}
              >
                <span className={styles.enableSwitchThumb} />
                <span className={styles.enableSwitchLabel}>
                  {instance.enabled === false ? 'OFF' : 'ON'}
                </span>
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setMoveOpen(true)}
                title="Move or duplicate this addon to another lane or crew"
              >
                Move / Copy…
              </button>
              {/* Repo button — shown when this addon's config has a
                  prompt the user could browse / save. Transition
                  Router has none → hidden. */}
              {typeof (instance.config as { prompt?: unknown })?.prompt === 'string' && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={() => setRepoOpen(true)}
                  title="Browse the prompt repo or save the current prompt"
                >
                  📚 Repo
                </button>
              )}
              <span className={styles.spacer} />
              <button type="button" className={styles.secondaryBtn} onClick={handleCancel}>
                Cancel
              </button>
              <button type="button" className={styles.primaryBtn} onClick={handleDone}>
                Done
              </button>
            </>
          )
        }
      >
        <fieldset
          disabled={readOnly}
          style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
        >
          <div className={styles.body}>
            {readOnly && (
              <div className={styles.readOnlyBanner}>
                This addon runs from the <strong>agent cortex</strong> before
                every crew. To edit it, open the agent page.
              </div>
            )}

            {/* Filter launcher — small button at the top so the form
                below stays focused on "what this addon does". The
                filter governs WHEN it runs (gate against the brain
                blob), which is a different concern from the plugin's
                config. Opening it in its own modal keeps both
                surfaces uncluttered. Same launcher exists on the
                chain chip so the author can reach it from there too.
                The button shows a one-line summary of the active
                filter (or "No filter…") so the author can read the
                gate at a glance without opening the editor. */}
            {(() => {
              const filter = instance.context?.filter;
              const hasFilter = !!filter && Array.isArray(filter.conditions) && filter.conditions.length > 0;
              return (
                <div className={styles.filterLauncherRow}>
                  <button
                    type="button"
                    className={`${styles.filterLauncher} ${hasFilter ? styles.filterLauncherActive : ''}`}
                    onClick={() => setFilterOpen(true)}
                    title={filterTooltip(filter, isListField)}
                  >
                    <span aria-hidden className={styles.filterLauncherIcon}>▽</span>
                    <span className={styles.filterLauncherText}>
                      {filterShortSummary(filter, isListField)}
                    </span>
                    <span className={styles.filterLauncherEdit}>{hasFilter ? 'Edit' : 'Add'}</span>
                  </button>
                </div>
              );
            })()}

            {/* Crew scope (#857) — agent-cortex addons only, since those
                are the ones that run before EVERY crew. One chip per crew,
                ✓ runs / ✗ switched off; all ✓ by default. Stored as the
                excluded list, so a crew added later is included without
                anyone having to remember to tick it. */}
            {isAgentScope && agent && agent.crews.length > 0 && (() => {
              const excluded = new Set(instance.excludedCrewIds ?? []);
              const offCount = agent.crews.filter(c => excluded.has(c.id)).length;
              const toggle = (crewIdToFlip: ID) => {
                const next = new Set(excluded);
                if (next.has(crewIdToFlip)) next.delete(crewIdToFlip); else next.add(crewIdToFlip);
                // Keep only ids of crews that exist — tidies stale ids from
                // deleted crews the next time anyone edits the list.
                setAgentAddonExcludedCrews(
                  agentId, instance.instanceId,
                  agent.crews.map(c => c.id).filter(id => next.has(id)),
                );
              };
              return (
                <div className={styles.crewScope}>
                  <span className={styles.crewScopeLabel}>
                    Runs in
                    <span className={styles.crewScopeCount}>
                      {offCount === 0 ? 'all crews' : `${agent.crews.length - offCount} of ${agent.crews.length} crews`}
                    </span>
                  </span>
                  <div className={styles.crewScopeChips}>
                    {agent.crews.map(c => {
                      const on = !excluded.has(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={on}
                          className={`${styles.crewChip} ${on ? styles.crewChipOn : styles.crewChipOff}`}
                          onClick={() => toggle(c.id)}
                          title={on
                            ? `Runs in "${c.name}" — click to switch it off there`
                            : `Switched off in "${c.name}" — click to run it there`}
                        >
                          <span aria-hidden className={styles.crewChipMark}>{on ? '✓' : '✕'}</span>
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <Config
              config={instance.config}
              instance={instance}
              agentId={agentId}
              crewId={crewId ?? ''}
              onChange={next => muts.updateConfig(instance.instanceId, next)}
            />

            {/* Trigger config — only meaningful for offline-lane
                addons (the lane that fires per event, not per turn).
                Rendered ABOVE history so "when does this run?" reads
                before "what does it see when it runs?". */}
            {instance.lane === 'offline' && (
              <AddonTriggerSection
                agentId={agentId}
                crewId={crewId}
                instance={instance}
              />
            )}

            {!desc.hideStandardSections?.context && (
              <AddonContextSection
                agentId={agentId}
                crewId={crewId}
                instance={instance}
              />
            )}


            {!desc.hideStandardSections?.output && (
              <AddonOutputSection
                agentId={agentId}
                crewId={crewId}
                instance={instance}
              />
            )}
          </div>
        </fieldset>
      </Modal>

      <PromptRepoModal
        open={repoOpen}
        onClose={() => setRepoOpen(false)}
        pluginId={instance.pluginId}
        pluginLabel={desc.name}
        currentPrompt={(instance.config as { prompt?: string })?.prompt ?? ''}
        onPick={prompt => {
          // Replace the addon's prompt with the picked one. Same
          // mutation path the inner ConfigComponent uses, so the
          // snapshot/discard machinery in AddonModal stays consistent.
          muts.updateConfig(instance.instanceId, {
            ...(instance.config as object),
            prompt,
          });
        }}
      />

      <FilterModal
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        agentId={agentId}
        crewId={crewId}
        instance={instance}
      />

      <MoveAddonModal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        agentId={agentId}
        fromCrewId={crewId}
        instance={instance}
        onMoved={() => {
          // The addon left this container — drop the snapshot (a
          // Cancel-restore would write into the old home) and close
          // both modals. It's now at the end of the destination chain.
          snapshotRef.current = null;
          setMoveOpen(false);
          onClose();
        }}
        onDuplicated={() => {
          // Original untouched — just close the picker; the copy sits
          // at the end of the destination chain.
          setMoveOpen(false);
        }}
      />
    </>
  );
}
