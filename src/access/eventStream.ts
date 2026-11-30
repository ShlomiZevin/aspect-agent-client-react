/**
 * A long-lived server-sent event stream read with `fetch`, so it can carry
 * who is asking (the browser's EventSource sends no headers). Reconnects with
 * a growing pause; a stream the server refuses for good (404: the conversation
 * or account is gone) is not asked for again.
 */

import { apiFetch } from './apiFetch';

interface Options {
  onMessage: (data: string) => void;
}

/** Opens the stream; returns the function that closes it. */
export function openEventStream(url: string, { onMessage }: Options): () => void {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let backoffMs = 2000;

  const read = async () => {
    const res = await apiFetch(url, { headers: { Accept: 'text/event-stream' }, signal: ctl.signal, cache: 'no-store' });
    if (res.status === 404 || res.status === 401 || res.status === 403) return 'stop';
    if (!res.ok || !res.body) return 'again';
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return 'again';
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let cut: number;
      while ((cut = buffer.indexOf('\n\n')) !== -1) {
        const data = buffer.slice(0, cut).split('\n')
          .filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
        buffer = buffer.slice(cut + 2);
        if (data) { backoffMs = 2000; onMessage(data); }
      }
    }
  };

  const connect = () => {
    read().catch(() => 'again').then(next => {
      if (ctl.signal.aborted || next === 'stop') return;
      timer = setTimeout(connect, backoffMs);
      backoffMs = Math.min(backoffMs * 2, 60000);
    });
  };
  connect();

  return () => {
    ctl.abort();
    if (timer) clearTimeout(timer);
  };
}
