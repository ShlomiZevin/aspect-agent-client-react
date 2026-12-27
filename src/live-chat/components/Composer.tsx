import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Dict } from '../i18n';
import { EmojiPicker } from './EmojiPicker';

interface Props {
  t: Dict;
  value: string;
  busy: boolean;
  /** UI direction — drives placeholder alignment when the field is empty. */
  uiDir: 'rtl' | 'ltr';
  /** When true: Enter = newline, Ctrl/Cmd+Enter = send. */
  ctrlEnter: boolean;
  /** 'bottom' (default): the docked pill. 'card': Noa's centered welcome
   *  card — bordered, large prompt, a text Send pill and inline Ctrl+Enter. */
  variant?: 'bottom' | 'card';
  onChange: (v: string) => void;
  onSend: () => void;
  onToggleCtrlEnter: () => void;
  /** Bump to put the cursor in the box (e.g. "Edit the message" on a data
   *  protection notice, #986). Ignored on mount. */
  focusKey?: number;
  /** The microphone (#1072), when the agent has recording on — placed
   *  next to Send in both variants. */
  mic?: ReactNode;
}

export function Composer({ t, value, busy, uiDir, ctrlEnter, variant = 'bottom', onChange, onSend, onToggleCtrlEnter, focusKey = 0, mic }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Asked to focus (#986): the cursor goes to the END of the kept text.
  useEffect(() => {
    if (!focusKey || !ref.current) return;
    const el = ref.current;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [focusKey]);

  // The cursor lives in the text box (task #883). The box is never
  // switched off while the agent answers — that is what used to throw
  // the cursor out after every message — only SENDING is blocked. So the
  // next message can be typed while the reply is still coming in.
  //
  // On arrival (and when the welcome card hands over to the bottom bar
  // after the first message) the cursor is put in the box — on devices
  // with a real keyboard only, so a phone doesn't pop its keyboard open.
  useEffect(() => {
    const hasKeyboard = typeof window.matchMedia !== 'function' || window.matchMedia('(pointer: fine)').matches;
    if (hasKeyboard) ref.current?.focus({ preventScroll: true });
  }, []);

  // Back to one line once the message is sent; grown to fit when text is
  // put back from outside (a data protection block returns it, #986).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    if (value) el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value]);

  // Emoji button (#566): the chosen emoji goes in at the cursor (over a
  // selection, if any), and the cursor lands right after it. On a device
  // with a real keyboard the cursor is put back in the box; a phone's box is
  // left as it was, so its keyboard never pops open (or folds) by itself.
  const caretAfter = useRef<number | null>(null);
  const insertEmoji = (emoji: string) => {
    const el = ref.current;
    const start = el ? el.selectionStart : value.length;
    const end = el ? el.selectionEnd : value.length;
    caretAfter.current = start + emoji.length;
    onChange(value.slice(0, start) + emoji + value.slice(end));
  };
  useLayoutEffect(() => {
    const el = ref.current;
    const at = caretAfter.current;
    if (!el || at === null) return;
    caretAfter.current = null;
    const hasKeyboard = typeof window.matchMedia !== 'function' || window.matchMedia('(pointer: fine)').matches;
    const inPicker = !!document.activeElement?.closest('.emoji-pop');
    if (hasKeyboard && !inPicker) el.focus({ preventScroll: true });
    el.setSelectionRange(at, at);
  }, [value]);
  const emoji = <EmojiPicker t={t} onPick={insertEmoji} />;

  // Nothing is sent — and nothing typed is lost — while the agent is
  // still answering. After a send the cursor returns to the box, also
  // when Send was clicked with the mouse.
  const send = () => {
    if (busy || !value.trim()) return;
    onSend();
    ref.current?.focus({ preventScroll: true });
  };

  const autoGrow = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter') return;
    if (ctrlEnter) {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); send(); }
      // plain Enter → newline (default behaviour)
    } else {
      if (!e.shiftKey) { e.preventDefault(); send(); }
    }
  };

  // When empty, follow the UI direction so the placeholder aligns to the
  // reading side; once the user types, follow the typed content (`auto`).
  const fieldDir = value.trim() ? 'auto' : uiDir;

  // Noa's welcome card: a bordered box with a large prompt, an inline
  // Ctrl+Enter toggle and a text "Send" pill — the composer pulled up to
  // centre-stage while there's no conversation yet.
  if (variant === 'card') {
    return (
      <div className="composer-card">
        <textarea
          ref={ref}
          rows={1}
          dir={fieldDir}
          className="composer-card-input"
          placeholder={t.welcomePlaceholder}
          value={value}
          onChange={e => { onChange(e.target.value); autoGrow(e.target); }}
          onKeyDown={onKey}
        />
        <div className="composer-card-foot">
          <label className="ctrl-enter">
            <input type="checkbox" checked={ctrlEnter} onChange={onToggleCtrlEnter} />
            <span>{t.sendCtrlEnter}</span>
          </label>
          <span className="spacer" />
          {emoji}
          {mic}
          <button className="send-pill" onClick={send} disabled={busy || !value.trim()} type="button">
            {t.send}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="composer">
      <div className="composer-inner">
        <textarea
          ref={ref}
          rows={1}
          dir={fieldDir}
          placeholder={t.placeholder}
          value={value}
          onChange={e => { onChange(e.target.value); autoGrow(e.target); }}
          onKeyDown={onKey}
        />
        {emoji}
        {mic}
        <button className="send-pill" onClick={send} disabled={busy || !value.trim()} type="button">
          {t.send}
        </button>
      </div>
      <div className="composer-foot">
        <label className="ctrl-enter">
          <input type="checkbox" checked={ctrlEnter} onChange={onToggleCtrlEnter} />
          <span>{t.sendCtrlEnter}</span>
        </label>
      </div>
    </div>
  );
}
