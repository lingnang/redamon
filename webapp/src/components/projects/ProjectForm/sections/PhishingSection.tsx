'use client'

import type { Project } from '@prisma/client'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import styles from '../ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface PhishingSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

export function PhishingSection({ data, updateField }: PhishingSectionProps) {
  const { t } = useI18n()
  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.phishing.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Project-Settings-Reference#social-engineering-simulation" title={t('projects.phishing.wikiTitle')} />
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel}>{t('projects.phishing.smtpConfig')}</label>
        <textarea
          className={`textarea ${styles.monoTextarea}`}
          value={data.phishingSmtpConfig ?? ''}
          onChange={(e) => updateField('phishingSmtpConfig', e.target.value)}
          placeholder={`SMTP_HOST: smtp.gmail.com\nSMTP_PORT: 587\nSMTP_USER: pentest@gmail.com\nSMTP_PASS: abcd efgh ijkl mnop\nSMTP_FROM: it-support@company.com\nUSE_TLS: true`}
          rows={6}
        />
        <span className={styles.fieldHint}>
          {t('projects.phishing.smtpHint')}
        </span>
      </div>
    </div>
  )
}
