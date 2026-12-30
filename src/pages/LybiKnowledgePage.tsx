import { useEffect } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';

type KnowledgePage = {
  path: string;
  icon: string;
  title: string;
  desc: string;
  slides?: number;
  /** A static page under public/ (opened with a real page load, not a route). */
  file?: true;
  /** Not published on lybi.ai (see scripts/firebase-lybi-ai-config.cjs), so not listed there either. */
  internal?: true;
};

const ALL_PAGES: KnowledgePage[] = [
  { path: '/lybi-site/inside-an-organization/', icon: '🧩', title: 'איך Lybi נכנסת לארגון שכבר יש לו סוכנים', desc: 'הסוכן של הארגון (למשל Wonderful) ממשיך לדבר, ו-Lybi היא המוח. הסבר פשוט בתמונות, אפשר להוריד כ-PDF', file: true, internal: true },
  { path: '/lybi-site/data-map/', icon: '🗺️', title: 'מה ליבי שומרת – מפה פשוטה', desc: 'איך נשמרות השיחות ותהליכי החשיבה, בלי מונחים טכניים. אפשר להוריד כ-PDF', file: true, internal: true },
  { path: '/lybi-site/data-model/', icon: '🗂️', title: 'הישויות של ליבי – המסמך הפנימי', desc: 'סוכנים, שיחות, תהליך החשיבה, ידע ותקלות, ואיך הכול מתחבר. אפשר להוריד כ-PDF', file: true, internal: true },
  { path: '/lybi-site/models-guide/', icon: '🧭', title: 'איך לעבוד עם כמה מודלים יחד', desc: 'הסוכן שלכן פונה ישירות ל-OpenAI: מפתחות אישיים דרך ה-MCP, ניסוח עם GPT, עיצוב שמתחיל מתמונה, והוצאות', file: true },
  { path: '/lybi/why-lybi', icon: '🧠', title: 'למה Lybi בונה מוח, לא גרף', desc: 'למה מוח, איך הוא עובד, ולמה קשה להעתיק אותו.' },
  { path: '/lybi/technology', icon: '⚙️', title: 'Adaptive Reasoning Runtime — how it works', desc: 'Runtime spec: signal-driven context, the Cortex (thinker→talker), SAG vs RAG, and per-turn prompt synthesis' },
  { path: '/lybi/banking-deck', icon: '🏦', title: 'Banking Deck', desc: 'Hila’s banking deck — all 14 slides, plus notes and a suggested version' },
  { path: '/lybi/decision-research', icon: '🔬', title: 'מחקר — איך לומדים מה מוביל לסגירה', desc: 'לגלות אילו מצבים לא-גלויים של אנשים מובילים לסגירה, ומה כדאי לעשות בכל מצב' },
  { path: '/lybi/brain', icon: '🧠', title: 'We Build Brains, Not Chatbots', desc: 'Our edge: each addon maps to a real human brain region — memory, planning, voice', slides: 7 },
  { path: '/lybi/llm-guide', icon: '🤖', title: 'How AI Actually Works', desc: 'What is an LLM, why it doesn\'t "follow" instructions, and what to expect', slides: 14 },
  { path: '/lybi/kb-vs-triggered', icon: '📁', title: 'KB vs Triggered Context', desc: 'When to use Knowledge Base and when to use Triggered Context', slides: 3 },
  { path: '/lybi/how-we-build', icon: '🔧', title: 'How We Build Agents', desc: 'Crews, chain steps, personas, and how it all fits together', slides: 9 },
  { path: '/lybi/chain', icon: '⛓️', title: 'Chain Architecture', desc: 'The full message pipeline — every step, timing, and where issues happen' },
  { path: '/lybi/crew-builder', icon: '🛠️', title: 'Agent Builder', desc: 'Interactive mockup — chain, fields, memory, triggered context' },
  { path: '/lybi/infrastructure', icon: '☁️', title: 'Infrastructure', desc: 'Cloud, database, LLM providers, DevOps, AI-powered development' },
  { path: '/lybi/readiness', icon: '🛡️', title: 'שאלון בדיקת נאותות — מענה טכני', desc: 'מענה לשאלון קופת חולים / בנק — ארכיטקטורה, אבטחת מידע, אינטגרציה, יתירות ולוגים' },
  { path: '/lybi/architecture', icon: '🏗️', title: 'ארכיטקטורה', desc: 'תרשים מערכת + מנוע השיחה (Builder v2.0) — קליינט, שרת, מסדי נתונים וספקי LLM' },
  { path: '/lybi/cost', icon: '🧮', title: 'Cost per Interaction', desc: 'Pricing tool — LLM cost per interaction by agent complexity' },
  { path: '/lybi/installation', icon: '🚀', title: 'Installation — What to Answer', desc: 'Internal: when a customer asks about installation — the answer, the conditions, the red flags' },
  { path: '/lybi/support', icon: '🛟', title: 'Support — What to Answer', desc: 'Internal: hourly on-call developer, bank of hours, coverage and SLA' },
  { path: '/lybi/backlog', icon: '📋', title: 'Tech Backlog', desc: '14 items to production-ready — DevOps, security, architecture, integrations' },
  { path: '/lybi/about/shlomi', icon: '👤', title: 'About Shlomi Zevin', desc: 'CTO — 20+ years in tech, AI agents, startup speed' },
];

const ON_LYBI_AI = /(^|\.)lybi\.ai$/.test(window.location.hostname);
const PAGES = ALL_PAGES.filter(p => !(p.internal && ON_LYBI_AI));

function PageLink({ page, style, hover, children }: { page: KnowledgePage; style: CSSProperties; hover?: boolean; children: ReactNode }) {
  const props = {
    style,
    onMouseEnter: hover ? (e: MouseEvent<HTMLElement>) => { e.currentTarget.style.borderColor = '#680662'; } : undefined,
    onMouseLeave: hover ? (e: MouseEvent<HTMLElement>) => { e.currentTarget.style.borderColor = '#E7E5E4'; } : undefined,
  };
  return page.file
    ? <a href={page.path} {...props}>{children}</a>
    : <Link to={page.path} {...props}>{children}</Link>;
}

export function LybiKnowledgePage() {
  useEffect(() => {
    document.title = 'Knowledge Base | Lybi';
  }, []);

  return (
    <div style={{
      fontFamily: "'DM Sans', sans-serif",
      background: '#FAF7F7',
      color: '#1C1917',
      minHeight: '100vh',
      overflow: 'auto',
    }}>
      <nav style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(250,247,247,0.95)', backdropFilter: 'blur(8px)',
        borderBottom: '1px solid rgba(0,0,0,0.06)',
      }}>
        <div style={{ maxWidth: 640, margin: '0 auto', padding: '14px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link to="/lybi" style={{ display: 'inline-block', textDecoration: 'none' }}>
            <img src="/img/lybi-logo-transparent.png" alt="Lybi" style={{ height: 32, width: 'auto' }} />
          </Link>
          <span style={{ fontSize: 10, fontWeight: 500, letterSpacing: '0.1em', textTransform: 'uppercase' as const, color: '#680662', background: 'rgba(104,6,98,0.06)', padding: '4px 10px', borderRadius: 4 }}>Knowledge</span>
        </div>
      </nav>

      <div style={{ maxWidth: 640, margin: '0 auto', padding: '60px 24px 80px' }}>
        <p style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: '#680662', margin: '0 0 8px' }}>Lybi Knowledge Base</p>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 42, fontWeight: 400, lineHeight: 1.15, color: '#1C1917', margin: '0 0 32px' }}>
          Learn how we build AI agents
        </h1>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {PAGES.map(p => (
            <PageLink key={p.path} page={p} hover style={{
              display: 'flex', alignItems: 'center', gap: 16,
              padding: '18px 22px', background: '#ffffff', border: '1px solid #E7E5E4',
              borderRadius: 12, textDecoration: 'none', color: 'inherit',
              transition: 'all 0.15s',
            }}>
              <span style={{ fontSize: 28, flexShrink: 0 }}>{p.icon}</span>
              <div style={{ flex: 1 }}>
                <div dir="auto" style={{ fontSize: 15, fontWeight: 600, color: '#1C1917', textAlign: 'left' }}>{p.title}</div>
                <div dir="auto" style={{ fontSize: 13, color: '#78716C', marginTop: 2, textAlign: 'left' }}>{p.desc}</div>
              </div>
              {p.slides && <span style={{ fontSize: 11, color: '#a8a29e', flexShrink: 0 }}>{p.slides} slides</span>}
              <span style={{ color: '#D6D3D1', fontSize: 16, flexShrink: 0 }}>→</span>
            </PageLink>
          ))}
        </div>

        <div style={{ marginTop: 32, paddingTop: 24, borderTop: '1px solid #E7E5E4', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <p style={{ fontSize: 11, color: '#a8a29e', margin: 0 }}>Direct links</p>
          {PAGES.map(p => (
            <div key={p.path} style={{ fontSize: 12, color: '#78716C' }}>
              <span>{p.icon} </span>
              <PageLink page={p} style={{ color: '#680662', textDecoration: 'none' }}>{p.internal ? window.location.host : 'lybi.ai'}{p.path}</PageLink>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
