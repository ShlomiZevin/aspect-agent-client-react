/**
 * Summarizer — config screen.
 *
 *   1. Name — the card label (empty → the plugin name).
 *   2. Domain — the slot it writes: `{{summary:DOMAIN}}` and the
 *      `since_summarizer` history pointer. Same Name / Domain split as
 *      the Thinker and the KB Retriever (task #1080); renaming it
 *      cascades through `useSlotRenameCascade(agentId, 'summarizer')`.
 *   3. Model — the LLM that produces the synthesis.
 *   4. Prompt — the synthesis instructions. Mention-aware.
 *
 * A summarizer made before #1080 has no `domain`: its name is its slot
 * (`summarySlot`). The Domain line shows that slot, and the first Name
 * edit pins `domain` to it, so changing the label never moves the slot.
 *
 * The trigger (every_n_messages / on_transition) is configured in the
 * standard AddonContextSection — same place every other offline addon
 * configures its "When". History (what slice this summarizer reads)
 * also lives in AddonContextSection. Keeping plugin-specific config
 * to the minimum means new offline-addon types don't have to learn
 * new patterns — they just declare their config + reuse the shared
 * sections.
 */

import { useState } from 'react';
import { ModelPicker } from '../../components/ModelPicker/ModelPicker';
import { MentionTextarea } from '../../components/MentionTextarea/MentionTextarea';
import { useMentionOptions } from '../../components/MentionTextarea/useMentionOptions';
import { InlineField } from '../../components/AddonModal/InlineField';
import { SnippetsUsedFooter } from '../../components/Snippets/SnippetsUsedFooter';
import { useSnippetCreator } from '../../components/Snippets/SnippetCreator';
import { PromptPreviewToggle } from '../../components/PromptPreview/PromptPreviewToggle';
import { PromptPreviewView } from '../../components/PromptPreview/PromptPreviewView';
import { useSlotRenameCascade } from '../../state/useSlotRenameCascade';
import type { PluginConfigProps } from '../../registry/plugins';
import type { SummarizerConfig } from '../../types';
import { summarySlot } from './summarySlot';
import styles from './SummarizerConfig.module.css';

export function SummarizerConfigComponent({
  config,
  onChange,
  instance,
  agentId,
  crewId,
}: PluginConfigProps<SummarizerConfig>) {
  const patch = (next: Partial<SummarizerConfig>) => onChange({ ...config, ...next });
  const openCreateSnippet = useSnippetCreator();
  const mentionOptions = useMentionOptions(agentId, {
    onCreateSnippet: () => openCreateSnippet(agentId),
  });
  const [expanded, setExpanded] = useState(false);
  // Renaming the Domain rewrites {{summary:OLD}} and every
  // since_summarizer pointer once, on blur.
  const domainRename = useSlotRenameCascade(agentId, 'summarizer');
  const slot = summarySlot(config);
  const hasDomain = !!(config.domain ?? '').trim();

  // The label is free. On a summarizer without a domain (made before
  // #1080) the name is still the slot, so the first label edit pins the
  // domain to the current slot — tokens keep pointing at the same place.
  const setName = (name: string) =>
    patch(hasDomain ? { name } : { name, domain: slot });

  return (
    <div className={styles.wrap}>
      <InlineField label="Name" hint="Shown on the chain card. Leave empty to use the plugin name.">
        <input
          className={styles.input}
          type="text"
          value={config.name ?? ''}
          onChange={e => setName(e.target.value)}
          placeholder="e.g. Conversation recap (optional)"
        />
      </InlineField>

      <InlineField
        label="Domain"
        hint={`The brain slot this summarizer writes. Read it downstream with {{summary:${slot}}}, or as the "since this summarizer" history mode.`}
      >
        <input
          className={styles.input}
          type="text"
          value={config.domain ?? slot}
          onChange={e => patch({ domain: e.target.value })}
          {...domainRename}
          placeholder={summarySlot({ name: config.name })}
          spellCheck={false}
        />
      </InlineField>

      <InlineField label="Model" hint="LLM that produces the synthesis. Cheap models work well — the prompt is the strategy.">
        <ModelPicker
          value={config.model}
          onChange={model => patch({ model })}
          outputLimit={config.maxOutputTokens}
          onOutputLimitChange={maxOutputTokens => patch({ maxOutputTokens })}
        />
      </InlineField>

      <section className={styles.promptSection}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <label className={styles.promptLabel}>Synthesis prompt</label>
          <PromptPreviewToggle expanded={expanded} onToggle={setExpanded} />
        </div>
        <p className={styles.promptHint}>
          Tell the LLM how to distil the conversation. Reference
          memory with <code>@</code>, parameters with <code>#</code>,
          persona with <code>^</code>. The LLM should return
          <code>{' { "text": "<synthesis>" } '}</code> — the engine
          writes <code>text</code> to <code>brain.summary[{slot}]</code>
          and records the message-id watermark for the
          <code>{' since_summarizer '}</code> mode.
        </p>
        {expanded ? (
          <PromptPreviewView instance={instance} config={config} agentId={agentId} crewId={crewId}
            rows={14} storageKey={`addon:${instance.instanceId}:prompt`} />
        ) : (
          <MentionTextarea
            value={config.prompt}
            onChange={prompt => patch({ prompt })}
            options={mentionOptions}
            placeholder="Summarise the conversation so far in 6–12 lines. Output JSON: { text: '...' }. Type @ memory · # parameters · ^ persona · + snippets · / for all."
            rows={14}
            storageKey={`addon:${instance.instanceId}:prompt`}
          />
        )}
        <SnippetsUsedFooter agentId={agentId} text={config.prompt} />
      </section>
    </div>
  );
}
