/**
 * EmojiPicker — the emoji button of the customer chat composer (board #566).
 *
 * Typing emoji from the keyboard always worked; this adds the button the
 * customer knows from every messaging app. A small in-house grid, no
 * dependency: six groups of everyday emoji (~210 characters, a few kB),
 * drawn by the device's own emoji font, so nothing is downloaded and no
 * outside service is called.
 *
 * The panel floats over the conversation (absolute, anchored to the
 * composer box the caller gives it), so opening or closing it never moves
 * or resizes anything. Mouse / touch presses keep the cursor where it is
 * (and a phone's keyboard as it is); a keyboard user tabs in, moves with
 * the arrows, Enter picks, Esc closes.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Dict } from '../i18n';

/** Six groups, everyday emoji only (Emoji 11 and older — they draw on
 *  every current phone and computer). Names come from the Dict. */
export const EMOJI_GROUPS: string[][] = [
  // Faces
  ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰',
    '😘', '😗', '😚', '😋', '😛', '😜', '🤪', '😝', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑',
    '😶', '😏', '😒', '🙄', '😬', '😮', '😯', '😲', '😳', '🥺', '😢', '😭', '😤', '😠', '😡', '🤯',
    '😱', '😨', '😰', '😥', '😓', '😴', '🤤', '😪', '😵', '🤒', '🤕', '🤢', '🤧', '😷', '🥳', '😎',
    '🤓', '🧐', '😕', '😟', '🙁', '😔', '😞', '😣', '😖', '😫', '😩'],
  // Hands
  ['👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️',
    '🖖', '👋', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️', '💪', '🙋', '🙆', '🙅', '🤷', '🤦', '🙇'],
  // Hearts & symbols
  ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝',
    '✨', '⭐', '🌟', '💫', '🔥', '💯', '✅', '✔️', '❌', '❗', '❓', '⚠️', '💬', '💭'],
  // Celebrate
  ['🎉', '🎊', '🎈', '🎁', '🎂', '🍾', '🥂', '🏆', '🥇', '🎯', '🎶', '🎵', '📸', '🎬', '🎮', '⚽',
    '🏀', '🎨', '🎤', '🎧'],
  // Everyday
  ['🏠', '🏦', '💰', '💵', '💳', '🧾', '📈', '📉', '📊', '💼', '📅', '📆', '⏰', '⌛', '📱', '💻',
    '📞', '✉️', '📧', '📄', '📝', '📌', '🔒', '🔑', '🚗', '🚌', '✈️', '🧳', '🏥', '💊', '☕'],
  // Nature & food
  ['🌞', '🌤️', '⛅', '🌧️', '❄️', '🌈', '🌸', '🌷', '🌹', '🌻', '🌿', '🍀', '🍁', '🌊', '🐶', '🐱',
    '🦋', '🍎', '🍕', '🍔', '🍰', '🍫', '🍦', '🍷'],
];

function GroupIcon({ i }: { i: number }) {
  const p = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, width: 18, height: 18 };
  const paths: ReactNode[] = [
    <><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" /><path d="M9 9.5h.01M15 9.5h.01" /></>,
    <><path d="M7 11v9H4v-9h3Z" /><path d="M7 11l4-7a2 2 0 0 1 2 2v4h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7" /></>,
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />,
    <><path d="M4 20l4.5-11 6.5 6.5L4 20Z" /><path d="M14 4v2M19 9h2M17.5 5.5 16 7M14.5 9.5c1-1 2.5-1 3.5 0" /></>,
    <><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-5h4v5" /></>,
    <><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z" /><path d="M5 19 13 11" /></>,
  ];
  return <svg {...p} aria-hidden="true">{paths[i]}</svg>;
}

interface Props {
  t: Dict;
  /** Put the chosen emoji into the message, at the cursor. */
  onPick: (emoji: string) => void;
}

const SmileIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" width={20} height={20} aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0" /><path d="M9 9.5h.01M15 9.5h.01" />
  </svg>
);

/**
 * The button, and the panel once it is open. Render it INSIDE a
 * `position: relative` composer box: the panel anchors to that box, not to
 * the button, so it always fits however narrow the screen is.
 */
export function EmojiPicker({ t, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState(0);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  // Opened from the keyboard → focus goes into the grid; from a pointer →
  // the cursor stays in the message box.
  const focusGridOnOpen = useRef(false);

  // Closes on a press outside the button and the panel.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const n = e.target as Node;
      if (panelRef.current?.contains(n) || btnRef.current?.contains(n)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  // Esc closes it wherever the focus is (the message box or the panel).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close(!!panelRef.current?.contains(document.activeElement));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open || !focusGridOnOpen.current) return;
    focusGridOnOpen.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, [open]);

  // The grid starts at the top whenever the group changes.
  useEffect(() => { if (gridRef.current) gridRef.current.scrollTop = 0; }, [group]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus({ preventScroll: true });
  };

  // A press must not take the focus away from the message box — on a phone
  // that would also fold the keyboard away and jump the whole page.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const grid = gridRef.current;
    if (!grid) return;
    const cells = Array.from(grid.querySelectorAll<HTMLButtonElement>('button'));
    const at = cells.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const cols = Math.max(1, Math.round(grid.clientWidth / cells[0].offsetWidth));
    const rtl = getComputedStyle(grid).direction === 'rtl';
    const step: Record<string, number> = {
      ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: cols, ArrowUp: -cols,
    };
    if (!(e.key in step)) return;
    e.preventDefault();
    const next = Math.min(cells.length - 1, Math.max(0, at + step[e.key]));
    cells[next].focus({ preventScroll: false });
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`emoji-btn${open ? ' on' : ''}`}
        title={t.emoji}
        aria-label={t.emoji}
        aria-expanded={open}
        aria-haspopup="dialog"
        onMouseDown={keepFocus}
        onClick={e => {
          // detail 0 = Enter / Space, not a press.
          if (!open && e.detail === 0) focusGridOnOpen.current = true;
          setOpen(o => !o);
        }}
      >
        <SmileIcon />
      </button>

      {open && (
        <div
          ref={panelRef}
          className="emoji-pop"
          role="dialog"
          aria-label={t.emoji}
          onMouseDown={keepFocus}
        >
          <div className="emoji-tabs" role="tablist">
            {EMOJI_GROUPS.map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={group === i}
                className={`emoji-tab${group === i ? ' on' : ''}`}
                title={t.emojiGroups[i]}
                aria-label={t.emojiGroups[i]}
                onClick={() => setGroup(i)}
              >
                <GroupIcon i={i} />
              </button>
            ))}
          </div>
          <div className="emoji-group-name">{t.emojiGroups[group]}</div>
          <div ref={gridRef} className="emoji-grid" role="tabpanel" onKeyDown={onGridKey}>
            {EMOJI_GROUPS[group].map(ch => (
              <button
                key={ch}
                type="button"
                className="emoji-cell"
                aria-label={ch}
                onClick={() => onPick(ch)}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

