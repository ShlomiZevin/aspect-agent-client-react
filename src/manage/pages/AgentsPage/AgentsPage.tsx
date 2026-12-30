/**
 * "סוכנים" (#1118) — every agent of the environment, one row each (every-agent
 * managers only; the same list in every scope):
 *   סוכן            its name + open in the Builder
 *   גרסה שפורסמה    which version customers get, when it was published, and
 *                  whether the active version has changes not published yet
 *   מספרי וואטסאפ   each number: the number's default agent, or conversations
 *                  routed to it for certain people
 *   משתמשי דמו      how many; a click opens the list with their sign-in links
 *   ערוצים נוספים   site chat / voice, when connected in practice
 *   השיחה האחרונה   when and in which channel
 * Search by name or phone number; filters by published, WhatsApp and demo users.
 * Data: GET /api/manage/agents-overview (builder/services/agentsOverview.js).
 * Look: the center's own table, filters and channel marks — no design round.
 */

import { useEffect, useState } from 'react';
import type { ManageAgentRow, ManageAgentsResponse } from '../../../types/manage';
import { manageService } from '../../../services/manageService';
import { IconExternal, IconRefresh } from '../../icons';
import { COPY } from '../../copy';
import { agoText, shortWhen } from '../../when';
import { builderHref } from '../../links';
import { ChannelMark } from '../ConversationsPage/ChannelMark';
import { DemoUsersModal } from './DemoUsersModal';
import { AGENTS_COPY as C } from './agentsCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import v from '../ConversationsPage/ConversationsPage.module.css';
import f from '../ModelUsagePage/ModelUsagePage.module.css';
import s from './AgentsPage.module.css';

type YesNo = '' | 'yes' | 'no';
const keeps = (want: YesNo, has: boolean) => !want || (want === 'yes') === has;

/** Digits as WhatsApp writes them: 050… and +972 50… are the same phone. */
const digits = (t: string) => t.replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '972');

function matches(a: ManageAgentRow, typed: string): boolean {
  const q = typed.trim().toLowerCase();
  if (!q) return true;
  if (a.name.toLowerCase().includes(q) || a.slug.toLowerCase().includes(q)) return true;
  // A phone: only digits and what phones are written with.
  if (!/^[\d\s+()-]+$/.test(q)) return false;
  const d = digits(q);
  const plain = q.replace(/\D/g, '');
  if (!plain) return false;
  return (a.whatsapp || []).some(n => [n.phone || '', ...n.routedPhones].some(x => {
    const phone = x.replace(/\D/g, '');
    return phone.includes(d) || phone.includes(plain);
  }));
}

function Filter({ words, value, onChange }: { words: { label: string; yes: string; no: string }; value: YesNo; onChange: (x: YesNo) => void }) {
  return (
    <label className={s.filter}>
      <span>{words.label}</span>
      <select className={f.select} value={value} onChange={e => onChange(e.target.value as YesNo)}>
        <option value="">{C.any}</option>
        <option value="yes">{words.yes}</option>
        <option value="no">{words.no}</option>
      </select>
    </label>
  );
}

function Row({ a, now, onDemo }: { a: ManageAgentRow; now: Date; onDemo: (a: ManageAgentRow) => void }) {
  return (
    <tr className={s.row}>
      <td className={s.cAgent}>
        <span className={s.name} dir="auto" title={a.name}>{a.name}</span>
        <a className={s.builder} href={builderHref(a.slug)} target="_blank" rel="noreferrer">
          {C.openBuilder} <IconExternal size={12} />
        </a>
      </td>
      <td className={s.cPublished} data-label={C.colPublished}>
        {!a.published ? <span className={s.muted}>{C.notPublished}</span> : (
          <>
            <span className={s.line}><b>{C.version(a.published.version)}</b> · {a.published.at ? shortWhen(a.published.at, now) : C.dateUnknown}</span>
            {a.unpublishedChanges && <span className={s.pending}>{C.pending}</span>}
          </>
        )}
      </td>
      <td className={s.cWhatsApp} data-label={C.colWhatsApp}>
        {!a.whatsapp ? <span className={s.muted}>{C.unread}</span>
          : !a.whatsapp.length ? <span className={s.muted}>—</span>
            : a.whatsapp.map(n => (
              <span key={n.phoneNumberId} className={s.number}>
                <span className={s.phone} dir="ltr" title={n.name || undefined}>{n.phone || n.phoneNumberId}</span>
                <span className={s.muted} title={n.routedPhones.length ? n.routedPhones.map(x => `\u2066+${x}\u2069`).join('\n') : undefined}>
                  {[n.isDefault && C.isDefault, n.routedPhones.length > 0 && C.routed].filter(Boolean).join(' · ')}
                </span>
              </span>
            ))}
      </td>
      <td className={s.cDemo} data-label={C.colDemo}>
        {a.demoUsers == null ? <span className={s.muted}>{C.unread}</span>
          : !a.demoUsers ? <span className={s.muted}>0</span>
            : <button type="button" className={s.demo} title={C.demoOpen} onClick={() => onDemo(a)}>{a.demoUsers.toLocaleString('he-IL')}</button>}
      </td>
      <td className={s.cChannels} data-label={C.colChannels}>
        {!a.channels ? <span className={s.muted}>{C.unread}</span>
          : !a.channels.length ? <span className={s.muted}>—</span>
            : <span className={s.marks}>{a.channels.map(c => <ChannelMark key={c} channel={c} />)}</span>}
      </td>
      <td className={s.cLast} data-label={C.colLast}>
        {!a.lastConversation ? <span className={s.muted}>{a.channels ? '—' : C.unread}</span> : (
          <span className={s.marks}>
            <span className={s.line}>{shortWhen(a.lastConversation.at, now)}</span>
            <ChannelMark channel={a.lastConversation.channel} />
          </span>
        )}
      </td>
    </tr>
  );
}

export function AgentsPage() {
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState(-1);
  const [now, setNow] = useState(() => new Date());
  const [data, setData] = useState<ManageAgentsResponse | null>(null);
  const [error, setError] = useState(false);
  const [typed, setTyped] = useState('');
  const [published, setPublished] = useState<YesNo>('');
  const [whatsapp, setWhatsapp] = useState<YesNo>('');
  const [demo, setDemo] = useState<YesNo>('');
  const [open, setOpen] = useState<ManageAgentRow | null>(null);
  const loading = settled !== tick;

  useEffect(() => {
    let alive = true;
    manageService.getAgents()
      .then(r => { if (alive) { setData(r); setError(false); setNow(new Date()); } })
      .catch(() => { if (alive) setError(true); })
      .finally(() => { if (alive) setSettled(tick); });
    return () => { alive = false; };
  }, [tick]);

  const shown = (data?.agents || []).filter(a => matches(a, typed)
    && keeps(published, !!a.published) && keeps(whatsapp, !!a.whatsapp?.length) && keeps(demo, !!a.demoUsers));

  return (
    <div className={u.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={p.title}>{C.title}</h1>
        </div>
        <div className={p.controls}>
          <button type="button" className={p.refresh} onClick={() => setTick(n => n + 1)} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.updated} {data ? agoText(data.checkedAt, now) : '…'}</span>
          </button>
        </div>
      </header>

      <div className={v.filters}>
        <input className={v.search} value={typed} onChange={e => setTyped(e.target.value)}
          placeholder={C.searchPlaceholder} aria-label={C.searchPlaceholder} dir="auto" />
        <Filter words={C.published} value={published} onChange={setPublished} />
        <Filter words={C.whatsapp} value={whatsapp} onChange={setWhatsapp} />
        <Filter words={C.demo} value={demo} onChange={setDemo} />
      </div>

      {!data ? (
        <div className={p.message}>{error ? COPY.loadFailed : COPY.loading}</div>
      ) : (
        <section className={`${p.card} ${u.card} ${loading ? p.stale : ''}`}>
          <header className={p.cardHead}>
            <h2 className={p.cardTitle}>{C.title} <span className={p.count}>({shown.length.toLocaleString('he-IL')})</span></h2>
          </header>
          <div className={p.tableWrap}>
            <table className={`${u.table} ${s.table}`}>
              <thead>
                <tr>
                  <th className={s.cAgent}>{C.colAgent}</th>
                  <th className={s.cPublished}>{C.colPublished}</th>
                  <th className={s.cWhatsApp}>{C.colWhatsApp}</th>
                  <th className={s.cDemo}>{C.colDemo}</th>
                  <th className={s.cChannels}>{C.colChannels}</th>
                  <th className={s.cLast}>{C.colLast}</th>
                </tr>
              </thead>
              <tbody>
                {!shown.length ? <tr className={u.emptyRow}><td colSpan={6}>{C.empty}</td></tr>
                  : shown.map(a => <Row key={a.id} a={a} now={now} onDemo={setOpen} />)}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {open && <DemoUsersModal agent={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
