/**
 * The two voice controls of an agent's chats (board #1072), shared by the
 * customer chat (live-chat/) and the Builder chat — one look, one behaviour.
 *
 *   ListenButton  on an answer: a labelled pill — ▶ "Listen" → ■ "Stop 0:07".
 *                 The Ido page's bare play icon was not understood; a word
 *                 next to the icon is (concept B, art-source/ui/voice-chat-1072).
 *   MicButton     in the message box: 🎤 → ● 0:08 ■ (press to send) ×.
 *
 * Both keep a fixed size in every state, so nothing on the page moves.
 * Colours come from `--voice-accent` (the page's accent; purple by default).
 */
import { useEffect, useState } from 'react';
import { playSpeech, speechElapsed, stopSpeech, useSpeech } from './speechPlayer';
import { clock, type RecorderPhase } from './useVoiceRecorder';
import styles from './VoiceControls.module.css';

export interface ListenLabels { listen: string; stop: string; loading: string; failed: string }

export function ListenButton({ speechKey, open, labels }: {
  /** One per answer, e.g. `${conversationId}:${messageId}`. */
  speechKey: string;
  open: (signal: AbortSignal) => Promise<Response>;
  labels: ListenLabels;
}) {
  const s = useSpeech(speechKey);
  const [, tick] = useState(0);
  useEffect(() => {
    if (s.phase !== 'playing') return;
    const id = window.setInterval(() => tick(n => n + 1), 250);
    return () => window.clearInterval(id);
  }, [s.phase]);

  const busy = s.phase !== 'idle';
  const label = s.phase === 'playing' ? `${labels.stop} ${clock(speechElapsed())}`
    : s.phase === 'loading' ? labels.loading
      : s.problem ? labels.failed : labels.listen;
  return (
    <button
      type="button"
      className={`${styles.ctl} ${styles.listen} ${busy ? styles.listenOn : ''} ${s.problem && !busy ? styles.listenFailed : ''}`}
      onClick={() => (busy ? stopSpeech() : void playSpeech(speechKey, open))}
      aria-pressed={busy}
      title={busy ? labels.stop : labels.listen}
    >
      <span className={styles.icon} aria-hidden>
        {s.phase === 'loading' ? <span className={styles.spinner} /> : busy ? <StopIcon /> : <PlayIcon />}
      </span>
      <span className={styles.label} dir="auto">{label}</span>
    </button>
  );
}

export interface MicLabels { record: string; stopSend: string; cancel: string; sending: string }

export function MicButton({ phase, seconds, disabled, labels, onStart, onStop, onCancel }: {
  phase: RecorderPhase;
  seconds: number;
  /** No new recording while the agent is answering. */
  disabled?: boolean;
  labels: MicLabels;
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
}) {
  return (
    <div className={styles.mic} data-phase={phase}>
      {phase === 'idle' && (
        <button type="button" className={`${styles.ctl} ${styles.micBtn}`} onClick={onStart} disabled={disabled} title={labels.record} aria-label={labels.record}>
          <MicIcon />
        </button>
      )}
      {phase === 'recording' && (
        <>
          <button type="button" className={`${styles.ctl} ${styles.micCancel}`} onClick={onCancel} title={labels.cancel} aria-label={labels.cancel}>×</button>
          <button type="button" className={`${styles.ctl} ${styles.micLive}`} onClick={onStop} title={labels.stopSend} aria-label={labels.stopSend}>
            <span className={styles.dot} aria-hidden />
            <span className={styles.time}>{clock(seconds)}</span>
            <SendIcon />
          </button>
        </>
      )}
      {phase === 'sending' && (
        <span className={styles.micSending} title={labels.sending} aria-label={labels.sending} role="status">
          <span className={styles.spinner} />
        </span>
      )}
    </div>
  );
}

function PlayIcon() {
  return <svg viewBox="0 0 24 24" width="12" height="12"><path d="M7 4.5v15l13-7.5z" fill="currentColor" /></svg>;
}
function StopIcon() {
  return <svg viewBox="0 0 24 24" width="11" height="11"><rect x="5" y="5" width="14" height="14" rx="2.5" fill="currentColor" /></svg>;
}
function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}
function SendIcon() {
  return <svg viewBox="0 0 24 24" width="13" height="13"><path d="M3 11.5 21 3l-8.5 18-2-7.5z" fill="currentColor" /></svg>;
}
