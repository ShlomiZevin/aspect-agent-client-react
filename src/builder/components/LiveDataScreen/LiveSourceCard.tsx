/**
 * LiveSourceCard — one live source, drawn as the Builder's addon chip
 * (same top bar, same hover-reveal ON / always-visible OFF switch as
 * TriggerCard), a little wider because a source has runtime state worth
 * a glance: its status, when it last wrote, and whether something was
 * cut or failed.
 *
 * Every line is always drawn (empty when there is nothing to say), so a
 * run finishing never changes the card's height.
 */

import { useState } from 'react';
import type { LiveSource } from '../../types';
import { STATUS_LABEL, STATUS_TIP, STATUS_TONE, failedInputs, relative, sourceStatus } from './liveFormat';
import trg from '../TriggersScreen/TriggersScreen.module.css';
import styles from './LiveDataScreen.module.css';

interface Props {
  source: LiveSource;
  color: string;
  selected: boolean;
  onSelect: () => void;
  onToggle: () => void;
}

export function LiveSourceCard({ source, color, selected, onSelect, onToggle }: Props) {
  const on = source.enabled;
  const status = sourceStatus(source);
  const failed = failedInputs(source);

  const cls = [trg.card, styles.card, on ? '' : trg.cardDisabled, selected ? styles.cardSelected : '']
    .filter(Boolean).join(' ');

  return (
    <div
      className={cls}
      style={{ ['--card-color' as string]: color }}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
    >
      <button
        type="button"
        className={on ? trg.enableSwitchOn : trg.enableSwitchOff}
        onClick={e => { e.stopPropagation(); onToggle(); }}
        title={on ? 'Stop running on its schedule' : 'Run on its schedule'}
      >
        <span className={trg.enableSwitchThumb} />
        <span className={trg.enableSwitchLabel}>{on ? 'ON' : 'OFF'}</span>
      </button>

      <span className={trg.cardIcon}>{source.icon}</span>
      <span className={`${trg.cardName} ${styles.cardName}`} dir="auto">{source.name}</span>
      <TokenChip token={source.token} />
      <span className={`${trg.cardSub} ${styles.cardSub}`}>{source.typeName}</span>
      <span className={`${trg.cardSub} ${styles.cardSub}`} title={source.scheduleText}>
        {source.scheduleText.replace(/ \(.*\)$/, '')}
      </span>
      <span className={styles.cardStatus}>
        {status
          ? <span className={`${trg.pill} ${trg[STATUS_TONE[status]]}`} title={STATUS_TIP[status]}>{STATUS_LABEL[status]}</span>
          : <span className={`${trg.pill} ${trg.pillMuted}`} title="It has not run yet">Not run</span>}
        <span className={styles.cardWhen} title={source.contentAt ? `Text written ${new Date(source.contentAt).toLocaleString()}` : 'No text yet'}>
          {source.contentAt ? `text ${relative(source.contentAt)}` : 'no text yet'}
        </span>
        {source.truncated && (
          <span className={`${trg.pill} ${trg.pillWarn}`}
            title={`The text was cut from ${source.truncated.from.toLocaleString('en-US')} to ${source.truncated.to.toLocaleString('en-US')} characters`}>
            cut
          </span>
        )}
        {failed.length > 0 && (
          <span className={`${trg.pill} ${trg.pillBad}`}
            title={failed.map(f => `${f.name}: ${f.error || 'failed'}`).join('\n')}>
            ✕ {failed.length}
          </span>
        )}
      </span>
    </div>
  );
}

/** `{{live:KEY}}` — click copies it. Same text before and after, so the
 *  card never changes width; only the colour says "copied". */
export function TokenChip({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={copied ? `${styles.token} ${styles.tokenCopied}` : styles.token}
      title={copied ? 'Copied' : 'Copy — paste it into a prompt to give the agent this text'}
      onClick={e => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(token).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }).catch(() => { /* clipboard blocked — the token is visible to copy by hand */ });
      }}
    >
      {token}
    </button>
  );
}
