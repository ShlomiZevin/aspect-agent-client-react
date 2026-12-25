/**
 * A user's personal link (#1067): the agent's customer chat at `/<slug>/go`
 * on this site — the same link Admin → Users copies — with the name and
 * phone the user signs in with. Shown when a user is added, and in the user
 * window of anyone who was added that way (`signsInAtGo`). Copying swaps the
 * button's words in place (no layout shift).
 */

import { useEffect, useRef, useState } from 'react';
import { IconCopy } from '../../icons';
import { COPY } from '../../copy';
import s from './PersonalLink.module.css';

/** The customer-chat link of one agent on this site. */
export const personalLinkOf = (agentSlug: string) => `${window.location.origin}/${encodeURIComponent(agentSlug)}/go`;

interface Props {
  agentSlug: string;
  name: string | null;
  phone: string | null;
  /** Not ready yet (the add-user window before adding): the same box, faded, nothing to copy. */
  disabled?: boolean;
}

export function PersonalLink({ agentSlug, name, phone, disabled = false }: Props) {
  const link = personalLinkOf(agentSlug);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Clipboard blocked: the link is selectable in the field.
      return;
    }
    setCopied(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`${s.box} ${disabled ? s.boxOff : ''}`} aria-disabled={disabled || undefined}>
      <div className={s.row}>
        <input className={s.link} dir="ltr" readOnly value={link} title={COPY.linkTitle} aria-label={COPY.fLink}
          disabled={disabled} onFocus={e => e.currentTarget.select()} />
        <button type="button" className={s.copy} onClick={copy} disabled={disabled}>
          <IconCopy size={13} />
          {/* Both words always laid out; only one shows — the button never resizes. */}
          <span className={s.words}>
            <span className={copied ? s.hidden : undefined}>{COPY.copyLink}</span>
            <span className={copied ? undefined : s.hidden} aria-live="polite">{COPY.linkCopied}</span>
          </span>
        </button>
      </div>
      <p className={s.signIn}>
        {COPY.signInWith}: <bdi className={s.strong}>{name || '—'}</bdi> · <bdi className={s.strong} dir="ltr">{phone || '—'}</bdi>
      </p>
    </div>
  );
}
