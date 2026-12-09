/**
 * The Intelligence Center's chat welcome/empty state. Its own component (the
 * real chat's WelcomeSection needs the chat's provider stack, which lives in
 * the conversation iframe), but since task #121 it LOOKS like that simple
 * chat: grey canvas, the agent's own welcome icon, compact row tiles with the
 * question's emoji. Content (quick-question labels + the question each one
 * sends) is sourced from the selected dataset's own agent config
 * (getAgentConfig(datasetId)) + the real i18n strings, so it can't drift out
 * of sync with the actual chat agent's configured questions.
 *
 * Content worlds (task #121): the tiles are split into four worlds — sales &
 * profitability, inventory, customers & clubs, general — switched by a row of
 * tabs at the start of the top bar. A tile's world is read from its own words
 * (worldOf) unless it names one, so nobody has to tag a question for it to
 * land somewhere sensible, and a customer's own new question does too. The
 * question lists themselves are untouched.
 */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { getAgentConfig } from '../../agents/agentRegistry';
import { getAgentCrew } from '../../services/crewService';
import { getTranslatedCrewName } from '../../i18n/crewTranslations';
import type { CrewMember } from '../../types/crew';
import { ATTACHMENT_ACCEPT, type ChatAttachmentRef } from '../../services/chatAttachmentsService';
import { AttachmentChips } from '../chat/Attachments/AttachmentChips';
import { useChatAttachments } from '../chat/Attachments/useChatAttachments';
import { translations } from '../../i18n/translations';
import { useLanguage } from '../../context/LanguageContext';
import { insightsService } from '../../services/insightsService';
import { localizedQuickQuestion, type QuickQuestion, type QuickQuestionWorld } from '../../types/agent';
import styles from './ChatWelcome.module.css';
// The simple chat's per-agent colours (.theme-<slug>), worn by the welcome below.
import '../../styles/themes/aspect-theme.css';
import '../../styles/themes/bigud-theme.css';
import '../../styles/themes/hypertoy-theme.css';
import '../../styles/themes/newdeli-theme.css';
import '../../styles/themes/realestate-theme.css';
import '../../styles/themes/tevanaot-theme.css';
import '../../styles/themes/thestock-theme.css';
import '../../styles/themes/zer4u-theme.css';
import '../../styles/themes/zolstock-theme.css';

const ICONS: Record<string, ReactElement> = {
  revenue: <path d="M3 17l6-6 4 4 8-8M21 7v6h-6" />,
  topProducts: <path d="M8 21h8M12 17v4M7 4h10l-1 8a4 4 0 0 1-8 0L7 4zM5 4h2v3a3 3 0 0 1-2-3zM19 4h-2v3a3 3 0 0 0 2-3z" />,
  topStores: <path d="M3 9l1-5h16l1 5M4 9v10h16V9M4 9a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0" />,
  margin: <path d="M19 5L5 19M7.5 7a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM16.5 20a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" />,
  targets: <path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" />,
  cashiers: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />,
  inventory: <path d="M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8" />,
  crossBrand: <path d="M8 12a4 4 0 1 1 4 4M16 12a4 4 0 1 0-4-4" />,
};

const KEY_TO_ICON = ['revenue', 'topProducts', 'topStores', 'margin', 'targets', 'cashiers', 'inventory', 'crossBrand'];

const WORLDS: QuickQuestionWorld[] = ['sales', 'inventory', 'customers', 'general'];

// Checked in this order; the first match wins. Financial statements come
// first because "profit and loss" would otherwise read as a sales question,
// and stock before sales because "sales vs stock" is an inventory question.
const WORLD_WORDS: [QuickQuestionWorld, RegExp][] = [
  ['general', /רווח והפסד|מאזן|תזרים|הוצאות תפעול|profit (&|and) loss|p&l|balance sheet|cash ?flow|operating cost/],
  ['customers', /לקוח|מועדון|נטיש|customer|club|member|churn|loyal/],
  ['inventory', /מלאי(?![םת])|הזמנות דחופות|הזמנות רכש|העבר|רכש|חוסר|איטי|ספק|stock|inventor|reorder|transfer|purchas|slow|supplier|shortage/],
  ['sales', /מכיר|נמכר|רווח|הכנס|סל |מבצע|קופון|סניפ|השוואה|sales|sell|revenue|profit|margin|basket|promotion|coupon|branch|store|year over year|ytd|top products/],
];

/** Every wording the tile has — English and Hebrew alike — so the world does not depend on the UI language. */
function tileWords(q: QuickQuestion): string {
  const parts = [q.text, q.question];
  for (const loc of Object.values(q.i18n ?? {})) parts.push(loc?.text, loc?.question);
  for (const key of [q.textKey, q.questionKey]) {
    if (key) parts.push(translations.en[key], translations.he[key]);
  }
  return parts.filter(Boolean).join(' ').toLowerCase();
}

function worldOf(q: QuickQuestion): QuickQuestionWorld {
  if (q.world) return q.world;
  const words = tileWords(q);
  return WORLD_WORDS.find(([, re]) => re.test(words))?.[0] ?? 'general';
}

interface Props {
  datasetId: string;
  /** `hidden`: a tile click shows only the agent's reply, not the question
   * bubble (Itzik, 2026-09-29) — typed questions still show normally. */
  onSend: (question: string, options?: { hidden?: boolean; attachments?: ChatAttachmentRef[] }) => void;
  /**
   * The Aspect demo only (task #121): which demo agent (crew) the next
   * conversation talks to, chosen from a dropdown at the end of the top bar.
   * Held by the widget, which hands it to the conversation it starts.
   */
  demoCrew?: string | null;
  onDemoCrewChange?: (crew: string) => void;
}

/** The demo agent whose crews are offered in the dropdown — nowhere else. */
const DEMO_DATASET = 'aspect';

export function ChatWelcome({ datasetId, onSend, demoCrew, onDemoCrewChange }: Props) {
  const { t, language } = useLanguage();
  const [text, setText] = useState('');
  const config = getAgentConfig(datasetId);

  // Files for the first message (task #100). Uploaded here, before the
  // conversation exists; the message that carries them binds them to it.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachments = useChatAttachments({ agentName: config?.agentName || datasetId, baseURL: config?.baseURL });

  // Admin-set per client (task #63), overriding the hardcoded config when
  // present. `null` (still loading / never configured) means "not decided
  // yet" — kept separate from "loaded, empty" so a slow request never
  // flashes the static questions and then swaps them out from under the
  // user's finger.
  const [dbQuestions, setDbQuestions] = useState<QuickQuestion[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    insightsService.getQuickQuestions(datasetId).then(qs => { if (!cancelled) setDbQuestions(qs); });
    return () => { cancelled = true; };
  }, [datasetId]);

  const usingDbQuestions = !!dbQuestions && dbQuestions.length > 0;
  const allQuestions = usingDbQuestions ? dbQuestions! : (config?.quickQuestions || []);

  // Tabs only when there is something to choose between: a short list that
  // all falls in one world stays the single grid it was.
  const worldOfTile = allQuestions.map(worldOf);
  const worlds = WORLDS.filter(w => worldOfTile.includes(w));
  const [pickedWorld, setPickedWorld] = useState<QuickQuestionWorld | null>(null);
  const world = pickedWorld && worlds.includes(pickedWorld) ? pickedWorld : worlds[0];
  const showWorlds = worlds.length > 1;
  const questions = showWorlds ? allQuestions.filter((_, i) => worldOfTile[i] === world) : allQuestions;

  // The demo agents (the Aspect demo's crews: technology, fashion, FMCG…).
  const [crews, setCrews] = useState<CrewMember[]>([]);
  useEffect(() => {
    if (datasetId !== DEMO_DATASET || !config) return;
    let cancelled = false;
    getAgentCrew(config.agentName, config.baseURL).then(list => { if (!cancelled) setCrews(list); });
    return () => { cancelled = true; };
  }, [datasetId, config]);
  const activeCrew = demoCrew || crews.find(c => c.isDefault)?.name || crews[0]?.name || '';

  // Topics in the order they first appear in the list, so the person who set
  // the questions decides the running order of the demo. Questions with no
  // topic fall into one unlabelled group, which is the old single grid.
  const groups: { label: string; items: { q: QuickQuestion; i: number }[] }[] = [];
  questions.forEach(q => {
    const i = allQuestions.indexOf(q);
    const label = localizedQuickQuestion(q, language).group;
    const bucket = groups.find(g => g.label === label);
    if (bucket) bucket.items.push({ q, i });
    else groups.push({ label, items: [{ q, i }] });
  });

  // The brand on the welcome line. Without an override it is the agent's own
  // header title plus the shared product suffix ("<name> BI").
  const welcomeName = config?.welcomeHeading
    || `${config?.headerTitle || config?.agentName || 'your'} ${t('intel.welcome.titleSuffix')}`;

  const submit = () => {
    const q = text.trim();
    const files = attachments.ready;
    if ((!q && files.length === 0) || attachments.uploading) return;
    onSend(q || files.map(f => f.filename).join(', '), files.length ? { attachments: files } : undefined);
  };

  return (
    <div className={`${styles.wrap} ${config?.themeClass ?? ''}`}>
      {/* Everything except the composer scrolls; the composer + hint are
          pinned below. The composer must be visible from the instant the
          widget opens — it is the primary element of this pane (2026-08-26
          review: it was inside the scroll region and opened truncated). */}
      {(showWorlds || crews.length > 1) && (
        <div className={styles.topBar}>
          {showWorlds ? (
            <div className={styles.worlds} role="tablist">
              {worlds.map(w => (
                <button
                  key={w}
                  type="button"
                  role="tab"
                  aria-selected={w === world}
                  className={`${styles.worldTab} ${w === world ? styles.worldActive : ''}`}
                  onClick={() => setPickedWorld(w)}
                >
                  <span className={styles.worldCircle}>{w === world && <span className={styles.worldDot} />}</span>
                  <span className={styles.worldLabel}>{t(`intel.world.${w}`)}</span>
                </button>
              ))}
            </div>
          ) : <span />}
          {crews.length > 1 && config && (
            <label className={styles.demoPick}>
              <span className={styles.demoPickLabel}>{t('intel.welcome.demoAgent')}</span>
              <select value={activeCrew} onChange={e => onDemoCrewChange?.(e.target.value)}>
                {crews.map(c => (
                  <option key={c.name} value={c.name}>
                    {getTranslatedCrewName(config.agentName, c.name, language, c.displayName)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <div className={styles.scrollArea}>
      <div className={styles.hero}>
        <WelcomeIcon icon={config?.welcomeIcon} />
        <div className={styles.title}>{t('intel.welcome.title')} {welcomeName}</div>
        <div className={styles.subtitle}>{config?.welcomeSubheading || t('intel.welcome.subtitle')}</div>
      </div>

      <div className={styles.questionsLabel}>{t('intel.welcome.quickQuestions')}</div>
      {/* Grouped by topic when the questions carry one: on a live demo the
          presenter has to find "the sales one" in a second, and a dozen
          identical tiles in one grid is exactly what makes that hard
          (task #112). A list with no groups renders as the single grid it
          always was, so no other client's welcome screen moves. */}
      {groups.map(group => (
        <div key={group.label || '_'} className={styles.group}>
          {group.label && (
            <div className={styles.groupTitle}>
              <span className={styles.groupName}>{group.label}</span>
              <span className={styles.groupCount}>{group.items.length}</span>
            </div>
          )}
          <div className={styles.grid}>
            {group.items.map(({ q, i }) => {
              const loc = localizedQuickQuestion(q, language);
              const label = q.textKey ? translations[language][q.textKey] : loc.text;
              const question = q.questionKey ? translations[language][q.questionKey] : loc.question;
              return (
                <button key={i} className={styles.tile} onClick={() => onSend(question, { hidden: true })}>
                  {/* Admin-set questions carry a real emoji to show as-is — that
                      is the whole point of letting someone pick one per question.
                      The hardcoded config path keeps its positional SVG set,
                      unchanged for every agent that hasn't been configured here. */}
                  {usingDbQuestions || q.icon ? (
                    <span className={styles.tileIcon} aria-hidden="true">{q.icon}</span>
                  ) : (
                    <svg className={styles.tileIcon} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      {ICONS[KEY_TO_ICON[i] || 'revenue']}
                    </svg>
                  )}
                  <span className={styles.tileLabel}>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <div className={styles.spacer} />
      </div>

      <div className={styles.attachRow}>
        <AttachmentChips
          items={attachments.pending.map(p => ({
            key: p.localId,
            filename: p.filename,
            kind: p.ref?.kind,
            status: p.status,
            detail: p.status === 'error' ? (p.error || t('chat.fileFailed')) : p.ref?.summary,
          }))}
          onRemove={attachments.remove}
          removeLabel={t('chat.removeFile')}
        />
      </div>
      <div
        className={styles.inputRow}
        onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
        onDrop={e => { e.preventDefault(); if (e.dataTransfer.files?.length) attachments.add(e.dataTransfer.files); }}
      >
        <input
          className={styles.input}
          placeholder={t('intel.welcome.placeholder')}
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) submit(); }}
          onPaste={e => {
            const files = Array.from(e.clipboardData.files || []);
            if (files.length) { e.preventDefault(); attachments.add(files); }
          }}
        />
        {/* Attach + mic — off for a demo where they are noise (features.hideComposerExtras). */}
        {!config?.features.hideComposerExtras && (<>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          style={{ display: 'none' }}
          onChange={e => { if (e.target.files?.length) attachments.add(e.target.files); e.target.value = ''; }}
        />
        <button
          type="button"
          className={styles.attachBtn}
          onClick={() => fileInputRef.current?.click()}
          aria-label={t('chat.attachFile')}
          title={`${t('chat.attachFile')} — ${t('chat.attachHint')}`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
          </svg>
        </button>
        <svg className={styles.micIcon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 19v3" />
        </svg>
        </>)}
        <button className={styles.sendBtn} disabled={(!text.trim() && attachments.ready.length === 0) || attachments.uploading} onClick={submit} aria-label={t('intel.welcome.send')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" /></svg>
        </button>
      </div>
      <div className={styles.hint}>{t('intel.welcome.hint')}</div>
    </div>
  );
}

/** The agent's own welcome icon, as the simple chat shows it: a logo image or an emoji; the Aspect mark when it has neither. */
function WelcomeIcon({ icon }: { icon?: string }) {
  if (icon && (icon.startsWith('/') || icon.startsWith('http'))) {
    return <img src={icon} alt="" className={styles.iconImage} />;
  }
  return icon ? <span className={styles.icon}>{icon}</span> : <span className={styles.mark}>✦</span>;
}
