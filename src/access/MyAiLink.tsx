/**
 * "My AI link" — the one thing a person gives their AI assistant so it can
 * work on Lybi in their name. Lives in "Work with your AI" (Builder) and
 * behind the "My AI link" button on the agents page.
 *
 * Three things, in the order they are needed: the link and Copy; what to send
 * a new chat; what to send a chat that is already open with the old address.
 */

import { useCallback, useEffect, useState } from 'react';
import { GoogleButton } from './GoogleButton';
import { getMyLink, makeMyLink, newChatText, openChatText, replaceMyLink, type MyLink } from './myLink';
import { useAccess } from './useAccess';
import styles from './MyAiLink.module.css';

function ago(iso: string | null | undefined): string {
  if (!iso) return 'not used yet';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 2) return 'used just now';
  if (min < 60) return `used ${min} minutes ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `used ${h} ${h === 1 ? 'hour' : 'hours'} ago`;
  const d = Math.round(h / 24);
  return `used ${d} ${d === 1 ? 'day' : 'days'} ago`;
}

function CopyButton({ text, label, primary = false }: { text: string; label: string; primary?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      window.setTimeout(() => setDone(false), 1800);
    } catch { /* clipboard blocked; the text is selectable */ }
  };
  return (
    <button type="button" className={primary ? styles.copyMain : styles.copy} onClick={copy} disabled={!text}>
      {/* Both words are always there, so the button never changes its width. */}
      <span className={done ? styles.hidden : undefined}>{label}</span>
      <span className={done ? styles.over : styles.hiddenOver}>Copied</span>
    </button>
  );
}

export function MyAiLink() {
  const { me } = useAccess();
  const [data, setData] = useState<MyLink | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getMyLink()
    .then(have => (have.link ? have : makeMyLink()))
    .then(got => { setData(got); setError(null); })
    .catch(err => setError(err instanceof Error ? err.message : String(err))), []);
  useEffect(() => { if (me) void load(); }, [me, load]);

  const replace = async () => {
    setBusy(true);
    setError(null);
    try { setData(await replaceMyLink()); setAsking(false); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    setBusy(false);
  };

  if (!me) {
    return (
      <section className={styles.box} data-testid="my-ai-link">
        <h3 className={styles.title}>My AI link</h3>
        <p className={styles.lead}>Sign in to get your own link for ChatGPT, Claude or any other AI.</p>
        <GoogleButton />
      </section>
    );
  }

  const link = data?.link ?? '';
  return (
    <section className={styles.box} data-testid="my-ai-link">
      <h3 className={styles.title}>My AI link</h3>
      <p className={styles.lead}>
        Give it to ChatGPT, Claude, Codex or any other AI. It can then read your agents and conversations
        and change agents, in your name.
      </p>

      <div className={styles.linkRow}>
        <code className={styles.link} title={link}>{link || 'Getting your link…'}</code>
        <CopyButton text={link} label="Copy link" primary />
      </div>
      <p className={styles.yours}>
        <b>It is yours. Don’t share it.</b> Whoever has it acts as you ({me.email}).
      </p>

      <ol className={styles.steps}>
        <li>
          <div className={styles.stepText}>
            <b>Starting a new chat?</b>
            <span>Paste this as your first message.</span>
          </div>
          <CopyButton text={link ? newChatText(link) : ''} label="Copy message" />
        </li>
        <li>
          <div className={styles.stepText}>
            <b>Already in the middle of a chat?</b>
            <span>It still has the old address. Paste this so it moves to your link and goes on.</span>
          </div>
          <CopyButton text={link ? openChatText(link) : ''} label="Copy message" />
        </li>
      </ol>

      {/* One line, always here: the state, the question or the error, in place. */}
      <div className={styles.foot} role="status">
        {error ? (
          <>
            <span className={styles.error}>{error}</span>
            <button type="button" className={styles.text} onClick={() => void load()}>Try again</button>
          </>
        ) : asking ? (
          <>
            <span>Make a new link? The old one stops working at once, in every chat.</span>
            <button type="button" className={styles.text} onClick={() => void replace()} disabled={busy}>Yes, new link</button>
            <button type="button" className={styles.text} onClick={() => setAsking(false)} disabled={busy}>Keep this one</button>
          </>
        ) : (
          <>
            <span>{data ? `Your link: ${ago(data.lastUsedAt)}.` : ' '}</span>
            <button type="button" className={styles.text} onClick={() => setAsking(true)} disabled={!link}>
              Someone else saw it? Get a new link
            </button>
          </>
        )}
      </div>
    </section>
  );
}
