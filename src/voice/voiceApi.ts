/**
 * Voice in an agent's chats (board #1072) — the calls. Not live voice.
 * Server: aspect-agent-server/builder/voice/route.js.
 *
 *   transcribeRecording   the microphone: a recording → its text
 *   openAnswerSpeech      "Listen": a saved answer read aloud (SSE of mp3 pieces)
 *   openVoiceTry          the Builder's "Try the voice" (staff only)
 */
import { apiFetch } from '../access/apiFetch';
import { API_BASE } from '../access/store';
import { publicLimitOf } from '../access/publicLimits';
import type { VoiceSettings } from '../builder/types';

const base = () => API_BASE.replace(/\/+$/, '');

/** Why a voice call did not work, in a word the chat can say something about. */
export type VoiceProblem = 'off' | 'limit' | 'too_long' | 'failed';

export class VoiceError extends Error {
  problem: VoiceProblem;
  constructor(problem: VoiceProblem, message: string) { super(message); this.name = 'VoiceError'; this.problem = problem; }
}

async function problemOf(res: Response): Promise<VoiceError> {
  if (publicLimitOf(res)) return new VoiceError('limit', 'Too many at once');
  const body = await res.json().catch(() => null) as { code?: string; error?: string } | null;
  if (res.status === 403 && body?.code === 'voice_off') return new VoiceError('off', body.error || 'off');
  if (res.status === 413) return new VoiceError('too_long', body?.error || 'too long');
  return new VoiceError('failed', body?.error || `${res.status}`);
}

/** The microphone: the recording → what was said. */
export async function transcribeRecording(agentSlug: string, audio: Blob): Promise<string> {
  const ext = /mp4|aac|m4a/.test(audio.type) ? 'mp4' : /ogg/.test(audio.type) ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('audio', audio, `recording.${ext}`);
  const res = await apiFetch(`${base()}/api/agents/${encodeURIComponent(agentSlug)}/voice/transcribe`, { method: 'POST', body: form });
  if (!res.ok) throw await problemOf(res);
  const { text } = await res.json() as { text?: string };
  return (text || '').trim();
}

/** "Listen" on an answer. `voice` = the Builder chat's screen setting (staff); a customer chat sends none. */
export async function openAnswerSpeech(args: {
  agentSlug: string;
  conversationId: number;
  messageId: number;
  ownerUserId: string;
  version?: 'published' | 'active';
  voice?: VoiceSettings;
  signal: AbortSignal;
}): Promise<Response> {
  const res = await apiFetch(
    `${base()}/api/agents/${encodeURIComponent(args.agentSlug)}/conversations/${args.conversationId}/messages/${args.messageId}/speech`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({
        ownerUserId: args.ownerUserId,
        ...(args.version ? { version: args.version } : {}),
        ...(args.voice ? { voice: args.voice } : {}),
      }),
      signal: args.signal,
    },
  );
  if (!res.ok) throw await problemOf(res);
  return res;
}

/** The Builder's "Try the voice": any text, in the voice on the screen. */
export async function openVoiceTry(args: { agentSlug: string; voice: VoiceSettings; text: string; signal: AbortSignal }): Promise<Response> {
  const res = await apiFetch(`${base()}/api/agents/${encodeURIComponent(args.agentSlug)}/voice/try`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ voice: args.voice, text: args.text }),
    signal: args.signal,
  });
  if (!res.ok) throw await problemOf(res);
  return res;
}
