/**
 * Send an approved WhatsApp template on its own from a WhatsApp conversation
 * (#1101) — design c-template-sunburst (lybi-website/art-source/ui/
 * whatsapp-1092-1100-1101/): pick a template, fill its blanks, see the
 * message as it will go; "המשך לאישור" asks in ConfirmModal, and only then
 * it is sent. It becomes the agent's message in the conversation (the reader
 * reloads and shows where it got to).
 *
 * The server says first whether a template can go to this conversation now
 * (`blocked`: the phone is answered by another agent, or the person has a
 * newer conversation) and which templates can be filled here.
 * Data: GET / POST /api/manage/agents/:slug/conversations/:id/whatsapp-templates
 * (whatsappWebhook/sendTemplate.js). Every-agent grant only.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { WhatsAppSendOptions, WhatsAppSendTemplate, WhatsAppTemplateVariable } from '../../../types/manageConversations';
import { ManageApiError, manageService } from '../../../services/manageService';
import { ConfirmModal } from '../../components/ConfirmModal/ConfirmModal';
import { IconAlert, IconClose, IconSend, IconWhatsApp } from '../../icons';
import { COPY } from '../../copy';
import { customerPhone } from '../WhatsAppPage/whatsAppCopy';
import { WA_CONV } from './conversationsCopy';
import m from '../../components/ConversationModal/ConversationModal.module.css';
import c from '../../components/ConfirmModal/ConfirmModal.module.css';
import f from '../FieldsPage/FieldsPage.module.css';
import t from './SendTemplateModal.module.css';

const keyOf = (x: { name: string; language: string }) => `${x.name}|${x.language}`;
const BLANK = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;
/** Meta refuses a value with a line break, a tab or more than 4 spaces in a row. */
const badValue = (v: string) => /[\n\t]| {5,}/.test(v);

/** A refusal → one Hebrew line. */
function sendErrorText(err: unknown): string {
  if (!(err instanceof ManageApiError)) return COPY.actionFailed;
  switch (err.code) {
    case 'template_value_missing': return WA_CONV.valueMissing;
    case 'template_value_bad': return WA_CONV.valueBad;
    case 'template_not_found':
    case 'template_not_approved':
    case 'template_not_fillable': return WA_CONV.gone;
    case 'meta_refused':
    case 'meta_failed': return WA_CONV.metaRefused(err.message);
    case 'meta_unreachable': return WA_CONV.metaUnreachable;
    case 'whatsapp_not_configured': return WA_CONV.notConfigured;
    case 'sent_not_recorded': return WA_CONV.sentNotRecorded;
    case 'phone_elsewhere': {
      const agent = (err.body as { detail?: { agent?: { name: string } | null } } | null)?.detail?.agent;
      return agent ? WA_CONV.elsewhere(agent.name) : WA_CONV.noAgent;
    }
    case 'newer_conversation': {
      const id = (err.body as { detail?: { conversationId?: number } } | null)?.detail?.conversationId;
      return id ? WA_CONV.newer(id) : COPY.actionFailed;
    }
    default: return COPY.actionFailed;
  }
}

function blockedText(b: NonNullable<WhatsAppSendOptions['blocked']>): string {
  if (b.code === 'newer_conversation') return b.conversationId ? WA_CONV.newer(b.conversationId) : COPY.actionFailed;
  return b.agent ? WA_CONV.elsewhere(b.agent.name) : WA_CONV.noAgent;
}

/** A template's text with its blanks filled; an empty blank stays marked. */
function filled(text: string, where: 'header' | 'body', values: Record<string, string>): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const hit of text.matchAll(BLANK)) {
    const at = hit.index ?? 0;
    out.push(text.slice(last, at));
    const v = (values[`${where}:${hit[1]}`] || '').trim();
    out.push(v ? <span key={at} className={t.value}>{v}</span> : <span key={at} className={t.hole}>{hit[0]}</span>);
    last = at + hit[0].length;
  }
  out.push(text.slice(last));
  return out;
}

function blankLabel(v: WhatsAppTemplateVariable): string {
  const name = /^\d+$/.test(v.name) ? `{{${v.name}}}` : v.name;
  return WA_CONV.blank[v.where](name);
}

export function SendTemplateModal({ agentSlug, conversationId, onSent, onClose }: {
  agentSlug: string;
  conversationId: number;
  /** Sent: the page closes the window and reloads the conversation. */
  onSent: () => void;
  onClose: () => void;
}) {
  const [opts, setOpts] = useState<WhatsAppSendOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let alive = true;
    manageService.getConversationTemplates(agentSlug, conversationId)
      .then(r => {
        if (!alive) return;
        setOpts(r);
        if (r.templates.length) setPicked(keyOf(r.templates[0]));
      })
      .catch(err => { if (alive) setLoadError(sendErrorText(err)); });
    return () => { alive = false; };
  }, [agentSlug, conversationId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !confirming) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, confirming]);

  const template: WhatsAppSendTemplate | null = useMemo(
    () => opts?.templates.find(x => keyOf(x) === picked) || null, [opts, picked]);
  const phone = opts ? customerPhone(opts.phone) : '';

  const pick = (k: string) => { setPicked(k); setValues({}); setError(null); };
  const next = () => {
    if (!template) return;
    const vars = template.variables;
    if (vars.some(v => !(values[v.key] || '').trim())) { setError(WA_CONV.valueMissing); return; }
    if (vars.some(v => badValue(values[v.key] || ''))) { setError(WA_CONV.valueBad); return; }
    setError(null);
    setConfirming(true);
  };
  const send = async () => {
    if (!template) return;
    const out: Record<string, string> = {};
    for (const v of template.variables) out[v.key] = (values[v.key] || '').trim();
    await manageService.sendConversationTemplate(agentSlug, conversationId, template, out);
    onSent();
  };

  const metaProblem = opts && (opts.metaErrorCode === 'whatsapp_not_configured' ? WA_CONV.notConfigured : opts.metaError ? WA_CONV.metaError : null);
  const stop = loadError || (opts?.blocked ? blockedText(opts.blocked) : null) || metaProblem;

  return (
    <div className={m.backdrop} data-manage-root dir="rtl" lang="he" onMouseDown={e => { if (e.target === e.currentTarget && !confirming) onClose(); }}>
      <div className={`${m.dialog} ${t.dialog}`} role="dialog" aria-modal="true" aria-labelledby="wa-send-title">
        <header className={`${m.head} ${t.head}`}>
          <span className={t.waIcon} aria-hidden><IconWhatsApp size={22} /></span>
          <div className={m.headText}>
            <h2 id="wa-send-title" className={m.title}>{WA_CONV.title}</h2>
            <div className={m.headMeta}><span>{opts ? WA_CONV.to(phone) : ' '}</span></div>
          </div>
          <button type="button" className={m.close} onClick={onClose} aria-label={COPY.close}><IconClose size={16} /></button>
        </header>

        <div className={`${m.body} ${t.body}`}>
          {!opts && !loadError ? (
            <p className={t.state}>{WA_CONV.loading}</p>
          ) : stop ? (
            <p className={`${t.state} ${t.stateBad}`}><IconAlert size={16} />{stop}</p>
          ) : !opts?.templates.length ? (
            <p className={t.state}>{WA_CONV.noTemplates}</p>
          ) : (
            <div className={t.columns}>
              <div className={t.form}>
                <section className={t.step}>
                  <h3 className={t.stepTitle}><span className={t.stepNum}>1</span>{WA_CONV.pickTitle}</h3>
                  <fieldset className={`${f.group} ${t.list}`}>
                    <legend className={t.srOnly}>{WA_CONV.pickTitle}</legend>
                    {opts.templates.map(x => (
                      <label key={keyOf(x)} className={`${f.option} ${t.option}`}>
                        <input type="radio" name="wa-send-template" checked={picked === keyOf(x)} onChange={() => pick(keyOf(x))} />
                        <span className={`${f.optionLabel} ${t.optionName}`} dir="ltr">{x.name}</span>
                        <span className={t.optionLang}>{x.language}</span>
                      </label>
                    ))}
                  </fieldset>
                  {opts.notFillable.length > 0 && (
                    <p className={t.note} title={opts.notFillable.map(x => x.name).join(', ')}>{WA_CONV.notFillable(opts.notFillable.length)}</p>
                  )}
                </section>
                <section className={t.step}>
                  <h3 className={t.stepTitle}><span className={t.stepNum}>2</span>{WA_CONV.fillTitle}</h3>
                  {!template?.variables.length ? (
                    <p className={t.note}>{WA_CONV.noBlanks}</p>
                  ) : (
                    <div className={t.blanks}>
                      {template.variables.map(v => (
                        <label key={v.key} className={t.blank}>
                          <span className={t.blankLabel} dir="auto">{blankLabel(v)}</span>
                          <input className={t.input} dir="auto" value={values[v.key] || ''} placeholder={v.example || ''} maxLength={1000}
                            onChange={e => { setValues(cur => ({ ...cur, [v.key]: e.target.value })); setError(null); }} />
                        </label>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <section className={t.preview} aria-label={WA_CONV.previewTitle}>
                <h3 className={t.previewTitle}>{WA_CONV.previewTitle}</h3>
                <div className={t.previewBg}>
                  {template && (
                    <div className={t.bubble} dir="auto">
                      {template.header && <strong className={t.bubbleHead}>{filled(template.header, 'header', values)}</strong>}
                      <span>{filled(template.text || '', 'body', values)}</span>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
          <p className={c.error} role="status">{error || ' '}</p>
        </div>

        <footer className={m.foot}>
          <button type="button" className={m.closeBtn} onClick={onClose}>{COPY.cancel}</button>
          <button type="button" className={`${c.confirm} ${t.nextBtn}`} onClick={next} disabled={!!stop || !template}>
            <IconSend size={14} />{WA_CONV.next}
          </button>
        </footer>
      </div>

      {confirming && template && (
        <ConfirmModal
          title={WA_CONV.confirmTitle}
          body={WA_CONV.confirmBody(template.name, phone)}
          confirmLabel={WA_CONV.confirmYes}
          onConfirm={send}
          onClose={() => setConfirming(false)}
          failText={sendErrorText}
        />
      )}
    </div>
  );
}
