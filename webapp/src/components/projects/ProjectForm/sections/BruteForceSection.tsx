'use client'

import type { Project } from '@prisma/client'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { Toggle } from '@/components/ui/Toggle/Toggle'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import styles from '../ProjectForm.module.css'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface HydraSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

// Hydra's -e flags, stored concatenated in hydraExtraChecks.
const EXTRA_CHECKS = [
  { flag: 'n', label: 'projects.hydra.extraCheck.nullPassword' as MessageKey },
  { flag: 's', label: 'projects.hydra.extraCheck.usernamePassword' as MessageKey },
  { flag: 'r', label: 'projects.hydra.extraCheck.reversedUsername' as MessageKey },
]

export function HydraSection({ data, updateField }: HydraSectionProps) {
  const { t } = useI18n()
  const extraChecks = (data.hydraExtraChecks ?? 'nsr') as string

  const toggleExtraCheck = (flag: string) => {
    let current = extraChecks
    if (current.includes(flag)) {
      current = current.replace(flag, '')
    } else {
      current += flag
    }
    updateField('hydraExtraChecks', current)
  }

  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.hydra.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Project-Settings-Reference#hydra-credential-testing" title={t('projects.hydra.wikiTitle')} />
      </div>

      {/* Threads + Wait Between Connections */}
      <div className={styles.fieldRow}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.hydra.threads')}</label>
          <input
            type="number"
            className="textInput"
            value={data.hydraThreads ?? 16}
            onChange={(e) => updateField('hydraThreads', parseInt(e.target.value) || 16)}
            min={1}
            max={64}
          />
          <span className={styles.fieldHint}>
            {t('projects.hydra.threadsHint')}
          </span>
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.hydra.waitBetweenConnections')}</label>
          <input
            type="number"
            className="textInput"
            value={data.hydraWaitBetweenConnections ?? 0}
            onChange={(e) => updateField('hydraWaitBetweenConnections', parseInt(e.target.value) || 0)}
            min={0}
            max={300}
          />
          <span className={styles.fieldHint}>
            {t('projects.hydra.waitBetweenConnectionsHint')}
          </span>
        </div>
      </div>

      {/* Connection Timeout + Max Wordlist Attempts */}
      <div className={styles.fieldRow}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.hydra.connectionTimeout')}</label>
          <input
            type="number"
            className="textInput"
            value={data.hydraConnectionTimeout ?? 32}
            onChange={(e) => updateField('hydraConnectionTimeout', parseInt(e.target.value) || 32)}
            min={5}
            max={120}
          />
          <span className={styles.fieldHint}>
            {t('projects.hydra.connectionTimeoutHint')}
          </span>
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.hydra.maxWordlistAttempts')}</label>
          <input
            type="number"
            className="textInput"
            value={data.hydraMaxWordlistAttempts ?? 3}
            onChange={(e) => updateField('hydraMaxWordlistAttempts', parseInt(e.target.value) || 3)}
            min={1}
            max={10}
          />
          <span className={styles.fieldHint}>
            {t('projects.hydra.maxWordlistAttemptsHint')}
          </span>
        </div>
      </div>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.hydra.stopOnFirstFound')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.hydra.stopOnFirstFoundHint')}
            </p>
          </div>
          <Toggle
            checked={data.hydraStopOnFirstFound ?? true}
            onChange={(checked) => updateField('hydraStopOnFirstFound', checked)}
            aria-label={t('projects.hydra.stopOnFirstFound')}
          />
        </div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.hydra.verboseOutput')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.hydra.verboseOutputHint')}
            </p>
          </div>
          <Toggle
            checked={data.hydraVerbose ?? true}
            onChange={(checked) => updateField('hydraVerbose', checked)}
            aria-label={t('projects.hydra.verboseOutput')}
          />
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <span className={styles.fieldLabel}>{t('projects.hydra.extraPasswordChecks')}</span>
        <div className={styles.chipGroup} role="group" aria-label={t('projects.hydra.extraPasswordChecks')}>
          {EXTRA_CHECKS.map(check => {
            const on = extraChecks.includes(check.flag)
            return (
              <button
                key={check.flag}
                type="button"
                aria-pressed={on}
                className={`${styles.chip} ${on ? styles.chipOn : ''}`}
                onClick={() => toggleExtraCheck(check.flag)}
              >
                {t(check.label)}
              </button>
            )
          })}
        </div>
        <span className={styles.fieldHint}>
          {t('projects.hydra.extraPasswordChecksHint')}
        </span>
      </div>
    </div>
  )
}
