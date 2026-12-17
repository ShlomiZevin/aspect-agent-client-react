/**
 * Customer-facing Intelligence Center settings (task #69) — currently just
 * Data Chat prepared questions. Follow-up to task #63, which built the same
 * {icon, text, question} editing UI on the hidden internal admin page
 * (IntelligenceAdminPage's DatasetQuickQuestionsPage) so the customer had to
 * ask Kosta/Noa to change a tile. This is that same editor, moved onto the
 * customer's own side of the product and wired to the customer-scoped write
 * endpoint (PUT /api/insights/:datasetId/quick-questions — quickQuestions
 * only, see insights.routes.js) rather than the admin PUT, which also
 * touches enabled/brandLabel/prompts.
 *
 * A client with its own tabs (task #127) gets a Tab column: each tile shows
 * and keeps its tab, and a new tile can be put in one. The tabs themselves are
 * managed elsewhere (the chat-editor MCP). The page saves with the version it
 * read, so it cannot overwrite a change made meanwhile from another editor.
 */
import { useCallback, useEffect, useState } from 'react';
import { insightsService } from '../../../services/insightsService';
import { useLanguage } from '../../../context/LanguageContext';
import { localizedCategoryTitle, localizedQuickQuestion, type ChatCategory, type QuickQuestion } from '../../../types/agent';
import styles from './SettingsPage.module.css';

interface Props {
  datasetId: string;
}

export function SettingsPage({ datasetId }: Props) {
  const { t, language } = useLanguage();
  const [rows, setRows] = useState<QuickQuestion[]>([]);
  const [categories, setCategories] = useState<ChatCategory[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    insightsService.getChatWelcome(datasetId).then(c => {
      if (cancelled) return;
      setRows(c.quickQuestions);
      setCategories(c.chatCategories);
      setVersion(c.version);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [datasetId]);
  useEffect(load, [load]);

  const update = (i: number, patch: Partial<QuickQuestion>) => {
    setSaved(false);
    setRows(rs => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  };
  // Label/question are edited in the language the UI is in: English edits the
  // base, any other language its own i18n entry — so each language keeps its
  // own wording and the tiles follow the EN/HE toggle.
  const updateText = (i: number, field: 'text' | 'question' | 'group', value: string) => {
    if (language === 'en') return update(i, { [field]: value });
    setSaved(false);
    setRows(rs => rs.map((r, idx) => {
      if (idx !== i) return r;
      const cur = localizedQuickQuestion(r, language);
      return { ...r, i18n: { ...r.i18n, [language]: { ...cur, [field]: value } } };
    }));
  };
  const remove = (i: number) => {
    setSaved(false);
    setRows(rs => rs.filter((_, idx) => idx !== i));
  };
  const add = () => {
    setSaved(false);
    setRows(rs => [...rs, { icon: '✦', text: '', question: '', ...(categories[0] ? { category: categories[0].id } : {}) }]);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      // A tile typed only in a non-English UI has no base yet; the base is
      // required, so it takes that wording (English falls back to it).
      const withBase = rows.map(r => {
        const loc = localizedQuickQuestion(r, language);
        return { ...r, text: r.text || loc.text, question: r.question || loc.question };
      });
      const result = await insightsService.setQuickQuestions(datasetId, withBase, version);
      setRows(result.quickQuestions);
      setCategories(result.chatCategories);
      setVersion(result.version);
      setSaved(true);
    } catch (err) {
      setError((err as { status?: number }).status === 409 ? t('intel.settings.conflict') : t('intel.settings.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.headRow}>
        <div className={styles.title}>{t('intel.settings.title')}</div>
      </div>
      <div className={styles.subtitle}>{t('intel.settings.subtitle')}</div>

      {loading ? (
        <div className={styles.empty}>…</div>
      ) : (
        <div className={styles.card}>
          {rows.length === 0 && <div className={styles.empty}>{t('intel.settings.empty')}</div>}
          {rows.length > 0 && (
            <div className={`${styles.headerLabels} ${categories.length > 0 ? styles.withTabs : ''}`}>
              <span className={styles.iconCol}>{t('intel.settings.icon')}</span>
              <span className={styles.labelCol}>{t('intel.settings.label')}</span>
              {categories.length > 0 && <span className={styles.tabCol}>{t('intel.settings.tab')}</span>}
              <span className={styles.topicCol}>{t('intel.settings.topic')}</span>
              <span className={styles.questionCol}>{t('intel.settings.question')}</span>
              <span className={styles.removeCol} />
            </div>
          )}
          <div className={styles.qqList}>
            {rows.map((r, i) => (
              <div className={`${styles.qqRow} ${categories.length > 0 ? styles.withTabs : ''}`} key={r.id || i}>
                <input
                  className={styles.qqIconInput}
                  value={r.icon}
                  onChange={e => update(i, { icon: e.target.value })}
                  placeholder="🙂"
                />
                <input
                  className={styles.qqTextInput}
                  value={localizedQuickQuestion(r, language).text}
                  onChange={e => updateText(i, 'text', e.target.value)}
                  placeholder={t('intel.settings.label')}
                />
                {categories.length > 0 && (
                  <select
                    className={styles.qqTabSelect}
                    value={r.category && categories.some(c => c.id === r.category) ? r.category : categories[0].id}
                    onChange={e => update(i, { category: e.target.value })}
                    aria-label={t('intel.settings.tab')}
                  >
                    {categories.map(c => <option key={c.id} value={c.id}>{localizedCategoryTitle(c, language)}</option>)}
                  </select>
                )}
                {/* The heading this tile sits under on the welcome screen.
                    Tiles sharing a topic are shown together under its name;
                    leave it empty and they all sit in one grid as before. */}
                <input
                  className={styles.qqTopicInput}
                  value={localizedQuickQuestion(r, language).group}
                  onChange={e => updateText(i, 'group', e.target.value)}
                  placeholder={t('intel.settings.topic')}
                />
                <input
                  className={styles.qqQuestionInput}
                  value={localizedQuickQuestion(r, language).question}
                  onChange={e => updateText(i, 'question', e.target.value)}
                  placeholder={t('intel.settings.question')}
                />
                <button className={styles.removeBtn} onClick={() => remove(i)} aria-label={t('intel.settings.remove')}>✕</button>
              </div>
            ))}
          </div>
          <div className={styles.actionsRow}>
            <button className={styles.addBtn} onClick={add}>{t('intel.settings.add')}</button>
            <div className={styles.saveGroup}>
              {error && (
                <span className={styles.errorNote} role="alert">
                  {error}{' '}
                  <button type="button" className={styles.reloadBtn} onClick={load}>{t('intel.settings.reload')}</button>
                </span>
              )}
              {saved && <span className={styles.savedNote}>{t('intel.settings.saved')}</span>}
              <button className={styles.saveBtn} onClick={save} disabled={saving}>
                {saving ? t('intel.settings.saving') : t('intel.settings.save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
