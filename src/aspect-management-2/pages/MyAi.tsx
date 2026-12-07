/**
 * "ה-AI שלי" — connect your own AI (Claude Code, Codex, Claude, ChatGPT) to the tool.
 * The server hands out this person's link and ready-to-paste prompts (server aspect-management-2/mcp.js).
 * Written for a non-technical user: per app, one copy button and two short steps.
 */
import { useState, type ReactNode } from 'react';
import { useApi } from '../hooks';
import { Loading, ErrorBox } from '../components/ui';

interface Link { link: string; claudeCode: string; codex: string }

type AppKey = 'claudeCode' | 'codex' | 'claude' | 'chatgpt';
const APPS: { key: AppKey; label: string }[] = [
  { key: 'claudeCode', label: 'Claude Code' },
  { key: 'codex', label: 'Codex' },
  { key: 'claude', label: 'Claude (אתר / אפליקציה)' },
  { key: 'chatgpt', label: 'ChatGPT' },
];

const EXAMPLES = ['תדווח לי 3 שעות היום על הלקוח שופרסל, אפיון', 'מה מתעכב השבוע ומי אחראי?', 'תפתח לקוח חדש בשם "מגה" ופרויקט הטמעה עבורו', 'מי לא דיווח שעות בשבוע שעבר?'];

async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* fall back below */ }
  const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return <button className="btn pri" style={{ height: 48, fontSize: 16, minWidth: 190, justifyContent: 'center' }}
    onClick={async () => { await copyText(text); setDone(true); setTimeout(() => setDone(false), 2000); }}>
    {done ? 'הועתק ✓' : label}
  </button>;
}

/* English menu names inside a Hebrew sentence: each one isolated (<bdi>), or the browser's bidi
 * reordering shows "A ← B" runs backwards. */
const En = ({ children }: { children: ReactNode }) => <b><bdi>{children}</bdi></b>;
const Path = ({ items }: { items: string[] }) => <>{items.map((x, i) => <span key={x}>{i > 0 && ' ← '}<En>{x}</En></span>)}</>;

const Step = ({ n, children }: { n: number; children: ReactNode }) =>
  <li style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 14 }}>
    <b style={{ flex: '0 0 28px', height: 28, borderRadius: 14, background: 'var(--ink)', color: 'var(--bg)', display: 'grid', placeItems: 'center' }}>{n}</b>
    <div style={{ paddingTop: 2, minWidth: 0 }}>{children}</div>
  </li>;

export function MyAi() {
  const { data, isLoading, error } = useApi<Link>('/mcp-link');
  const [app, setApp] = useState<AppKey>('claudeCode');
  if (isLoading) return <Loading />; if (error) return <ErrorBox error={error} />;
  const d = data!;
  const name = APPS.find(a => a.key === app)!.label;

  return <>
    <h1>ה-AI שלי</h1>
    <p className="sub">מחברים פעם אחת, ומאז פשוט מבקשים מה-AI: לדווח שעות, לפתוח משימה, לעדכן לקוח, לשאול מה קורה.</p>

    <div className="tabs">{APPS.map(a => <button key={a.key} className={app === a.key ? 'on' : ''} onClick={() => setApp(a.key)}>{a.label}</button>)}</div>

    <div className="card" style={{ maxWidth: 720 }}>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {app === 'claudeCode' || app === 'codex' ? <>
          <Step n={1}><CopyButton text={d[app]} label="העתק הודעה" /></Step>
          <Step n={2}>מדביקים ב-{name} ושולחים. אם הוא מבקש אישור – מאשרים, ואם אומר לפתוח אותו מחדש – פותחים.</Step>
          <Step n={3}>זהו. מעכשיו מבקשים ממנו מה שרוצים.</Step>
        </> : <>
          <Step n={1}><CopyButton text={d.link} label="העתק קישור" /></Step>
          <Step n={2}>{app === 'claude'
            ? <>ב-Claude: <Path items={['הגדרות', 'Connectors', 'Add custom connector']} />. בשם כותבים <En>Aspect</En>, ובכתובת מדביקים את הקישור.</>
            : <>ב-ChatGPT: <Path items={['הגדרות', 'Apps & Connectors', 'Advanced']} />, מדליקים <En>Developer mode</En>, ואז <En>Create</En>. בשם כותבים <En>Aspect</En>, בכתובת מדביקים את הקישור, וב-<bdi>Authentication</bdi> בוחרים <En>No authentication</En>.</>}
          </Step>
          <Step n={3}>{app === 'claude' ? 'פותחים שיחה חדשה ומבקשים מה שרוצים.' : 'בשיחה חדשה בוחרים את Aspect (בכפתור +) ומבקשים מה שרוצים.'}</Step>
        </>}
      </ol>
    </div>

    <h3 style={{ marginTop: 24 }}>למשל</h3>
    <div className="row" style={{ gap: 8 }}>{EXAMPLES.map(e => <span key={e} className="tag">{e}</span>)}</div>

    <p className="note" style={{ marginTop: 24, maxWidth: 720 }}>הקישור אישי: ה-AI עובד בשמך ועם ההרשאות שלך, וכל פעולה נרשמת ביומן. שומרים עליו כמו על סיסמה ולא שולחים לאף אחד.</p>
  </>;
}
