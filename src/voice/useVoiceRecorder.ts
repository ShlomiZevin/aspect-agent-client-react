/**
 * The microphone in a chat's message box (board #1072). Press → record;
 * press again → the recording is written out (speech to text, on the server)
 * and handed to `onText`, which sends it as the person's message — the same
 * send as a typed message (so the data protection check and everything after
 * it are unchanged). × cancels: nothing is sent. Anything that stops a
 * recording from being sent goes to `onProblem` (the chat shows it).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeRecording, VoiceError, type VoiceProblem } from './voiceApi';

export type RecorderPhase = 'idle' | 'recording' | 'sending';
export type RecorderProblem = VoiceProblem | 'denied' | 'unsupported' | 'empty';

/** A recording longer than this stops by itself and is sent. */
export const MAX_RECORDING_SECONDS = 120;

export function useVoiceRecorder({ agentSlug, onText, onProblem }: {
  agentSlug: string;
  onText: (text: string) => void;
  onProblem: (problem: RecorderProblem) => void;
}) {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [seconds, setSeconds] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const cancelled = useRef(false);
  const timer = useRef<number | null>(null);
  const onTextRef = useRef(onText);
  const onProblemRef = useRef(onProblem);
  useEffect(() => { onTextRef.current = onText; onProblemRef.current = onProblem; });
  const setProblem = (p: RecorderProblem) => onProblemRef.current(p);

  const release = () => {
    if (timer.current !== null) { window.clearInterval(timer.current); timer.current = null; }
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    recRef.current = null;
  };
  useEffect(() => () => { cancelled.current = true; try { recRef.current?.stop(); } catch { /* idle */ } release(); }, []);

  const stop = useCallback(() => {
    const r = recRef.current;
    if (r && r.state !== 'inactive') r.stop();
  }, []);

  const start = useCallback(async () => {
    if (phase !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setProblem('unsupported'); return; }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setProblem('denied');
      return;
    }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const r = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    chunks.current = [];
    cancelled.current = false;
    r.ondataavailable = e => { if (e.data.size > 0) chunks.current.push(e.data); };
    r.onstop = async () => {
      const blob = new Blob(chunks.current, { type: r.mimeType || mime || 'audio/webm' });
      release();
      if (cancelled.current) { setPhase('idle'); return; }
      if (blob.size === 0) { setPhase('idle'); setProblem('empty'); return; }
      setPhase('sending');
      try {
        const text = await transcribeRecording(agentSlug, blob);
        if (!text) setProblem('empty');
        else onTextRef.current(text);
      } catch (err) {
        setProblem(err instanceof VoiceError ? err.problem : 'failed');
      } finally {
        setPhase('idle');
      }
    };
    streamRef.current = stream;
    recRef.current = r;
    r.start();
    setSeconds(0);
    setPhase('recording');
    const began = Date.now();
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000);
      setSeconds(s);
      if (s >= MAX_RECORDING_SECONDS) stop();
    }, 250);
  }, [agentSlug, phase, stop]);

  const cancel = useCallback(() => {
    cancelled.current = true;
    stop();
  }, [stop]);

  return { phase, seconds, start, stop, cancel };
}

/** 0:07 */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
