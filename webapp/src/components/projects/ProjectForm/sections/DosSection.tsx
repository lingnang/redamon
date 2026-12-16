'use client'

import type { Project } from '@prisma/client'
import { useI18n } from '@/i18n/I18nProvider'
import { Toggle } from '@/components/ui/Toggle/Toggle'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import styles from '../ProjectForm.module.css'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface DosSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

export function DosSection({ data, updateField }: DosSectionProps) {
  const { t } = useI18n()
  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.dos.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Agent-Skills" title={t('projects.dos.wikiTitle')} />
      </div>

      {/* Max Duration + Max Attempts */}
      <div className={styles.fieldRow}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.dos.maxDuration')}</label>
          <input
            type="number"
            className="textInput"
            value={data.dosMaxDuration ?? 60}
            onChange={(e) => updateField('dosMaxDuration', parseInt(e.target.value) || 60)}
            min={10}
            max={300}
          />
          <span className={styles.fieldHint}>
            {t('projects.dos.maxDurationHint')}
          </span>
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.dos.maxAttempts')}</label>
          <input
            type="number"
            className="textInput"
            value={data.dosMaxAttempts ?? 3}
            onChange={(e) => updateField('dosMaxAttempts', parseInt(e.target.value) || 3)}
            min={1}
            max={10}
          />
          <span className={styles.fieldHint}>
            {t('projects.dos.maxAttemptsHint')}
          </span>
        </div>
      </div>

      {/* Concurrent Connections */}
      <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.dos.concurrentConnections')}</label>
          <input
            type="number"
            className="textInput"
            value={data.dosConcurrentConnections ?? 1000}
            onChange={(e) => updateField('dosConcurrentConnections', parseInt(e.target.value) || 1000)}
            min={10}
            max={10000}
          />
          <span className={styles.fieldHint}>
            {t('projects.dos.concurrentConnectionsHint')}
          </span>
        </div>
      </div>

      <div className={styles.toggleRow}>
        <div>
          <span className={styles.toggleLabel}>{t('projects.dos.assessmentOnly')}</span>
          <p className={styles.toggleDescription}>
            {t('projects.dos.assessmentOnlyHint')}
          </p>
        </div>
        <Toggle
          checked={data.dosAssessmentOnly ?? false}
          onChange={(checked) => updateField('dosAssessmentOnly', checked)}
          aria-label={t('projects.dos.assessmentOnly')}
        />
      </div>
    </div>
  )
}
