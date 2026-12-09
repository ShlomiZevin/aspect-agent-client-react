import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAgentConfig } from '../agents/agentRegistry';
import { getBaseURL } from '../services/api';
import { SignInGate, ALL_TENANT } from '../auth';
import type { SignedInAs } from '../auth';
import styles from './AspectAllAgentsPage.module.css';

/**
 * /aspect/all — every Aspect agent on one page (task #123).
 *
 * Signed in, not secret: only an account that opens every project (us, Itzik)
 * gets past the gate, and that sign-in then carries into every agent linked
 * from here — see ALL_TENANT in auth/useSession.ts. Marked noindex all the same.
 *
 * The list comes from the server (/api/admin/intelligence/agents): the agents
 * that have an Aspect Intelligence, so a new customer shows up here as soon as
 * it has one, and other platforms' agents in the same database never do.
 * Each card says what the client is and how far its data runs, so a name alone
 * ("what's Teva Naot?") is never the only clue.
 */

interface AspectAgent {
  slug: string;
  name: string;
  about: string;
  demo: boolean;
  intelligence: boolean;
}

const LOGOS_WITH_OWN_FRAME = new Set(['thestock', 'hypertoy']);

function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

export function AspectAllAgentsPage() {
  useEffect(() => {
    document.title = 'All agents';
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.appendChild(robots);
    return () => { robots.remove(); };
  }, []);

  return (
    <SignInGate tenant={ALL_TENANT} agentName="Aspect" required>
      {(signedInAs, signOut) => <AllAgents signedInAs={signedInAs} signOut={signOut} />}
    </SignInGate>
  );
}

function AllAgents({ signedInAs, signOut }: { signedInAs: SignedInAs | null; signOut: () => void }) {
  const [agents, setAgents] = useState<AspectAgent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [lastData, setLastData] = useState<Record<string, string | null>>({});

  useEffect(() => {
    const base = getBaseURL();
    fetch(`${base}/api/admin/intelligence/agents`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(body => {
        const list: AspectAgent[] = body.agents ?? [];
        setAgents(list);
        // Each card fills in its data date on its own; one schema failing
        // leaves only its own line blank. One retry: a dozen lookups at once
        // can trip a transient error.
        const loadInfo = (slug: string, retry: boolean) => {
          fetch(`${base}/api/admin/data-loader/${slug}/data-info`)
            .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
            .then(info => setLastData(prev => ({ ...prev, [slug]: info.lastDataDate ?? null })))
            .catch(() => { if (retry) setTimeout(() => loadInfo(slug, false), 1500); });
        };
        for (const a of list) loadInfo(a.slug, true);
      })
      .catch(() => setFailed(true));
  }, []);

  const renderCard = (agent: AspectAgent) => {
    const { slug, name, about, intelligence } = agent;
    const config = getAgentConfig(slug);
    const last = lastData[slug];
    const intelligencePath = `/${slug}/intelligence`;
    const chatPath = `/${slug}`;
    return (
      <div key={slug} className={styles.card}>
        <Link to={intelligence ? intelligencePath : chatPath} className={styles.cardMain}>
          {config && LOGOS_WITH_OWN_FRAME.has(slug) ? (
            <img src={config.logo.src} alt={config.logo.alt} className={styles.logoFramed} />
          ) : (
            <div className={styles.logoTile}>
              {config
                ? <img src={config.logo.src} alt={config.logo.alt} className={styles.logo} />
                : <span className={styles.logoInitials}>{name.slice(0, 2).toUpperCase()}</span>}
            </div>
          )}
          <div className={styles.cardContent}>
            <h3>{config?.displayName ?? name}</h3>
            <p className={styles.about}>{about}</p>
            {last && <p className={styles.dataLine}>Data through {formatDate(last)}</p>}
          </div>
        </Link>
        <div className={styles.actions}>
          {intelligence && (
            <Link to={intelligencePath} className={`${styles.action} ${styles.primary}`}>Intelligence</Link>
          )}
          <Link to={chatPath} className={styles.action}>Chat</Link>
        </div>
      </div>
    );
  };

  const clients = agents?.filter(a => !a.demo) ?? [];
  const demos = agents?.filter(a => a.demo) ?? [];

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1>All agents</h1>
        <p className={styles.subtitle}>Every Aspect agent, in one place.</p>
        {signedInAs && (
          <p className={styles.signedIn}>
            {signedInAs.name} · <button type="button" className={styles.signOut} onClick={signOut}>Sign out</button>
          </p>
        )}
      </header>

      {failed && <p className={styles.sectionNote}>The list could not be loaded. Refresh the page to try again.</p>}

      {clients.length > 0 && (
        <section className={styles.section}>
          <h2>Clients</h2>
          <p className={styles.sectionNote}>Intelligence over the client's real data, loaded nightly.</p>
          <div className={styles.grid}>{clients.map(renderCard)}</div>
        </section>
      )}

      {demos.length > 0 && (
        <section className={styles.section}>
          <h2>Demos</h2>
          <div className={styles.grid}>{demos.map(renderCard)}</div>
        </section>
      )}
    </div>
  );
}
