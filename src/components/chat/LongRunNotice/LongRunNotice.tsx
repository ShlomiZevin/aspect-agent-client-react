import { useEffect, useState } from 'react';
import styles from './LongRunNotice.module.css';
import { useLanguage } from '../../../context/LanguageContext';
import type { ThinkingStep } from '../../../types';

// The server marks a long run (a heavy data question given the long time
// limit) with a processing step whose metadata carries longRun: true. The
// thinking panel alone was too easy to miss and is hidden for outside users,
// so this notice stands where the answer will appear, until the answer starts.
// While other heavy questions run, the question waits in line first: those
// steps add queued: true and how many are ahead.
interface LongRunMetadata {
  longRun: true;
  queued?: boolean;
  ahead?: number;
  limitSeconds?: number;
  elapsedMs?: number | null;
}

function findLongRun(steps: ThinkingStep[]): LongRunMetadata | null {
  for (let i = steps.length - 1; i >= 0; i--) {
    const metadata = steps[i].metadata as Partial<LongRunMetadata> | undefined;
    if (metadata?.longRun === true) return metadata as LongRunMetadata;
  }
  return null;
}

interface LongRunNoticeProps {
  steps: ThinkingStep[];
}

export function LongRunNotice({ steps }: LongRunNoticeProps) {
  const { t } = useLanguage();
  const longRun = findLongRun(steps);
  // When the latest long-run step arrived: its elapsedMs is the turn's age at
  // that moment, so the clock counts from the question across every step.
  const [receivedAt, setReceivedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!longRun) {
      setReceivedAt(null);
      return;
    }
    setReceivedAt(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [longRun]);

  if (!longRun || receivedAt == null) return null;

  const sinceReceived = Math.max(0, now - receivedAt);
  const elapsedSeconds = Math.floor(((longRun.elapsedMs ?? 0) + sinceReceived) / 1000);
  const elapsed = t('longRun.elapsed').replace('{n}', String(elapsedSeconds));
  const queued = longRun.queued === true;
  // The bar fills over the run's own limit, from the moment the run started.
  const limitMs = (longRun.limitSeconds ?? 75) * 1000;
  const progress = Math.min(0.95, sinceReceived / limitMs);

  return (
    <div className={styles.notice} role="status" aria-live="polite">
      <svg className={styles.icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M6 2h12M6 22h12M7 2v4l5 6-5 6v4M17 2v4l-5 6 5 6v4" />
      </svg>
      <div className={styles.body}>
        <div className={styles.title}>{t(queued ? 'longRun.queuedTitle' : 'longRun.title')}</div>
        <div className={styles.elapsed}>
          {queued
            ? `${t('longRun.queuedAhead').replace('{n}', String(longRun.ahead ?? 1))} · ${elapsed}`
            : elapsed}
        </div>
        <div className={styles.track}>
          {queued
            ? <div className={styles.waiting} />
            : <div className={styles.fill} style={{ width: `${Math.round(progress * 100)}%` }} />}
        </div>
      </div>
    </div>
  );
}
