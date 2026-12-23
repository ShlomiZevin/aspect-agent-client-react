/**
 * Aspect Management 2 at /aspect/management-2 — Itzik's own management platform, ported into
 * the platform (server: aspect-agent-server/aspect-management-2/README.md).
 *
 * Sign-in is the platform's own on project `aspect`, like the first management tool. Everything
 * inside renders under the `.am2` root: its stylesheet is scoped to it, so nothing leaks into the
 * rest of the app. Hebrew, right-to-left.
 */
import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SignInMethods, useSession } from '../auth';
import type { Session, SignInConfig } from '../auth';
import { translations } from '../i18n/translations';
import { Routes, Route, Navigate } from './router';
import { AuthProvider, useAuth } from './auth';
import { Shell } from './components/Shell';
import { Cockpit } from './pages/Cockpit';
import { Portal } from './pages/Portal';
import { Customers, CustomerPage } from './pages/Customers';
import { Projects, ProjectPage } from './pages/Projects';
import { Tasks } from './pages/Tasks';
import { Timesheet } from './pages/Timesheet';
import { People, EmployeePage } from './pages/People';
import { Profitability } from './pages/Profitability';
import { Leads, Pipeline, Quotes } from './pages/Sales';
import { Audit } from './pages/Audit';
import { Admin } from './pages/Admin';
import { Settings } from './pages/Settings';
import { QuickReport } from './pages/QuickReport';
import { MyAi } from './pages/MyAi';
import './styles.css';

// An Aspect employee's sign-in account lives on the Aspect project.
const TENANT = 'aspect';
const FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700;800&family=Manrope:wght@500;700;800&display=swap';
// The sign-in stays shut, offering the password form, if its config cannot be read.
const FALLBACK: SignInConfig = { enabled: true, purpose: 'gate', google: false, password: true, clientId: '' };
const he = (key: string) => translations.he[key] ?? translations.en[key] ?? key;

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } });

export function Management2Route() {
  const { session, config, loading, signIn, signOut } = useSession(TENANT);

  useEffect(() => {
    if (!document.querySelector(`link[href="${FONTS_HREF}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONTS_HREF;
      document.head.appendChild(link);
    }
    const previousTitle = document.title;
    document.title = 'Aspect AI';
    // Aspect's mark in the tab: the shared index.html ships Lybi's, and only the aspect site's build swaps it.
    const icon = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    const previousIcon = icon?.href;
    if (icon) icon.href = '/img/aspect-favicon.png';
    return () => {
      document.title = previousTitle;
      if (icon && previousIcon) icon.href = previousIcon;
    };
  }, []);

  return (
    <div className="am2" dir="rtl" lang="he">
      {loading ? <p className="empty">טוען…</p> : session
        ? <QueryClientProvider client={qc}><AuthProvider session={session} signOut={signOut}><App /></AuthProvider></QueryClientProvider>
        : <SignIn config={config ?? FALLBACK} onSignedIn={signIn} />}
    </div>
  );
}

function SignIn({ config, onSignedIn }: { config: SignInConfig; onSignedIn: (s: Session) => void }) {
  return (
    <div className="login">
      <div className="brand"><i>A</i>Aspect AI</div>
      <SignInMethods
        tenant={TENANT}
        // A Google button with no OAuth client id cannot sign anyone in; offer only the password form then.
        config={{ ...config, google: config.google && Boolean(config.clientId) }}
        onSignedIn={onSignedIn}
        t={he}
        googleLocale="he"
        describeError={() => 'שם המשתמש או הסיסמה שגויים'}
        emailPlaceholder=""
      />
      <p className="note">אין לך משתמש? פנה למנהל המערכת.</p>
    </div>
  );
}

function App() {
  const { can } = useAuth();
  return <Routes><Route path="report" element={<QuickReport />} /><Route path="login" element={<Navigate to="/" replace />} /><Route element={<Shell />}>
    <Route index element={<Navigate to={can('ops.read.all') ? '/cockpit' : '/my'} replace />} />
    <Route path="cockpit" element={<Cockpit />} /><Route path="my" element={<Portal />} />
    <Route path="customers" element={<Customers />} /><Route path="customers/:id" element={<CustomerPage />} />
    <Route path="projects" element={<Projects />} /><Route path="projects/:id" element={<ProjectPage />} />
    <Route path="tasks" element={<Tasks />} /><Route path="tasks/:taskId" element={<Tasks />} />
    <Route path="time" element={<Timesheet />} />
    <Route path="people" element={<People />} /><Route path="people/:id" element={<EmployeePage />} />
    <Route path="profit" element={<Profitability />} />
    <Route path="leads" element={<Leads />} /><Route path="pipeline" element={<Pipeline />} /><Route path="quotes" element={<Quotes />} />
    <Route path="audit" element={<Audit />} /><Route path="admin" element={<Admin />} /><Route path="settings" element={<Settings />} />
    <Route path="my-ai" element={<MyAi />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Route></Routes>;
}
