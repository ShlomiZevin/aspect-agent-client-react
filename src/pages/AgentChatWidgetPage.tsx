/**
 * Compact per-agent chat for embedding in the Aspect Intelligence floating
 * widget (see components/intelligence/ChatWidget.tsx). Same provider stack,
 * same storagePrefix, and therefore the exact same conversation/history as
 * the agent's own full page — just without the AppLayout chrome (top header,
 * conversation-history sidebar) around it. Generic over `:agent` (the URL
 * slug from agentRegistry.ts) rather than hardcoded to one dataset, so any
 * agent's Aspect Intelligence chat can open this same widget page.
 *
 * PrefillSender: the widget's own bespoke welcome tiles (ChatWelcome.tsx)
 * hand off the clicked question via sessionStorage (set right before
 * navigating here, read+cleared once on mount) rather than a `?prefill=`
 * URL param — an earlier query-param + immediate-effect version raced with
 * React StrictMode's double-mount in dev and hung a request. Reading from
 * sessionStorage instead of `useSearchParams()` avoids that extra reactive
 * dependency. Gated on `userId` from UserContext (not a blind fixed delay):
 * a fixed-delay version sent the message before the anon user finished being
 * created, so the request went out with `userId: null` — the conversation
 * got persisted but under no real user, invisible to the history panel's
 * per-user lookup forever after. Waiting for `userId` to actually exist
 * before sending fixes that at the source.
 */
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ChatProvider, useChatContext } from '../context';
import { ThemeProvider } from '../context/ThemeContext';
import { UserProvider, useUserContext } from '../context/UserContext';
import { AgentProvider } from '../context/AgentContext';
import { LanguageProvider } from '../context/LanguageContext';
import { ChatContainer } from '../components/chat';
import { getAgentConfig } from '../agents/agentRegistry';
import { SignInGate } from '../auth';
import { useDocumentMeta } from '../hooks';
import { ensureIntelligenceFontsLoaded } from '../components/intelligence/fonts';
// Real-chat components (ThinkingIndicator, etc.) read theme CSS custom
// properties (--text-secondary, --surface, ...) that only exist under a
// `.theme-<agent>` class — normally applied by whatever wraps the full
// AppLayout page. This page deliberately skips AppLayout (see file header),
// which meant those variables were simply never defined here: not a wrong
// color, an UNDEFINED one, so text fell back to inherited/initial values —
// invisible-looking (near-white) text during a step like ThinkingIndicator's
// "message received / routing to" list, most visible while an in-flight
// response is stuck (e.g. an upstream rate-limit) instead of resolving fast.
// Importing every theme file is safe: each is scoped under its own
// `.theme-<agent>` class (see AgentContext's themeClass), so only the one
// matching this page's actual agent ever applies.
import '../styles/themes/aspect-theme.css';
import '../styles/themes/banking-onboarder-theme.css';
import '../styles/themes/byline-theme.css';
import '../styles/themes/foreman-theme.css';
import '../styles/themes/freeda-theme.css';
import '../styles/themes/hypertoy-theme.css';
import '../styles/themes/newdeli-theme.css';
import '../styles/themes/tevanaot-theme.css';
import '../styles/themes/bigud-theme.css';
import '../styles/themes/idan2000-theme.css';
import '../styles/themes/realestate-theme.css';
import '../styles/themes/thestock-theme.css';
import '../styles/themes/zer4u-theme.css';
import '../styles/themes/zolstock-theme.css';

/** Agents whose chat widget opens without a sign-in: demos on made-up data,
 *  shown to prospects by link (the real-estate demo, /aspect/realestate). */
const PUBLIC_DEMO_AGENTS = new Set(['realestate']);

export const PREFILL_STORAGE_KEY = 'aspect_intelligence_prefill';
/** Set alongside the prefill when it came from a quick-question tile: the
 * question is sent `hidden`, so only the agent's reply shows. */
export const PREFILL_HIDDEN_STORAGE_KEY = 'aspect_intelligence_prefill_hidden';
/** Files attached on the welcome screen (task #100), already uploaded — a JSON
 * array of ChatAttachmentRef sent along with the prefilled question. */
export const PREFILL_ATTACHMENTS_STORAGE_KEY = 'aspect_intelligence_prefill_attachments';

/**
 * Module-scope handoff (Aspect Modules — e.g. Smart Tune). The widget writes
 * `{ scope, forConversation }` here right before mounting the iframe on a
 * fresh conversation; this page applies the scope ONLY when the URL's
 * conversation id matches, so a later plain conversation in the same iframe
 * can never inherit a stale scope. Reopened scoped conversations don't need
 * this at all — their scope comes from the conversation's own server-side
 * metadata stamp (see ChatProvider).
 */
export const SCOPE_STORAGE_KEY = 'aspect_intelligence_module_scope';

/**
 * Demo-agent handoff (task #121, the Aspect demo's dropdown). Same shape and
 * binding as the module scope: `{ crew, forConversation }`, applied only to
 * the conversation it was written for. Later turns keep the crew through the
 * conversation's own state on the server.
 */
export const CREW_STORAGE_KEY = 'aspect_intelligence_demo_crew';

function readCrewHandoff(conversationId: string | undefined): string | null {
  if (!conversationId) return null;
  try {
    const raw = sessionStorage.getItem(CREW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { crew?: string; forConversation?: string };
    return parsed.forConversation === conversationId ? (parsed.crew ?? null) : null;
  } catch {
    return null;
  }
}

/** Points the chat at the handed-off crew before the prefilled question goes out (PrefillSender waits 300 ms). */
function CrewOverride({ crew }: { crew: string }) {
  const { setSelectedOverride } = useChatContext();
  useEffect(() => { setSelectedOverride(crew); }, [crew, setSelectedOverride]);
  return null;
}

function readScopeHandoff(conversationId: string | undefined) {
  if (!conversationId) return null;
  try {
    const raw = sessionStorage.getItem(SCOPE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { scope?: import('../services/chatService').ModuleScope; forConversation?: string };
    return parsed.forConversation === conversationId ? (parsed.scope ?? null) : null;
  } catch {
    return null;
  }
}

function PrefillSender({ onSent }: { onSent: () => void }) {
  const { sendMessage } = useChatContext();
  const { userId } = useUserContext();

  // The callbacks reach the timer through refs, ON PURPOSE: `sendMessage`
  // changes identity on nearly every ChatProvider render (its memo depends on
  // inline handlers and per-turn state), and with it in the dependency array
  // the 300 ms timer was cancelled and restarted by every provider re-render.
  // A busy mount — conversations loading, crew fetching, history resolving —
  // kept re-rendering inside the window and STARVED the send forever: the
  // user saw "Asking Aspect…" and then a blank conversation. Keyed on
  // `userId` alone, the timer runs exactly once when the anon user exists.
  const sendRef = useRef(sendMessage);
  const onSentRef = useRef(onSent);
  useEffect(() => { sendRef.current = sendMessage; onSentRef.current = onSent; });

  useEffect(() => {
    // Deliberately re-reads sessionStorage fresh on every effect run rather
    // than guarding with a ref set *before* the timer fires: React
    // StrictMode's dev-mode mount→cleanup→mount double-invoke would cancel
    // the first pass's timer via cleanup, and a ref flipped early would then
    // make the second (real) pass see "already sent" and skip scheduling
    // entirely - net result, it never fires. Removing the key only inside
    // the timeout, once the send is actually happening, makes the *first*
    // real mount whose timer isn't cancelled the one that sends - exactly
    // once - regardless of how many times StrictMode re-invokes this effect.
    // Also waits for `userId` to be non-null (re-runs when it flips from
    // null to a real id) rather than sending on a fixed timer that could
    // race ahead of anon-user creation - see file header comment.
    const prefill = sessionStorage.getItem(PREFILL_STORAGE_KEY);
    if (!prefill || !userId) return;
    const timer = setTimeout(() => {
      if (sessionStorage.getItem(PREFILL_STORAGE_KEY) !== prefill) return;
      const hidden = sessionStorage.getItem(PREFILL_HIDDEN_STORAGE_KEY) === '1';
      let attachments: import('../services/chatAttachmentsService').ChatAttachmentRef[] = [];
      try { attachments = JSON.parse(sessionStorage.getItem(PREFILL_ATTACHMENTS_STORAGE_KEY) || '[]'); } catch { /* none */ }
      sessionStorage.removeItem(PREFILL_STORAGE_KEY);
      sessionStorage.removeItem(PREFILL_HIDDEN_STORAGE_KEY);
      sessionStorage.removeItem(PREFILL_ATTACHMENTS_STORAGE_KEY);
      sendRef.current(prefill, { hidden, ...(attachments.length ? { attachments } : {}) });
      onSentRef.current();
    }, 300);
    return () => clearTimeout(timer);
  }, [userId]);

  return null;
}

/** Shown instead of ChatContainer while a prefilled question is in flight — see the `pendingPrefill` comment below. */
function PrefillLoading() {
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#8B80A0', fontSize: 13, fontFamily: "'Public Sans', system-ui, sans-serif" }}>
      <span style={{ width: 15, height: 15, borderRadius: '50%', border: '2px solid #F1EAFA', borderTopColor: '#7C3AED', animation: 'aspect-prefill-spin .7s linear infinite', flexShrink: 0 }} />
      Asking Aspect…
      <style>{'@keyframes aspect-prefill-spin { to { transform: rotate(360deg); } }'}</style>
    </div>
  );
}

export function AgentChatWidgetPage() {
  const { agent, conversationId } = useParams<{ agent: string; conversationId?: string }>();
  const config = getAgentConfig(agent);

  // Read once, synchronously, at mount — the iframe reloads per conversation
  // switch, so this is fresh for each one; a non-matching id reads as null.
  const [moduleScope] = useState(() => readScopeHandoff(conversationId));
  const [demoCrew] = useState(() => readCrewHandoff(conversationId));

  useDocumentMeta({
    title: config?.pageTitle || 'Aspect Intelligence',
    favicon: config?.favicon,
    description: config?.metaDescription,
  });

  // A prefilled question (see PrefillSender above) is about to be sent into
  // this brand-new, still-empty conversation — until then, ChatContainer
  // would render the REAL chat's own native welcome screen (the agent's own
  // branding/icon set), visibly different from this widget's bespoke
  // ChatWelcome the user just saw a moment ago. That mismatched flash is
  // exactly what a brief loading state avoids. Read once, synchronously, at
  // mount — before PrefillSender's effect has had a chance to remove the key
  // — so this is true for the very first paint.
  const [pendingPrefill, setPendingPrefill] = useState(() => !!sessionStorage.getItem(PREFILL_STORAGE_KEY));

  // This page is its own document (loaded in an iframe) — it does NOT
  // inherit the parent Aspect Intelligence page's <link> font tags, so the
  // real chat rendered here was falling back to its native "Heebo" font
  // stack instead of the design's Public Sans/Schibsted Grotesk. Load them
  // here too, same as IntelligenceShell does for the parent page.
  useEffect(() => { ensureIntelligenceFontsLoaded(); }, []);

  if (!config) return null;

  // The Intelligence Center's Data Chat — closed to anonymous visitors like the
  // shell around it (task #113). Inside the IC the session is already there,
  // so this only shows when someone opens the widget address directly.
  // Except a public demo (fictional data, shown without any sign-in) — see PUBLIC_DEMO_AGENTS.
  const chat = () => (
        <ThemeProvider storagePrefix={config.storagePrefix}>
          <LanguageProvider storagePrefix={config.storagePrefix}>
            <UserProvider storagePrefix={config.storagePrefix} baseURL={config.baseURL}>
              <AgentProvider config={config}>
                <ChatProvider moduleScope={moduleScope}>
                  {demoCrew && <CrewOverride crew={demoCrew} />}
                  <PrefillSender onSent={() => setPendingPrefill(false)} />
                  {/* Scoped visual tweaks to match the design, without touching
                      ChatContainer/Message's own CSS modules — substring class
                      matches on their hashed module classnames, only in effect
                      on this page. Shared across every agent (same compiled
                      component/module names regardless of dataset):
                      - body font/color: the real chat's native stack is Heebo /
                        #1a1a1a; overridden to the design's Public Sans + #241A38
                        so this page's text matches the rest of the widget
                        (ChatWelcome, ChatHistoryPanel) instead of visibly
                        switching fonts once a conversation starts.
                      - crewHeader: hides the agent name + online-dot pill,
                        redundant since the widget's own header shows "Data Chat".
                      - _bot_: assistant reply bubble recolored to the design's
                        light-lavender card (#F8F5FC) instead of plain white — but
                        the descendant text-color override only reaches PLAIN
                        prose, not table headers or the "view/download table"
                        button, both of which keep their own purple background
                        from the real chat's styles and need white text for
                        contrast (the blanket `*` selector was overriding those
                        too, leaving near-black text on a purple background).
                      - _crewLabel_: hides the agent-name text above replies,
                        not present in the design.
                      - _bar_dz658_ (DataStatusBar's own hashed class, exact
                        match not a substring — ImportingBanner uses the same
                        source class name "bar" and must stay visible): hides
                        its own "Last sync / Data from / Data through" line,
                        redundant with the widget's expanded-mode header and the
                        Aspect Intelligence page's own breadcrumb row, both of
                        which already show the same sync info above this iframe. */}
                  <style>{`
                    body { font-family: 'Public Sans', system-ui, sans-serif !important; color: #241A38 !important; }
                    [class*="crewHeader"] { display: none !important; }
                    [class*="_bot_"] { background: #F8F5FC !important; border: none !important; border-radius: 4px 14px 14px 14px !important; }
                    [class*="_bot_"], [class*="_bot_"] * { color: #241A38 !important; }
                    /* ...except anything that carries its own colored
                       background (table headers, the "view/download table"
                       button — Message.tsx's styles.dataTableBtn) — those still
                       need white text for contrast, the line above was
                       clobbering them too. Targeting that ONE button by its own
                       class (not "any <button>") on purpose: a blanket
                       "[class*='_bot_'] button" previously also caught
                       ThinkingIndicator's toggle buttons (its header AND its
                       per-step file/SQL disclosure toggles, none of which carry
                       a colored background), forcing their text/icons white and
                       invisible against the light bubble. Whack-a-mole exceptions
                       for each toggle kept missing new ones — matching the real
                       button's own class instead is the actual fix. */
                    [class*="_bot_"] th, [class*="_bot_"] th *,
                    [class*="_dataTableBtn_"], [class*="_dataTableBtn_"] *,
                    [class*="_exportBtn_"], [class*="_exportBtn_"] *,
                    [class*="_submit_"], [class*="_submit_"] *,
                    [class*="_processBtn_"], [class*="_processBtn_"] *,
                    [class*="_tag_"][aria-pressed="true"] {
                      color: #fff !important;
                    }
                    /* _exportBtn_: the full-table modal's "Export to Excel"
                       button (DataTableModal) — the modal renders inside the
                       bot subtree, so it was near-black on purple too. */
                    /* _processBtn_: the Smart Tune action card's Process button —
                       accent background inside the bot subtree, same contrast
                       rule as th/_dataTableBtn_. */
                    /* _submit_ / pressed _tag_: the Reject-answer feedback modal
                       (GeneralFeedbackModal) renders inside the bot subtree, so
                       the blanket recolor above was painting its gradient submit
                       button's text near-black-on-blue (2026-08-26 review, three
                       rounds to find — the modal's own #fff !important loses the
                       tie on source order to this page's injected sheet). Same
                       contrast logic as th/_dataTableBtn_: colored background ⇒
                       white text. */
                    [class*="_crewLabel_"] { display: none !important; }
                    [class^="_bar_dz658_"] { display: none !important; }
                  `}</style>
                  <div style={{ width: '100%', height: '100vh', display: 'flex', flexDirection: 'column' }}>
                    {pendingPrefill
                      ? <PrefillLoading />
                      : <ChatContainer crewMode="tabs" crewPosition="right" />}
                  </div>
                </ChatProvider>
              </AgentProvider>
            </UserProvider>
          </LanguageProvider>
        </ThemeProvider>
  );
  if (agent && PUBLIC_DEMO_AGENTS.has(agent)) return chat();
  return (
    <SignInGate tenant={agent ?? ''} agentName="Aspect Intelligence" required>
      {chat}
    </SignInGate>
  );
}
