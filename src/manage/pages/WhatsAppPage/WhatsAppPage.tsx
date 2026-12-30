/**
 * "WhatsApp" (#1037) — which AI agent answers each of the environment's
 * WhatsApp numbers. Every-agent grant only (pages.ts `allOnly`; the server
 * refuses anyone else); the same in either scope. Design: concept A
 * "switchboard" (lybi-website/art-source/ui/whatsapp-numbers/
 * a2-switchboard-sunburst.jpg) + concept C's history timeline + the switch
 * window (modal-switch-flare.jpg).
 *
 *   a number   one card per number from Meta (name, phone, Meta's status,
 *              Meta's quality when it has one), joined by a line to who
 *              answers: an agent (solid line) or "רק מענה אוטומטי" (dashed).
 *              The answering side opens PickAgentModal.
 *   a change   always asks the server first: Save sends without `confirm`;
 *              409 confirm_needed → SwitchConfirmModal with the server's own
 *              warning; "כן" sends again with confirm. Then everything reloads.
 *   templates  per number, the templates sent when the customer hasn't
 *              written for over a day (#1094) — Meta's status on each; the
 *              window TemplatesModal ticks them.
 *   phones     per number, customers' phones answered by another agent
 *              (#1092): every other phone goes to the number's agent. Add /
 *              change in PhoneMatchModal, remove after ConfirmModal.
 *   history    the latest changes, newest first.
 * Nothing resizes: the notice line is reserved; a running change disables
 * its card in place. Numbers are Meta's: nothing here adds or removes one.
 * Data: /api/manage/whatsapp (builder/routes/manageRoute.js → whatsappWebhook/numbers.js).
 */

import { useEffect, useMemo, useState } from 'react';
import type { WhatsAppChange, WhatsAppConfirmNeeded, WhatsAppNumber, WhatsAppPhoneMatch, WhatsAppResponse } from '../../../types/manage';
import { ManageApiError, manageService } from '../../../services/manageService';
import type { ManagePageProps } from '../../pages';
import {
  IconAgent, IconAlert, IconAutoReply, IconClock, IconPerson, IconPlug, IconPlus, IconRefresh, IconSwap, IconTeam, IconTrash, IconWhatsApp,
} from '../../icons';
import { COPY } from '../../copy';
import { agoText, shortWhen } from '../../when';
import { ConfirmModal } from '../../components/ConfirmModal/ConfirmModal';
import { PhoneMatchModal, PickAgentModal, SwitchConfirmModal, TeamPhonesModal, TemplatesModal } from './WhatsAppModals';
import { WA, customerPhone, numberName, qualityPill, statusPill, teamPhone, templatePill, waErrorText, waLoadText } from './whatsAppCopy';
import p from '../CustomerProblemsPage/CustomerProblemsPage.module.css';
import u from '../UsersPage/UsersPage.module.css';
import w from './WhatsAppPage.module.css';

type Notice = { text: string; bad?: boolean };
type Confirm = { number: WhatsAppNumber; agentId: string | null; current: string; warning: string };

const TONE = { ok: w.toneOk, warn: w.toneWarn, bad: w.toneBad, neutral: w.toneNeutral };

// ─── A number on the switchboard ──────────────────────────────────

function NumberRow({ n, busy, now, onPick }: { n: WhatsAppNumber; busy: boolean; now: Date; onPick: () => void }) {
  const status = statusPill(n.status);
  const quality = qualityPill(n.quality);
  const archived = !!n.agent?.archived;
  const on = !!n.agent && !archived;
  const tip = n.agent && n.connectedAt ? WA.connectedTip(shortWhen(n.connectedAt, now), n.connectedBy) : undefined;

  return (
    <li className={w.row}>
      <div className={w.numberCard}>
        <span className={w.waIcon} aria-hidden><IconWhatsApp size={22} /></span>
        <span className={w.numberText}>
          {n.name && <span className={w.numberName} dir="auto" title={n.name}>{n.name}</span>}
          <span className={`${w.phone} ${n.name ? '' : w.phoneMain}`} dir="ltr">{n.displayPhone || n.phoneNumberId}</span>
        </span>
        <span className={w.pills}>
          {quality && <span className={`${w.pill} ${TONE[quality.tone]}`} title={quality.tip}>{quality.text}</span>}
          {status && <span className={`${w.pill} ${TONE[status.tone]}`} title={status.tip}>{status.text}</span>}
        </span>
      </div>

      <div className={`${w.wire} ${on ? w.wireOn : w.wireOff}`} title={on ? WA.wireOn : WA.wireOff} aria-hidden>
        <span className={`${w.node} ${w.nodeNumber}`}><IconPlug size={15} /></span>
        <span className={w.line} />
        <span className={`${w.node} ${w.nodeAgent}`}><IconPlug size={15} /></span>
      </div>

      <button type="button" className={`${w.agentCard} ${n.agent ? '' : w.agentCardOff}`} onClick={onPick} disabled={busy}
        title={archived ? WA.archivedTip : n.agent ? tip : WA.autoReplyTip} aria-label={`${WA.changeTip}: ${n.agent ? n.agent.name : WA.autoReply}`}>
        {n.agent ? (
          <>
            <span className={`${w.agentIcon} ${archived ? w.agentIconArchived : ''}`} aria-hidden><IconAgent size={20} /></span>
            <span className={w.agentName} dir="auto">{n.agent.name}</span>
            {archived && <span className={`${w.pill} ${w.toneWarn}`}>{WA.archived}</span>}
          </>
        ) : (
          <>
            <span className={`${w.agentIcon} ${w.agentIconOff}`} aria-hidden><IconAutoReply size={20} /></span>
            <span className={`${w.agentName} ${w.agentNameOff}`}>{WA.autoReply}</span>
          </>
        )}
        <span className={w.changeChip}>
          {busy ? <IconRefresh size={13} className={p.spin} /> : <IconSwap size={13} />}
          {n.agent ? WA.change : WA.connect}
        </span>
      </button>
    </li>
  );
}

// ─── Customers' phones with their own agent (#1092) ───────────────

/**
 * One number's matched phones — design a1-phones-sunburst: "every other
 * phone ← the number's agent", then a row per phone ← its agent, each with
 * change / remove. Adding and changing open PhoneMatchModal; removing asks
 * in ConfirmModal.
 */
function PhonesCard({ n, list, titled, now, onAdd, onChange, onRemove }: {
  n: WhatsAppNumber; list: WhatsAppPhoneMatch[]; titled: boolean; now: Date;
  onAdd: () => void; onChange: (x: WhatsAppPhoneMatch) => void; onRemove: (x: WhatsAppPhoneMatch) => void;
}) {
  const numberAgent = n.agent && !n.agent.archived ? n.agent.name : null;
  return (
    <section className={`${p.card} ${u.card}`}>
      <header className={p.cardHead}>
        <h2 className={p.cardTitle} title={WA.phonesTip}>
          <IconPerson size={14} /> {WA.phonesTitle} <span className={p.count}>({list.length})</span>
          {titled && <span className={w.phonesNumber} dir="auto">· {numberName(n.name, n.displayPhone, n.phoneNumberId)}</span>}
        </h2>
        <button type="button" className={p.refresh} onClick={onAdd}><IconPlus size={14} />{WA.phonesAdd}</button>
      </header>
      <p className={w.phonesOthers}>
        <span>{WA.phonesOthers}</span>
        <span className={w.arrow} aria-hidden>←</span>
        <span className={`${w.phoneAgent} ${numberAgent ? '' : w.phoneAgentOff}`} dir="auto">
          {numberAgent ? <IconAgent size={14} /> : <IconAutoReply size={14} />}{numberAgent || WA.autoReply}
        </span>
      </p>
      {list.length === 0 ? (
        <p className={w.noChanges}>{WA.phonesNone}</p>
      ) : (
        <ul className={w.phoneList}>
          {list.map(x => (
            <li key={x.phone} className={w.phoneRow} title={x.updatedAt ? WA.phoneChangedTip(shortWhen(x.updatedAt, now), x.updatedBy) : undefined}>
              <span className={w.phoneWho}>
                <span className={w.phoneDigits}>{customerPhone(x.phone)}</span>
                {x.contactName && <span className={w.phoneContact} dir="auto">{x.contactName}</span>}
              </span>
              <span className={w.arrow} aria-hidden>←</span>
              <span className={`${w.phoneAgent} ${x.agent.archived ? w.phoneAgentOff : ''}`} dir="auto" title={x.agent.archived ? WA.phoneArchivedTip : undefined}>
                <IconAgent size={14} />{x.agent.name}
                {x.agent.archived && <span className={`${w.pill} ${w.toneWarn}`}>{WA.archived}</span>}
              </span>
              <span className={w.phoneActions}>
                <button type="button" className={w.iconBtn} onClick={() => onChange(x)} title={WA.phoneChange} aria-label={WA.phoneChange}><IconSwap size={14} /></button>
                <button type="button" className={`${w.iconBtn} ${w.iconBtnDanger}`} onClick={() => onRemove(x)} title={WA.phoneRemove} aria-label={WA.phoneRemove}><IconTrash size={14} /></button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ─── History ───────────────────────────────────────────────────────

function kindOf(c: WhatsAppChange): { text: string; cls: string } {
  if (c.from && c.to) return { text: WA.kind.switched, cls: w.kindSwitched };
  if (c.to) return { text: WA.kind.connected, cls: w.kindConnected };
  return { text: c.via === 'agent-deleted' ? WA.kind.agentDeleted : WA.kind.disconnected, cls: w.kindDisconnected };
}

function ChangeRow({ c, names, now }: { c: WhatsAppChange; names: Map<string, string | null>; now: Date }) {
  const k = kindOf(c);
  const name = names.get(c.phoneNumberId) || null;
  const via = c.via ? (WA.via[c.via] || WA.viaOther(c.via)) : undefined;
  return (
    <li className={w.event}>
      <span className={w.dot} aria-hidden />
      <span className={w.eTime}>{shortWhen(c.changedAt, now)}</span>
      <span className={w.eNumber} title={c.displayPhone || c.phoneNumberId}>
        {name ? <><span className={w.eNumberName} dir="auto">{name}</span> <span className={w.eNumberPhone} dir="ltr">{c.displayPhone}</span></>
          : <span dir="ltr">{c.displayPhone || c.phoneNumberId}</span>}
      </span>
      <span className={w.eKind}><span className={`${w.kind} ${k.cls}`}>{k.text}</span></span>
      <span className={w.eWhat}>
        {c.from && c.to ? (
          <><span dir="auto" className={w.eFrom}>{c.from.name}</span><span className={w.arrow} aria-hidden>←</span><span dir="auto">{c.to.name}</span></>
        ) : c.to ? (
          <span dir="auto">{c.to.name}</span>
        ) : (
          <span dir="auto" className={w.eFrom}>{c.from?.name || WA.noOne}</span>
        )}
      </span>
      <span className={w.eWho} title={via}>
        <IconPerson size={14} />
        <span className={w.eWhoText} dir={c.changedBy ? 'ltr' : undefined}>{c.changedBy || WA.noOne}</span>
      </span>
    </li>
  );
}

// ─── The page ──────────────────────────────────────────────────────

export function WhatsAppPage(_props: ManagePageProps) {
  const [tick, setTick] = useState(0);
  const [data, setData] = useState<WhatsAppResponse | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [picking, setPicking] = useState<WhatsAppNumber | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [editingTeam, setEditingTeam] = useState(false);
  const [editingAway, setEditingAway] = useState<WhatsAppNumber | null>(null);
  const [editingPhone, setEditingPhone] = useState<{ number: WhatsAppNumber; match: WhatsAppPhoneMatch | null } | null>(null);
  const [removingPhone, setRemovingPhone] = useState<{ number: WhatsAppNumber; match: WhatsAppPhoneMatch } | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    manageService.getWhatsApp()
      .then(r => { if (alive) { setData(r); setLoadError(null); setNow(new Date()); } })
      .catch(err => { if (alive) setLoadError(err); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [tick]);

  const reload = () => setTick(t => t + 1);
  const names = useMemo(() => new Map((data?.numbers || []).map(n => [n.phoneNumberId, n.name])), [data]);

  const send = (n: WhatsAppNumber, agentId: string | null, sure: boolean) => (agentId
    ? manageService.connectWhatsAppNumber(n.phoneNumberId, agentId, sure)
    : manageService.disconnectWhatsAppNumber(n.phoneNumberId, sure));

  const done = (n: WhatsAppNumber, agentName: string | null) => {
    const who = numberName(n.name, n.displayPhone, n.phoneNumberId);
    setPicking(null);
    setConfirm(null);
    setNotice({ text: agentName ? WA.savedAgent(who, agentName) : WA.savedNone(who) });
    reload();
  };

  /** From the picker: ask the server; it says whether a confirmation is needed. */
  const save = async (n: WhatsAppNumber, agentId: string | null): Promise<string | null> => {
    setNotice(null);
    setBusy(n.phoneNumberId);
    try {
      const r = await send(n, agentId, false);
      if (r.changed) done(n, r.to?.name ?? null);
      else setPicking(null);
      return null;
    } catch (err) {
      if (err instanceof ManageApiError && err.code === 'confirm_needed') {
        const body = (err.body || {}) as Partial<WhatsAppConfirmNeeded>;
        setPicking(null);
        setConfirm({
          number: n,
          agentId,
          current: body.current?.name || n.agent?.name || '',
          warning: body.warning?.he || '',
        });
        return null;
      }
      return waErrorText(err);
    } finally {
      setBusy(null);
    }
  };

  /** Our team's phones: the server normalizes each and refuses one that can't be a phone. */
  const saveTeam = async (phones: string[], owners: Record<string, string | null>): Promise<string | null> => {
    try {
      await manageService.setWhatsAppTeam(phones, owners);
      setEditingTeam(false);
      setNotice({ text: WA.teamSaved });
      reload();
      return null;
    } catch (err) {
      if (err instanceof ManageApiError && (err.code === 'bad_phone' || err.code === 'too_many')) return WA.teamRefused;
      return waErrorText(err);
    }
  };

  /** The templates for a customer silent over a day (#1094): the server checks each against Meta's list. */
  const saveAway = async (n: WhatsAppNumber, templates: { name: string; language: string }[]): Promise<string | null> => {
    try {
      await manageService.setWhatsAppTemplates(n.phoneNumberId, templates);
      setEditingAway(null);
      setNotice({ text: WA.awaySaved });
      reload();
      return null;
    } catch (err) {
      return waErrorText(err);
    }
  };

  /** A customer's phone → an agent on a number (#1092): the server normalizes the phone and refuses one that can't be. */
  const savePhone = async (n: WhatsAppNumber, phone: string, agentId: string): Promise<string | null> => {
    try {
      const r = await manageService.setWhatsAppPhone(n.phoneNumberId, phone, agentId);
      setEditingPhone(null);
      if (r.changed) setNotice({ text: WA.phoneSaved(customerPhone(r.phone), r.to.name) });
      reload();
      return null;
    } catch (err) {
      if (err instanceof ManageApiError && err.code === 'too_many') return WA.phoneTooMany;
      return waErrorText(err);
    }
  };

  const removePhone = async (n: WhatsAppNumber, x: WhatsAppPhoneMatch) => {
    await manageService.removeWhatsAppPhone(n.phoneNumberId, x.phone);
    setRemovingPhone(null);
    setNotice({ text: WA.phoneRemoved(customerPhone(x.phone)) });
    reload();
  };

  const confirmed = async ({ number, agentId }: Confirm) => {
    setBusy(number.phoneNumberId);
    try {
      const r = await send(number, agentId, true);
      done(number, r.to?.name ?? null);
    } finally {
      setBusy(null);
    }
  };

  // Meta could not be read: "not set up here" when the server says so, else "can't read Meta now" (+ its message as a tooltip).
  const meta = data?.metaError || data?.metaErrorCode
    ? { text: data.metaErrorCode === 'whatsapp_not_configured' ? WA.notConfigured : WA.metaError, tip: data.metaError || undefined }
    : null;

  return (
    <div className={u.page}>
      <header className={p.head}>
        <div className={p.titleBlock}>
          <h1 className={`${p.title} ${w.title}`} title={WA.titleTip}><IconWhatsApp size={20} />{WA.title}</h1>
          <span className={p.scopeName}>{WA.sub}</span>
        </div>
        <div className={p.controls}>
          <button type="button" className={p.refresh} onClick={() => { setNotice(null); reload(); }} title={COPY.refresh}>
            <IconRefresh size={14} className={loading ? p.spin : undefined} />
            <span>{COPY.updated} {data ? agoText(now.toISOString(), now) : '…'}</span>
          </button>
        </div>
      </header>

      {!data ? (
        <div className={p.message}>{loadError ? waLoadText(loadError) : COPY.loading}</div>
      ) : (
        <>
          {/* Reserved: a result, a refusal or Meta's absence shows here without moving anything. */}
          <p className={`${w.notice} ${notice ? (notice.bad ? w.noticeBad : w.noticeOk) : meta ? w.noticeWarn : ''}`} role="status"
            title={!notice && meta ? meta.tip : undefined}>
            {notice ? notice.text : meta ? <><IconAlert size={14} />{meta.text}</> : ' '}
          </p>

          <div className={`${u.sections} ${loading ? p.stale : ''}`}>
            {data.numbers.length === 0 ? (
              <div className={`${p.message} ${w.empty}`}><IconWhatsApp size={16} />{WA.noNumbers}</div>
            ) : (
              <ul className={w.board} aria-label={WA.numbersLabel}>
                {data.numbers.map(n => (
                  <NumberRow key={n.phoneNumberId} n={n} now={now} busy={busy === n.phoneNumberId}
                    onPick={() => { setNotice(null); setPicking(n); }} />
                ))}
              </ul>
            )}

            {data.numbers.map(n => (
              <PhonesCard key={n.phoneNumberId} n={n} list={data.phones?.[n.phoneNumberId] || []} titled={data.numbers.length > 1} now={now}
                onAdd={() => { setNotice(null); setEditingPhone({ number: n, match: null }); }}
                onChange={x => { setNotice(null); setEditingPhone({ number: n, match: x }); }}
                onRemove={x => { setNotice(null); setRemovingPhone({ number: n, match: x }); }} />
            ))}

            <section className={`${p.card} ${u.card}`}>
              <header className={p.cardHead}>
                <h2 className={p.cardTitle} title={WA.teamTip(data.team?.command || '#reset')}>
                  <IconTeam size={14} /> {WA.teamTitle} <span className={p.count}>({data.team?.phones.length ?? 0})</span>
                </h2>
                <button type="button" className={p.refresh} onClick={() => { setNotice(null); setEditingTeam(true); }}>{WA.teamEdit}</button>
              </header>
              {!data.team?.phones.length ? (
                <p className={w.noChanges}>{WA.teamNone}</p>
              ) : (
                <ul className={w.teamList}>
                  {data.team.phones.map(ph => {
                    const email = data.team?.owners?.[ph];
                    const who = email && (data.people?.find(x => x.email === email)?.name || email);
                    return <li key={ph} className={w.teamPhone} title={email || undefined}>{teamPhone(ph)}{who ? <> · <bdi>{who}</bdi></> : null}</li>;
                  })}
                </ul>
              )}
              {data.team?.updatedAt && <p className={w.teamMeta}>{WA.teamChanged(shortWhen(data.team.updatedAt, now), data.team.updatedBy)}</p>}
            </section>

            {data.numbers.length > 0 && (
              <section className={`${p.card} ${u.card}`}>
                <header className={p.cardHead}>
                  <h2 className={p.cardTitle} title={WA.awayTip}><IconClock size={14} /> {WA.awayTitle}</h2>
                </header>
                <ul className={w.awayList}>
                  {data.numbers.map(n => {
                    const choice = data.templates?.choices[n.phoneNumberId];
                    return (
                      <li key={n.phoneNumberId} className={w.awayRow}>
                        <span className={w.awayNumber} dir="auto">{numberName(n.name, n.displayPhone, n.phoneNumberId)}</span>
                        <span className={w.awayPicks}>
                          {!data.templates ? (
                            <span className={w.awayNone}>{WA.awayMetaError}</span>
                          ) : choice?.templates.length ? choice.templates.map(t => {
                            const pill = templatePill(t.status);
                            return (
                              <span key={`${t.name}|${t.language}`} className={w.awayPick} title={t.text || undefined}>
                                <span dir="ltr">{t.name}</span>
                                {pill && <span className={`${w.pill} ${TONE[pill.tone]}`} title={pill.tip}>{pill.text}</span>}
                              </span>
                            );
                          }) : <span className={w.awayNone}>{WA.awayNone}</span>}
                        </span>
                        <button type="button" className={p.refresh} disabled={!data.templates || !!data.templates.metaError}
                          onClick={() => { setNotice(null); setEditingAway(n); }}>{WA.awayEdit}</button>
                      </li>
                    );
                  })}
                </ul>
                {data.templates?.metaError && <p className={`${w.teamMeta} ${w.noticeWarn}`} title={data.templates.metaError}>{WA.awayMetaError}</p>}
              </section>
            )}

            <section className={`${p.card} ${u.card}`}>
              <header className={p.cardHead}>
                <h2 className={p.cardTitle}>{WA.historyTitle} <span className={p.count}>({data.changes.length})</span></h2>
              </header>
              {data.changes.length === 0 ? (
                <p className={w.noChanges}>{WA.noChanges}</p>
              ) : (
                <ol className={w.timeline}>
                  {data.changes.map(c => <ChangeRow key={c.id} c={c} names={names} now={now} />)}
                </ol>
              )}
            </section>
          </div>
        </>
      )}

      {picking && data && (
        <PickAgentModal
          number={picking}
          agents={data.agents}
          onSave={agentId => save(picking, agentId)}
          onClose={() => setPicking(null)}
        />
      )}
      {editingTeam && data && (
        <TeamPhonesModal
          phones={data.team?.phones || []}
          owners={data.team?.owners || {}}
          people={data.people || []}
          onSave={saveTeam}
          onClose={() => setEditingTeam(false)}
        />
      )}
      {editingAway && data?.templates && (
        <TemplatesModal
          number={editingAway}
          list={data.templates.list}
          picked={data.templates.choices[editingAway.phoneNumberId]?.templates || []}
          onSave={templates => saveAway(editingAway, templates)}
          onClose={() => setEditingAway(null)}
        />
      )}
      {editingPhone && data && (
        <PhoneMatchModal
          number={editingPhone.number}
          phone={editingPhone.match?.phone ?? null}
          current={editingPhone.match?.agent.id ?? null}
          agents={data.agents}
          onSave={(phone, agentId) => savePhone(editingPhone.number, phone, agentId)}
          onClose={() => setEditingPhone(null)}
        />
      )}
      {removingPhone && (
        <ConfirmModal
          title={WA.phoneRemoveTitle}
          body={WA.phoneRemoveBody(customerPhone(removingPhone.match.phone),
            removingPhone.number.agent && !removingPhone.number.agent.archived ? removingPhone.number.agent.name : null)}
          confirmLabel={WA.phoneRemoveYes}
          danger
          onConfirm={() => removePhone(removingPhone.number, removingPhone.match)}
          onClose={() => setRemovingPhone(null)}
          failText={waErrorText}
        />
      )}
      {confirm && (
        <SwitchConfirmModal
          kind={confirm.agentId ? 'switch' : 'disconnect'}
          number={confirm.number}
          currentAgent={confirm.current}
          warning={confirm.warning}
          onConfirm={() => confirmed(confirm)}
          onClose={() => setConfirm(null)}
          failText={waErrorText}
        />
      )}
    </div>
  );
}
