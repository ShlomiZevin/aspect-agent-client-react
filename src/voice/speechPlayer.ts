/**
 * The one player for spoken answers (board #1072). One answer plays at a
 * time on the page: pressing Listen on another answer stops the first.
 *
 * The server sends the answer as mp3 pieces over SSE, in order, the first as
 * soon as its sentence is ready ({ type:'audio', seq, mime, data } … { type:'done' }).
 * Each piece is decoded and scheduled right after the previous one on one
 * AudioContext, so the voice starts while later pieces are still coming.
 * The AudioContext is made on the click itself (browsers allow sound only
 * after a gesture; iPhone also needs `audioSession` for the silent switch).
 */
import { useSyncExternalStore } from 'react';
import { VoiceError, type VoiceProblem } from './voiceApi';

export type SpeechPhase = 'idle' | 'loading' | 'playing';

export interface SpeechState {
  /** Which answer this is about (the caller's key), or null. */
  key: string | null;
  phase: SpeechPhase;
  /** AudioContext time when the first piece started (for the elapsed clock). */
  startedAt: number | null;
  /** The last attempt for `key` failed: why. Cleared on the next play. */
  problem: VoiceProblem | null;
}

let state: SpeechState = { key: null, phase: 'idle', startedAt: null, problem: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<SpeechState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };

let ctx: AudioContext | null = null;
let run = 0;                       // the current playback's id; an old one stops touching state
let abort: AbortController | null = null;
const sources = new Set<AudioBufferSourceNode>();

function context(): AudioContext {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) nav.audioSession.type = 'playback';
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function bytes(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Stop whatever is playing. */
export function stopSpeech(): void {
  run++;
  abort?.abort();
  abort = null;
  for (const s of sources) { try { s.stop(); } catch { /* already stopped */ } }
  sources.clear();
  set({ key: null, phase: 'idle', startedAt: null, problem: null });
}

/**
 * Play the answer `key`; `open` starts the server's SSE (it gets the abort signal).
 * Call it from the click handler (it makes the AudioContext there).
 */
export async function playSpeech(key: string, open: (signal: AbortSignal) => Promise<Response>): Promise<void> {
  stopSpeech();
  const me = run;
  const ac = context();
  const ctrl = new AbortController();
  abort = ctrl;
  set({ key, phase: 'loading', startedAt: null, problem: null });

  let nextAt = 0;          // when the next piece starts (AudioContext time)
  let pending = 0;         // pieces decoding
  let ended = false;       // the stream said done
  let played = 0;
  const finishIfDone = () => {
    if (me !== run) return;
    if (ended && pending === 0 && sources.size === 0) {
      set(played ? { key: null, phase: 'idle', startedAt: null } : { phase: 'idle', startedAt: null, problem: 'failed' });
      abort = null;
    }
  };
  const piece = (b64: string) => {
    pending++;
    ac.decodeAudioData(bytes(b64)).then(buffer => {
      pending--;
      if (me !== run) return;
      const src = ac.createBufferSource();
      src.buffer = buffer;
      src.connect(ac.destination);
      const at = Math.max(ac.currentTime + 0.03, nextAt);
      nextAt = at + buffer.duration;
      sources.add(src);
      src.onended = () => { sources.delete(src); finishIfDone(); };
      src.start(at);
      played++;
      if (state.phase !== 'playing') set({ phase: 'playing', startedAt: at });
    }, () => { pending--; finishIfDone(); });
  };

  try {
    const res = await open(ctrl.signal);
    if (!res.body) throw new VoiceError('failed', 'no stream');
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (me !== run) { void reader.cancel(); return; }
      buf += dec.decode(value, { stream: true });
      let cut;
      while ((cut = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        const line = block.split('\n').find(l => l.startsWith('data: '));
        if (!line) continue;
        let ev: { type?: string; data?: string };
        try { ev = JSON.parse(line.slice(6)); } catch { continue; }
        if (ev.type === 'audio' && ev.data) piece(ev.data);
      }
    }
    ended = true;
    finishIfDone();
  } catch (err) {
    if (me !== run) return;
    abort = null;
    for (const s of sources) { try { s.stop(); } catch { /* stopped */ } }
    sources.clear();
    set({ phase: 'idle', startedAt: null, problem: err instanceof VoiceError ? err.problem : 'failed' });
  }
}

/** Seconds played so far of the current answer. */
export function speechElapsed(): number {
  return ctx && state.startedAt !== null ? Math.max(0, ctx.currentTime - state.startedAt) : 0;
}

function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

/** The player's state as seen by one answer: idle unless it is about `key`. */
export function useSpeech(key: string): SpeechState {
  const s = useSyncExternalStore(subscribe, () => state);
  return s.key === key ? s : { key, phase: 'idle', startedAt: null, problem: null };
}
