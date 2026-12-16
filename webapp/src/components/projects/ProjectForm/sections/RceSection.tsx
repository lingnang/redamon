'use client'

import type { Project } from '@prisma/client'
import { Toggle } from '@/components/ui/Toggle/Toggle'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import styles from '../ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface RceSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onOpenRoe?: () => void
}

export function RceSection({ data, updateField, onOpenRoe }: RceSectionProps) {
  const { t } = useI18n()
  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.rce.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Agent-Skills" title={t('projects.rce.wikiTitle')} />
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.rce.subWorkflowInjection')}</h3>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.rce.oobWorkflow')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.rce.oobDescription')}
            </p>
          </div>
          <Toggle
            checked={data.rceOobCallbackEnabled ?? true}
            onChange={(checked) => updateField('rceOobCallbackEnabled', checked)}
            aria-label={t('projects.rce.oobWorkflow')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.rce.deserializationWorkflow')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.rce.deserializationDescription')}
            </p>
          </div>
          <Toggle
            checked={data.rceDeserializationEnabled ?? true}
            onChange={(checked) => updateField('rceDeserializationEnabled', checked)}
            aria-label={t('projects.rce.deserializationWorkflow')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.rce.aggressivePayloads')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.rce.aggressiveDescription')}
            </p>
          </div>
          <Toggle
            checked={data.rceAggressivePayloads ?? false}
            onChange={(checked) => updateField('rceAggressivePayloads', checked)}
            aria-label={t('projects.rce.aggressivePayloads')}
          />
        </div>
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.rce.routeExposureFindings')}</h3>
      {data.routeExposureEnabled ? (
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.rce.analyseHeapdumps')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.rce.heapdumpDescription')}
            </p>
            <p className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
              {t('projects.rce.needsExfiltration')}{' '}
              {onOpenRoe ? (
                <button
                  type="button"
                  onClick={onOpenRoe}
                  style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent-primary)',
                           fontWeight: 500, cursor: 'pointer' }}
                >
                  {t('projects.rce.roe')}
                </button>
              ) : (
                <>{t('projects.rce.roe')}</>
              )}
              .
            </p>
          </div>
          <Toggle
            checked={data.rceHeapdumpAnalysisEnabled ?? false}
            onChange={(checked) => updateField('rceHeapdumpAnalysisEnabled', checked)}
            aria-label={t('projects.rce.analyseHeapdumps')}
          />
        </div>
      ) : (
        <p className={styles.fieldHint}>
          {t('projects.rce.routeExposureOff')}
        </p>
      )}
    </div>
  )
}
