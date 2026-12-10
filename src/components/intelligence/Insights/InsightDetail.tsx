import { useEffect, useRef, useState } from 'react';
import type { InsightDetail as InsightDetailType } from '../../../types/insights';
import { insightsService } from '../../../services/insightsService';
import { useJobs } from '../jobs/JobsContext';
import { BlockRenderer } from './Blocks';
import { ReasoningTrail } from './ReasoningTrail';
import { ConfidencePanel } from './ConfidencePanel';
import { SqlViewerModal } from './SqlViewerModal';
import { ActionPlanModal } from './ActionPlanModal';
import { CATEGORY_COLOR } from './categoryColors';
import { useLanguage } from '../../../context/LanguageContext';
import { GeneralFeedbackModal } from '../../chat/GeneralFeedbackModal';
import { getAgentConfig } from '../../../agents/agentRegistry';
import styles from './InsightDetail.module.css';

interface Props {
  datasetId: string;
  /** Anon session id (see IntelligenceShell's UserProvider) — null until the async create finishes. */
  userId: string | null;
  insightId: string;
  onBack: () => void;
  /** Reports the fetched insight up once loaded, so the shell's header breadcrumb can show its name. */
  onLoaded?: (insight: InsightDetailType) => void;
  /** Opens the chat widget and sends a question grounded in this insight — see IntelligenceShell.askFollowUp. */
  onAskFollowUp?: (question: string) => void;
  /** Opens another report — used when updating a shared suggestion created the user's own copy. */
  onOpenInsight?: (id: string) => void;
}

export function InsightDetail({ datasetId, userId, insightId, onBack, onLoaded, onAskFollowUp, onOpenInsight }: Props) {
  const { t, language } = useLanguage();
  const [insight, setInsight] = useState<InsightDetailType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sqlModalOpen, setSqlModalOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  // Declared with the other hooks, ABOVE the early returns below — a hook
  // after a conditional `return` changes the hook count between the loading
  // and loaded renders, which React treats as a fatal order violation.
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // "Update the report" (#124). The update runs as a job, so its progress shows
  // in the header badge too and survives leaving the page.
  const { jobs, startJob } = useJobs();
  const [change, setChange] = useState('');
  // null = the latest version; a number = an earlier version being looked at.
  const [viewVersion, setViewVersion] = useState<number | null>(null);
  const [reload, setReload] = useState(0);
  const updates = jobs.filter(j => j.reviseOf === insightId && j.datasetId === datasetId);
  const updating = updates.find(j => j.status === 'running');
  const lastUpdate = updates[updates.length - 1];
  // Updates that had already finished when the page opened are not news.
  const handled = useRef<Set<string>>(null as unknown as Set<string>);
  if (!handled.current) handled.current = new Set(updates.filter(j => j.status !== 'running').map(j => j.id));

  useEffect(() => {
    for (const j of updates) {
      if (j.status !== 'completed' || handled.current.has(j.id)) continue;
      handled.current.add(j.id);
      const id = j.result?.insightIds[0];
      // A shared suggestion is updated as the user's own copy, under a new id.
      if (id && id !== insightId) { onOpenInsight?.(id); continue; }
      setChange('');
      setViewVersion(null);
      setReload(n => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, insightId]);

  useEffect(() => {
    if (!userId) return; // anon session still being created
    let cancelled = false;
    // A reload after an update keeps the page on screen instead of flashing
    // the loading state.
    if (reload === 0) setLoading(true);
    setError(null);
    insightsService.getInsight(datasetId, userId, insightId)
      .then(d => { if (!cancelled) { setInsight(d); setLoading(false); onLoaded?.(d); } })
      .catch(err => { if (!cancelled) { setError(err.message); setLoading(false); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId, userId, insightId, reload]);

  if (loading) return <div className={styles.state}>{t('intel.detail.loading')}</div>;
  if (error) return <div className={styles.state}>⚠ {error}</div>;
  if (!insight) return null;

  // The version on screen: the latest, or an earlier one picked in the switch.
  const latest = insight.version ?? 1;
  const allVersions = [...(insight.versions ?? []).map(v => v.version ?? 1), latest];
  const shown = viewVersion == null
    ? insight
    : (insight.versions ?? []).find(v => (v.version ?? 1) === viewVersion) ?? insight;
  const shownIdx = allVersions.indexOf(viewVersion ?? latest);
  const prevVersion = shownIdx > 0 ? allVersions[shownIdx - 1] : null;
  const nextVersion = shownIdx >= 0 && shownIdx < allVersions.length - 1 ? allVersions[shownIdx + 1] : null;
  const onOldVersion = shown !== insight;

  const submitChange = () => {
    const text = change.trim();
    if (!userId || !text || updating) return;
    startJob(datasetId, userId, text, insightId);
  };

  const color = CATEGORY_COLOR[shown.category] || '#7C3AED';
  const askedText = shown.revision?.basePrompt ?? shown.evidence?.prompt;

  // Deletion is permanent — the row leaves Postgres, and a report costs 4+ LLM
  // round trips and 30-100s to regenerate — so it asks first (state declared
  // with the other hooks above).
  const deleteInsight = () => {
    if (!userId || deleting) return;
    setDeleting(true);
    insightsService.deleteInsight(datasetId, userId, insightId)
      .then(onBack)
      .catch(() => { setDeleting(false); setConfirmDelete(false); });
  };

  const toggleTracked = () => {
    if (!userId) return;
    const next = !insight.tracked;
    setInsight(cur => cur && { ...cur, tracked: next }); // optimistic — "Tracked by you" only re-reads on next mount, not worth a round trip first
    insightsService.setTracked(datasetId, userId, insightId, next).catch(() => {
      setInsight(cur => cur && { ...cur, tracked: !next }); // revert on failure
    });
  };

  return (
    <div className={styles.page}>
      <div className={styles.titleRow}>
        <div className={styles.titleBody}>
          <div className={styles.badgeRow}>
            <span className={styles.tagBadge} style={{ background: color }}>{shown.tag}</span>
            <span className={styles.foundInfo}>{t(shown.origin === 'user' ? 'intel.detail.foundBy.user' : 'intel.detail.foundBy')} · {shown.foundAgo}</span>
            {allVersions.length > 1 && (
              <span className={styles.versionNav}>
                <button type="button" className={styles.versionBtn} disabled={prevVersion == null}
                  onClick={() => prevVersion != null && setViewVersion(prevVersion)}
                  aria-label={t('intel.detail.version.prev')} title={t('intel.detail.version.prev')}>‹</button>
                <span>{t('intel.detail.version').replace('{n}', String(viewVersion ?? latest)).replace('{total}', String(latest))}</span>
                <button type="button" className={styles.versionBtn} disabled={nextVersion == null}
                  onClick={() => setViewVersion(nextVersion == null || nextVersion === latest ? null : nextVersion)}
                  aria-label={t('intel.detail.version.next')} title={t('intel.detail.version.next')}>›</button>
              </span>
            )}
          </div>
          {/* What was actually ASKED, above the rewritten headline. The title
              is Aspect's own summary of the finding, which can read as a
              different question from the one the user typed — without this
              line there was no way to tell, from the report, what the report
              was answering. For an Aspect-proposed report this is the angle
              Aspect chose for itself. */}
          {askedText && (
            <div className={styles.askedRow}>
              <span className={styles.askedLabel}>
                {shown.origin === 'proposed' ? t('intel.detail.askedProposed') : t('intel.detail.asked')}:
              </span>
              <span className={styles.askedText}>{askedText}</span>
            </div>
          )}
          {/* An updated report says what was changed since the question. */}
          {(shown.revision?.changes?.length ?? 0) > 0 && (
            <div className={styles.askedRow}>
              <span className={styles.askedLabel}>{t('intel.detail.changes')}:</span>
              <span className={styles.askedText}>{shown.revision!.changes.join(' · ')}</span>
            </div>
          )}
          <div className={styles.title}>{shown.title}</div>
        </div>
        <div className={styles.actions}>
          <button className={styles.trackBtn} onClick={toggleTracked}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill={insight.tracked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"><path d="M6 3.5h12V21l-6-4.6L6 21z" /></svg>
            {insight.tracked ? t('intel.detail.saved') : t('intel.detail.save')}
          </button>
          {/* The action plan belongs to the latest version. */}
          {!onOldVersion && (
            <button className={styles.openBtn} onClick={() => setPlanModalOpen(true)}>{t('intel.reports.open')} {insight.ctaLabel}</button>
          )}
          {/* Reject — visually distinct from track/CTA (ghost, warning tint on
              hover), deliberately NOT in the primary position but present in
              the same actions row so it is findable. Opens the shared feedback
              modal in reject mode, prefilled with this insight's headline and
              the wrong-numbers tag; lands as general feedback carrying the
              insight URL for tracing. */}
          <button className={styles.rejectBtn} onClick={() => setRejectOpen(true)}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
            </svg>
            {t('feedback.reject.button')}
          </button>
          {/* A shared suggestion is not this user's to delete — removing it would take it from everyone. Saving it first makes a personal copy that can be deleted. */}
          {insight.isGenerated && !insight.shared && (
            <button className={styles.deleteBtn} onClick={() => setConfirmDelete(true)} aria-label={t('intel.detail.delete')} title={t('intel.detail.delete')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 7h16M9 7V5h6v2M6.5 7l1 13h9l1-13" /></svg>
            </button>
          )}
        </div>
      </div>

      {onOldVersion ? (
        <div className={styles.caveat} role="note">
          {t('intel.detail.version.old')}{' '}
          <button type="button" className={styles.linkBtn} onClick={() => setViewVersion(null)}>{t('intel.detail.version.latest')}</button>
        </div>
      ) : (
        <>
          <form className={styles.changeBox} onSubmit={e => { e.preventDefault(); submitChange(); }}>
            <input
              className={styles.changeInput}
              value={change}
              onChange={e => setChange(e.target.value)}
              placeholder={t('intel.detail.change.placeholder')}
              disabled={!!updating}
              maxLength={500}
            />
            <button type="submit" className={styles.changeBtn} disabled={!userId || !change.trim() || !!updating}>
              {t('intel.detail.change.button')}
            </button>
          </form>
          {updating && (
            <div className={styles.changeStatus} role="status">
              {t('intel.detail.change.running').replace('{percent}', String(Math.round(updating.progress)))}
              {language === 'en' && updating.stageDetail ? ` — ${updating.stageDetail}` : ''}
            </div>
          )}
          {!updating && lastUpdate?.status === 'error' && (
            <div className={`${styles.caveat} ${styles.caveatStrong}`} role="alert">
              {t('intel.detail.change.failed').replace('{error}', lastUpdate.errorMessage ?? '')}
            </div>
          )}
        </>
      )}

      {/* Caveats that must not depend on the model remembering to write them.
          These are computed server-side (see investigation.service.js's PLAN
          contract and period-coverage.service.js) and rendered unconditionally,
          because each one changes what the numbers below actually mean:
          a different subject, a narrower scope, or an unfinished period. They
          sit ABOVE the finding — a caveat under the chart is read after the
          reader has already believed the headline. */}
      {shown.evidence?.substitution && (
        <div className={`${styles.caveat} ${styles.caveatStrong}`} role="note">
          <strong>{t('intel.detail.substitution')}</strong>{' '}
          {t('intel.detail.substitutionBody')
            .replace('{asked}', shown.evidence.substitution.asked)
            .replace('{used}', shown.evidence.substitution.used)}
          {shown.evidence.substitution.reason ? ` — ${shown.evidence.substitution.reason}` : ''}
        </div>
      )}
      {shown.evidence?.scopeAdded && (
        <div className={styles.caveat} role="note">
          <strong>{t('intel.detail.scopeAdded')}</strong>{' '}
          {t('intel.detail.scopeAddedBody').replace('{scope}', shown.evidence.scopeAdded.scope)}
        </div>
      )}
      {/* The independent fact-check is still unsatisfied after the rewrites.
          The query and its rows are real — only the write-up over-claims — so
          the finding is downgraded rather than discarded (confidence is capped
          server-side). But a low score alone is easy to miss, and the figure it
          refers to is sitting right there in the headline, so the specific
          objection is shown rather than left in the evidence payload. */}
      {shown.evidence?.verification && shown.evidence.verification.verified === false && (
        <div className={`${styles.caveat} ${styles.caveatStrong}`} role="note">
          <strong>{t('intel.detail.factCheck')}</strong>{' '}
          {t('intel.detail.factCheckBody')}
          {shown.evidence.verification.issues?.length > 0 && (
            <ul className={styles.caveatList}>
              {shown.evidence.verification.issues.slice(0, 3).map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {shown.evidence?.coverage?.partial && (
        <div className={styles.caveat} role="note">
          <strong>{t('intel.detail.partialPeriod')}</strong>{' '}
          {t('intel.detail.partialPeriodBody')
            .replace('{period}', shown.evidence.coverage.period)
            .replace('{covered}', String(shown.evidence.coverage.daysCovered))
            .replace('{expected}', String(shown.evidence.coverage.daysExpected))
            .replace('{end}', shown.evidence.coverage.actualEnd)}
        </div>
      )}

      {/* The model chose 1-3 of these per question — not a fixed
          chart+scenarios template every time, see Blocks.tsx. */}
      {shown.blocks.map((block, i) => <BlockRenderer key={i} block={block} />)}

      <div className={styles.bottomGrid}>
        <ReasoningTrail
          steps={shown.reasoning}
          onViewSql={shown.evidence ? () => setSqlModalOpen(true) : undefined}
          onAskFollowUp={onAskFollowUp ? () => onAskFollowUp(`I'm looking at this report: "${shown.headline}". Can you dig deeper into this and suggest what to do next?`) : undefined}
        />
        <ConfidencePanel score={shown.confidenceScore} basis={shown.confidenceBasis} checks={shown.confidenceChecks} />
      </div>

      {sqlModalOpen && shown.evidence && (
        <SqlViewerModal
          prompt={shown.evidence.prompt}
          dataQuestion={shown.evidence.dataQuestion}
          sql={shown.evidence.sql}
          onClose={() => setSqlModalOpen(false)}
        />
      )}

      {rejectOpen && (() => {
        // Intelligence renders no AgentProvider — resolve identity from the
        // dataset registry (CLAUDE.md rule), never from useAgentContext().
        const agentCfg = getAgentConfig(datasetId);
        return agentCfg ? (
          <GeneralFeedbackModal
            agentName={agentCfg.agentName}
            baseURL={agentCfg.baseURL}
            mode="reject"
            initialText={t('feedback.reject.insightPrefill').replace('{request}', (askedText || shown.headline || '').slice(0, 300))}
            initialTags={['wrong-numbers']}
            onClose={() => setRejectOpen(false)}
          />
        ) : null;
      })()}
      {planModalOpen && userId && (
        <ActionPlanModal
          datasetId={datasetId}
          userId={userId}
          insightId={insightId}
          ctaLabel={insight.ctaLabel}
          onClose={() => setPlanModalOpen(false)}
        />
      )}

      {confirmDelete && (
        <div className={styles.confirmOverlay} role="dialog" aria-modal="true" aria-labelledby="del-title" onClick={() => !deleting && setConfirmDelete(false)}>
          <div className={styles.confirmBox} onClick={e => e.stopPropagation()}>
            <div className={styles.confirmTitle} id="del-title">{t('intel.detail.deleteConfirmTitle')}</div>
            {/* Name the report being deleted — with several open it is otherwise
                easy to confirm the wrong one. */}
            <div className={styles.confirmBody}>
              {t('intel.detail.deleteConfirmBody')}
              <div className={styles.confirmName}>“{insight.title || insight.headline}”</div>
            </div>
            <div className={styles.confirmActions}>
              <button className={styles.confirmCancel} onClick={() => setConfirmDelete(false)} disabled={deleting} autoFocus>
                {t('intel.detail.cancel')}
              </button>
              <button className={styles.confirmDelete} onClick={deleteInsight} disabled={deleting}>
                {deleting ? t('intel.detail.deleting') : t('intel.detail.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
