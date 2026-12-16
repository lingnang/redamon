'use client'

import type { Project } from '@prisma/client'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import styles from '../ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface SqliSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

export function SqliSection({ data, updateField }: SqliSectionProps) {
  const { t } = useI18n()
  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.sqli.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Agent-Skills" title={t('projects.sqli.wikiTitle')} />
      </div>

      {/* Level + Risk */}
      <div className={styles.fieldRow}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.sqli.level')}</label>
          <input
            type="number"
            className="textInput"
            value={data.sqliLevel ?? 1}
            onChange={(e) => updateField('sqliLevel', parseInt(e.target.value) || 1)}
            min={1}
            max={5}
          />
          <span className={styles.fieldHint}>
            {t('projects.sqli.levelHint')}
          </span>
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.sqli.risk')}</label>
          <input
            type="number"
            className="textInput"
            value={data.sqliRisk ?? 1}
            onChange={(e) => updateField('sqliRisk', parseInt(e.target.value) || 1)}
            min={1}
            max={3}
          />
          <span className={styles.fieldHint}>
            {t('projects.sqli.riskHint')}
          </span>
        </div>
      </div>

      {/* Tamper Scripts */}
      <div className={styles.fieldRow}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.sqli.tamperScripts')}</label>
          <input
            type="text"
            className="textInput"
            value={data.sqliTamperScripts ?? ''}
            onChange={(e) => updateField('sqliTamperScripts', e.target.value)}
            placeholder="e.g., space2comment,randomcase"
          />
          <span className={styles.fieldHint}>
            {t('projects.sqli.tamperHint')}
          </span>
        </div>
      </div>
    </div>
  )
}
