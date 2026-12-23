/**
 * BuilderChat — talk to Alfred, the in-builder AI helper.
 *
 * Streaming chat with persistent history. Alfred sees the current
 * agent JSON every turn and can call read tools (change log, addon
 * source) — shown as a transient tool-note chip. The ✨ Apply button
 * consolidates agreed changes and generates them into the working
 * copy (ApplyPreviewModal).
 *
 * Model is fixed to Claude Sonnet 4.6 (BUILDER_HELPER_MODEL). The
 * server enforces this; the badge in the header just shows it.
 */

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBuilder, workingBodiesOf } from '../../state/BuilderContext';
import { BUILDER_HELPER_MODEL, formatModelRef } from '../../registry/providerModels';
import { useModels } from '../../registry/useModels';
import {
  alfredFileContentUrl,
  createAlfredChat,
  deleteAlfredChat,
  deleteAlfredFile,
  deleteAlfredMarker,
  fetchAlfredMessages,
  fetchAlfredModels,
  listAlfredChats,
  listAlfredFiles,
  renameAlfredChat,
  stopAlfredChat,
  uploadAlfredFile,
  type AlfredChatListItem,
  type AlfredMessage,
  type AlfredPinnedFile,
  type AlfredStepModel,
} from '../../state/builderApi';
import { sendAlfredMessage, type AlfredEvent } from '../../state/alfredStream';
import { useConfirm } from '../Confirm/Confirm';
import { HistoryPanel } from './HistoryPanel';
import { ChatSettingsPopover, useChatSettings } from './ChatSettings';
import { MarkdownBody } from './MarkdownBody';
import { ApplyPreviewModal } from '../ApplyModal/ApplyPreviewModal';
import styles from './ChatPanel.module.css';
import { useFileUrl } from '../../../access/useAccess';

interface Msg {
  /** Server id once known; null for the optimistic local row. */
  id: number | null;
  role: 'user' | 'assistant';
  text: string;
  /** Task #816: this reply was stopped by the user — rendered with a
   *  system pill under the bubble (or alone, when nothing streamed). */
  stopped?: boolean;
  /** Apply-boundary row — rendered as a divider chip with a ✕, not a
   *  bubble. The consolidator only reads messages after the last one. */
  marker?: boolean;
}

function findOwnerUserId(): string {
  try {
    return localStorage.getItem('builder:ownerUserId') || 'anon';
  } catch {
    return 'anon';
  }
}

function fromServer(m: AlfredMessage): Msg | null {
  if (m.role !== 'user' && m.role !== 'assistant') return null;
  if (m.metadata?.kind === 'apply-marker') {
    return { id: m.id, role: m.role, text: m.content, marker: true };
  }
  return { id: m.id, role: m.role, text: m.content };
}

/** Human labels for Alfred's tools, shown while a tool call runs. */
const TOOL_LABELS: Record<string, string> = {
  read_change_log:    'Reading the change history…',
  read_addon_code:    'Reading addon code…',
  list_agents:        'Scanning your agents…',
  read_agent:         'Reading another agent…',
  list_conversations: 'Listing recent chats…',
  read_conversation:  'Reading the chat + addon runs…',
  read_run:           'Zooming into a run…',
  list_knowledge_bases: 'Checking the knowledge bases…',
  list_kb_files:        'Listing the KB files…',
  read_kb_file:         'Reading a KB file…',
};

export function BuilderChat() {
  const fileUrl = useFileUrl();
  useModels();
  const { doc, isAgentDirty, isCrewDirty, pendingAlfredApply, previewConversationId } = useBuilder();
  const confirm = useConfirm();

  const slug = doc.agents[0]?.slug ?? '';
  const ownerUserId = findOwnerUserId();

  const [chatId, setChatId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [chats, setChats] = useState<AlfredChatListItem[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  // Task #816: Stop pressed, waiting for the server's `alfred.stopped`.
  const [stopping, setStopping] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toolNote, setToolNote] = useState<string | null>(null);
  // Composer height, driven by the top drag bar. null = default (rows=2).
  const [inputHeight, setInputHeight] = useState<number | null>(null);
  const [inputDragging, setInputDragging] = useState(false);
  // Per-step models (server truth) for the settings popover.
  const [modelSteps, setModelSteps] = useState<AlfredStepModel[]>([]);
  useEffect(() => {
    fetchAlfredModels().then(setModelSteps).catch(() => setModelSteps([]));
  }, []);

  // Pinned files — chat-scoped attachments (chips above the messages).
  const [pinnedFiles, setPinnedFiles] = useState<AlfredPinnedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [settings, setSetting] = useChatSettings();

  const messagesRef = useRef<HTMLDivElement>(null);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wasAtBottomRef = useRef(true);

  // Auto-scroll: keep glued to bottom unless user scrolls up. Also
  // reacts to the tool note so a tool call appearing in the streaming
  // bubble never lands just below the fold.
  useLayoutEffect(() => {
    const el = messagesRef.current;
    if (!el) return;
    if (wasAtBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, toolNote]);

  const onMessagesScroll = () => {
    const el = messagesRef.current;
    if (!el) return;
    wasAtBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const reloadChatList = useCallback(async () => {
    if (!slug) return [] as AlfredChatListItem[];
    try {
      const list = await listAlfredChats({ agentSlug: slug, ownerUserId });
      setChats(list);
      return list;
    } catch (err) {
      console.warn('[alfred] list chats failed:', err);
      return [];
    }
  }, [slug, ownerUserId]);

  const loadChat = useCallback(async (id: number) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const msgs = await fetchAlfredMessages(id);
      setMessages(msgs.map(fromServer).filter((m): m is Msg => m !== null));
      setChatId(id);
      // Pins are chat-scoped — refresh alongside the transcript. Never
      // fail the chat load over the chips.
      listAlfredFiles(id).then(setPinnedFiles).catch(() => setPinnedFiles([]));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load chat');
    } finally {
      setBusy(false);
    }
  }, []);

  // Load chat list on mount / when slug changes. Auto-open the most
  // recent chat so returning users land back in their last brainstorm
  // instead of an empty pane.
  useEffect(() => {
    setChatId(null);
    setMessages([]);
    setChats([]);
    setErrorMsg(null);
    let cancelled = false;
    (async () => {
      const list = await reloadChatList();
      if (cancelled) return;
      // Deep link (?alfredChat=<id>) — HQ-Alfred's rail linking a
      // conversation that moved here. Open THAT chat, not the latest.
      let deepLinkId: number | null = null;
      try {
        const raw = new URLSearchParams(window.location.search).get('alfredChat');
        if (raw && /^\d+$/.test(raw)) deepLinkId = Number(raw);
      } catch { /* ignore */ }
      if (deepLinkId !== null) {
        await loadChat(deepLinkId);
      } else if (list.length > 0) {
        await loadChat(list[0].id);
      }
    })();
    return () => { cancelled = true; };
  }, [slug, reloadChatList, loadChat]);

  const updateLast = (mut: (msg: Msg) => Msg) => {
    setMessages(prev => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      return [...prev.slice(0, -1), mut(last)];
    });
  };

  const handleEvent = (e: AlfredEvent) => {
    switch (e.type) {
      case 'conversation':
        setChatId(e.chatId);
        return;
      case 'alfred.start':
        // Open an empty assistant bubble — id stays null until the
        // final `alfred.message` carries the persisted row id. Token
        // events stream into the last bubble in the list.
        setMessages(prev => [...prev, { id: null, role: 'assistant', text: '' }]);
        return;
      case 'alfred.token':
        setToolNote(null);
        updateLast(m => ({ ...m, text: m.text + e.token }));
        return;
      case 'alfred.tool-use':
        setToolNote(TOOL_LABELS[e.tool] ?? `Running ${e.tool}…`);
        return;
      case 'alfred.tool-result':
        // Keep the note up until the next token arrives — the model is
        // now reading the result, which still looks like "thinking".
        return;
      case 'alfred.message':
        // Final text (server-side full string) — replaces the streamed
        // accumulation in case anything got dropped.
        setToolNote(null);
        updateLast(m => ({ ...m, id: e.messageId, text: e.text }));
        return;
      case 'alfred.error':
        setToolNote(null);
        setErrorMsg(e.error.message || 'Alfred ran into a problem');
        return;
      case 'alfred.stopped':
        // Server confirmed the stop. The partial text stays on screen
        // but was not saved — it disappears on reload. Rendered as a
        // system pill, not as bubble text.
        setToolNote(null);
        setStopping(false);
        updateLast(m => ({ ...m, stopped: true }));
        return;
      case 'done':
        setToolNote(null);
        reloadChatList();
        return;
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy || !slug) return;
    setErrorMsg(null);
    setToolNote(null);
    setBusy(true);
    setInput('');

    try {
      // Lazy-create the chat on first send. Avoids empty rows piling
      // up if the user opens BuilderChat without ever typing.
      let id = chatId;
      if (id === null) {
        const created = await createAlfredChat({ agentSlug: slug, ownerUserId });
        id = created.chatId;
        setChatId(id);
      }

      setMessages(prev => [...prev, { id: null, role: 'user', text }]);
      wasAtBottomRef.current = true;

      await sendAlfredMessage({
        chatId:      id,
        agentSlug:   slug,
        ownerUserId,
        userMessage: text,
        activeConversationId: previewConversationId,
        // Ship the on-screen draft — Alfred talks about what you SEE,
        // not the last save (matches preview runtime + Apply).
        workingBodies: workingBodiesOf(doc, slug),
        onEvent:     handleEvent,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Send failed');
    } finally {
      setBusy(false);
      setStopping(false);
      // Return focus to the composer so the user can keep typing
      // without reaching for the mouse (deferred one frame so it lands
      // after the re-render).
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  // Task #816: flip the server-side stop flag for this chat's running
  // turn. The stream itself confirms with `alfred.stopped`, then ends.
  const stop = async () => {
    if (!busy || stopping || chatId === null) return;
    setStopping(true);
    try { await stopAlfredChat(chatId); }
    catch { setStopping(false); }
  };

  const onNewChat = () => {
    setChatId(null);
    setMessages([]);
    setPinnedFiles([]);
    setErrorMsg(null);
    setHistoryOpen(false);
  };

  // ── Pinned files ──
  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-picking the same file
    if (!file) return;

    // Two-tier size warnings (never block): a soft note on big files, a
    // hard scary-confirm on huge ones. Every message and every Apply
    // (once per target) re-sends pinned content — Noa-proofing.
    const mb = file.size / 1048576;
    if (mb >= 8) {
      const ok = await confirm({
        title: 'Very large file',
        message: `${file.name} is ${mb.toFixed(1)}MB. While pinned, its content is sent with EVERY message and re-sent on every Apply — expect noticeably slower replies and real cost. Strongly consider attaching only the relevant part.`,
        confirmLabel: 'I understand — attach anyway',
        cancelLabel: 'Cancel',
        danger: true,
      });
      if (!ok) return;
    } else if (mb >= 2) {
      const ok = await confirm({
        title: 'Large file',
        message: `${file.name} is ${mb.toFixed(1)}MB. Pinned files ride along with every message — bigger file, slower and pricier chat. Attach?`,
        confirmLabel: 'Attach',
        cancelLabel: 'Cancel',
      });
      if (!ok) return;
    }

    setUploading(true);
    setErrorMsg(null);
    try {
      // Lazy-create the chat, same as send() — a file can be the first
      // thing in a conversation.
      let id = chatId;
      if (id === null) {
        const created = await createAlfredChat({ agentSlug: slug, ownerUserId });
        id = created.chatId;
        setChatId(id);
      }
      const out = await uploadAlfredFile({ chatId: id, file });
      setPinnedFiles(out.files);
      // Post-extraction reality check: the file may be small on disk but
      // huge as text (a dense Excel). Hard warning + easy undo.
      if (out.file.tokenEstimate >= 30000) {
        const keep = await confirm({
          title: 'This file is very heavy as text',
          message: `${out.file.name} extracts to roughly ${Math.round(out.file.tokenEstimate / 1000)}K tokens — every message and every Apply pays for all of it. Keep it pinned?`,
          confirmLabel: 'Keep it',
          cancelLabel: 'Remove it',
          danger: true,
        });
        if (!keep) {
          await deleteAlfredFile({ chatId: id, fileId: out.file.id });
          setPinnedFiles(prev => prev.filter(f => f.id !== out.file.id));
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const onRemoveFile = async (fileId: string) => {
    if (chatId === null) return;
    try {
      await deleteAlfredFile({ chatId, fileId });
      setPinnedFiles(prev => prev.filter(f => f.id !== fileId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove file');
    }
  };

  const onPickChat = (id: number) => {
    setHistoryOpen(false);
    if (id !== chatId) loadChat(id);
  };

  const onRenameChat = async (id: number, name: string) => {
    try {
      await renameAlfredChat({ chatId: id, name });
      setChats(prev => prev.map(c => (c.id === id ? { ...c, name } : c)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rename failed');
    }
  };

  const onDeleteChat = async (id: number) => {
    try {
      await deleteAlfredChat(id);
      setChats(prev => prev.filter(c => c.id !== id));
      if (id === chatId) onNewChat();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const onApplyClick = async () => {
    // Alfred applies on the VISIBLE version — that always works. The
    // warning is about the escape route: without a save there's no
    // restore point if the user ends up disliking the result. Warn,
    // never block.
    const agent = doc.agents.find(a => a.slug === slug) ?? doc.agents[0];
    const hasUnsaved = !!agent && (
      isAgentDirty(agent.id) ||
      agent.crews.some(c => isCrewDirty(agent.id, c.id)) ||
      pendingAlfredApply !== null
    );
    if (hasUnsaved) {
      const ok = await confirm({
        title: 'Unsaved changes',
        message:
          'Alfred will work on the version you see — including your unsaved '
          + 'changes. But without a save there\'s no restore point: if you '
          + 'don\'t like the result, there\'s nothing to revert to. '
          + 'Recommended: save first, then Apply.',
        confirmLabel: 'Apply anyway',
        cancelLabel: 'I\'ll save first',
      });
      if (!ok) return;
    }
    setApplyOpen(true);
  };

  // Drag the bar ABOVE the composer to resize the input — dragging UP
  // grows it (there's no room below; mirrors ChatPanel's width handle).
  const startInputDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = inputRef.current?.offsetHeight ?? 52;
    setInputDragging(true);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    const onMove = (ev: MouseEvent) => {
      const next = Math.min(320, Math.max(52, startH + (startY - ev.clientY)));
      setInputHeight(next);
    };
    const onUp = () => {
      setInputDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const onRemoveMarker = async (messageId: number | null) => {
    if (messageId === null || chatId === null) return;
    try {
      await deleteAlfredMarker({ chatId, messageId });
      setMessages(prev => prev.filter(m => m.id !== messageId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to remove marker');
    }
  };

  return (
    <div className={styles.chat}>
      <div className={styles.userChatHeader}>
        <div className={styles.headerRowTop}>
          <button
            type="button"
            className={`${styles.headerBtn} ${historyOpen ? styles.headerBtnActive : ''}`}
            onClick={() => setHistoryOpen(o => !o)}
            title="Chat history"
          >
            📂 <span className={styles.headerBtnLabel}>History</span>
          </button>
          <button
            type="button"
            className={styles.headerBtn}
            onClick={onNewChat}
            title="New chat"
            disabled={messages.length === 0 && chatId === null}
          >
            ＋ <span className={styles.headerBtnLabel}>New</span>
          </button>
          <div className={styles.headerSpacer} />
          <button
            type="button"
            className={styles.applyBtn}
            onClick={onApplyClick}
            disabled={!chatId || messages.length === 0 || busy}
            title={
              !chatId || messages.length === 0
                ? 'Send Alfred a message first'
                : 'Apply the changes you and Alfred have agreed on'
            }
          >
            ✨ Apply
          </button>
          <div className={styles.settingsWrap}>
            <button
              type="button"
              ref={settingsBtnRef}
              className={`${styles.headerBtn} ${settingsOpen ? styles.headerBtnActive : ''}`}
              onClick={() => setSettingsOpen(o => !o)}
              title={`Settings · model: ${formatModelRef(BUILDER_HELPER_MODEL)}`}
            >
              ⚙
            </button>
            <ChatSettingsPopover
              open={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              triggerRef={settingsBtnRef}
              settings={settings}
              onChange={setSetting}
              modelLabel={formatModelRef(BUILDER_HELPER_MODEL)}
              modelSteps={modelSteps}
            />
          </div>
        </div>
      </div>

      <div className={styles.chatBody}>
        <HistoryPanel
          open={historyOpen}
          conversations={chats}
          activeId={chatId}
          onClose={() => setHistoryOpen(false)}
          onPick={onPickChat}
          onNew={onNewChat}
          onRename={onRenameChat}
          onDelete={onDeleteChat}
        />

        <div className={styles.messages} ref={messagesRef} onScroll={onMessagesScroll}>
          {messages.length === 0 && !busy && (
            <div className={styles.intro}>
              <p>
                I see your full agent — every crew, addon, prompt, field, enum,
                snippet, and persona. Ask me anything about it, brainstorm with
                me, or agree on changes and hit ✨ Apply.
              </p>
            </div>
          )}

          {messages.map((m, i) => {
            if (m.marker) {
              return (
                <div key={m.id ?? `local_${i}`} className={styles.applyMarker}>
                  <span className={styles.applyMarkerText}>{m.text}</span>
                  <button
                    type="button"
                    className={styles.applyMarkerRemove}
                    title="Remove this marker — the next Apply will also collect the conversation before it"
                    onClick={() => onRemoveMarker(m.id)}
                  >
                    ✕
                  </button>
                </div>
              );
            }
            const cls = `${styles.msg} ${m.role === 'user' ? styles.msgUser : styles.msgBot} ${settings.rtl ? styles.msgRtl : ''}`;
            const placeholder = m.role === 'assistant' && busy ? '…' : '';
            // The running tool renders INSIDE the streaming bubble — it
            // replaces the "…" placeholder (or trails already-streamed
            // text) so the user sees WHY the reply is pausing, right
            // where they're looking.
            const isStreamingBubble = m.role === 'assistant' && busy && i === messages.length - 1;
            const note = isStreamingBubble && toolNote
              ? <span className={styles.toolNote}>🔍 {toolNote}</span>
              : null;
            // A stopped reply with no streamed text renders as the system
            // pill alone — an empty assistant bubble would just be noise.
            return (
              <Fragment key={m.id ?? `local_${i}`}>
                {!(m.role === 'assistant' && m.stopped && !m.text) && (
                  <div className={cls}>
                    {m.role === 'assistant'
                      ? (m.text
                          ? <><MarkdownBody text={m.text} />{note}</>
                          : (note ?? placeholder))
                      : (m.text || placeholder)}
                  </div>
                )}
                {m.stopped && (
                  <div className={styles.stopNotice}>
                    <span className={styles.stopNoticeIcon}>⏹</span>
                    Stopped — reply not saved
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>

      {errorMsg && <div className={styles.errorChip}>{errorMsg}</div>}

      {chatId !== null && (
        <ApplyPreviewModal
          open={applyOpen}
          onClose={() => setApplyOpen(false)}
          chatId={chatId}
          agentSlug={slug}
          ownerUserId={ownerUserId}
          // Reload so the fresh ✅ Applied marker shows immediately.
          onApplied={() => loadChat(chatId)}
          chatPinnedFiles={pinnedFiles}
        />
      )}

      {pinnedFiles.length > 0 && (
        <div className={styles.pinnedFilesRow}>
          <span
            className={styles.pinnedFilesLabel}
            title={`Alfred reads ${pinnedFiles.length === 1 ? 'this file' : 'these files'} on every turn — pinned for the whole chat`}
          >
            Attached
          </span>
          {pinnedFiles.map(f => (
            <span key={f.id} className={styles.pinnedFileChip} title={`${(f.bytes / 1024).toFixed(0)}KB · pinned for the whole chat`}>
              <span className={styles.pinnedFileIcon} aria-hidden>📎</span>
              <a
                href={chatId !== null ? fileUrl(alfredFileContentUrl(chatId, f.id)) : undefined}
                target="_blank"
                rel="noreferrer"
                className={styles.pinnedFileName}
              >
                {f.name}
              </a>
              <button
                type="button"
                className={styles.pinnedFileRemove}
                title="Unpin — Alfred stops seeing this file"
                onClick={() => onRemoveFile(f.id)}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}

      <div className={`${styles.composer} ${styles.composerWithBar}`}>
        <div
          className={`${styles.composerResizeBar} ${inputDragging ? styles.composerResizeBarActive : ''}`}
          onMouseDown={startInputDrag}
          onDoubleClick={() => setInputHeight(null)}
          role="separator"
          aria-orientation="horizontal"
          title="Drag to resize the message box · double-click to reset"
        />
        <textarea
          ref={inputRef}
          className={`${styles.input} ${styles.inputResizable}`}
          style={inputHeight !== null ? { height: inputHeight } : undefined}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Brainstorm with Alfred…"
          rows={2}
          autoFocus
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.md,.csv,.docx,.xlsx,.xls,.png,.jpg,.jpeg,.webp"
          style={{ display: 'none' }}
          onChange={onPickFile}
        />
        <button
          type="button"
          className={styles.attachBtn}
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading || !slug}
          title="Attach a file — pinned to this chat, Alfred sees it every turn"
        >
          {uploading ? '…' : '📎'}
        </button>
        {busy ? (
          <button
            type="button"
            className={styles.stopBtn}
            onClick={stop}
            disabled={stopping || chatId === null}
            title="Stop Alfred — the partial answer is not saved"
          >
            {stopping ? 'Stopping…' : 'Stop'}
          </button>
        ) : (
          <button
            type="button"
            className={styles.sendBtn}
            onClick={send}
            disabled={!input.trim()}
          >
            Send
          </button>
        )}
      </div>
    </div>
  );
}
