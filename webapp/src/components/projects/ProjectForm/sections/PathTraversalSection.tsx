'use client'

import type { Project } from '@prisma/client'
import { Toggle } from '@/components/ui/Toggle/Toggle'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import styles from '../ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface PathTraversalSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onOpenRoe?: () => void
}

export function PathTraversalSection({ data, updateField, onOpenRoe }: PathTraversalSectionProps) {
  const { t } = useI18n()
  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.pathTraversal.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Agent-Skills" title={t('projects.pathTraversal.wikiTitle')} />
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.pathTraversal.subWorkflowInjection')}</h3>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.pathTraversal.oobWorkflow')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.pathTraversal.oobDescription')}
            </p>
          </div>
          <Toggle
            checked={data.pathTraversalOobCallbackEnabled ?? true}
            onChange={(checked) => updateField('pathTraversalOobCallbackEnabled', checked)}
            aria-label={t('projects.pathTraversal.oobWorkflow')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.pathTraversal.phpWrappers')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.pathTraversal.phpDescription')}
            </p>
          </div>
          <Toggle
            checked={data.pathTraversalPhpWrappersEnabled ?? true}
            onChange={(checked) => updateField('pathTraversalPhpWrappersEnabled', checked)}
            aria-label={t('projects.pathTraversal.phpWrappers')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.pathTraversal.archiveExtraction')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.pathTraversal.archiveDescription')}
            </p>
          </div>
          <Toggle
            checked={data.pathTraversalArchiveExtractionEnabled ?? false}
            onChange={(checked) => updateField('pathTraversalArchiveExtractionEnabled', checked)}
            aria-label={t('projects.pathTraversal.archiveExtraction')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.pathTraversal.payloadReference')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.pathTraversal.payloadDescription')}
            </p>
          </div>
          <Toggle
            checked={data.pathTraversalPayloadReferenceEnabled ?? true}
            onChange={(checked) => updateField('pathTraversalPayloadReferenceEnabled', checked)}
            aria-label={t('projects.pathTraversal.payloadReference')}
          />
        </div>
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.pathTraversal.probeParameters')}</h3>

      <div className={styles.fieldRow}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.pathTraversal.requestTimeout')}</label>
          <input
            type="number"
            className="textInput"
            value={data.pathTraversalRequestTimeout ?? 10}
            onChange={(e) => updateField('pathTraversalRequestTimeout', parseInt(e.target.value) || 10)}
            min={1}
            max={120}
          />
          <span className={styles.fieldHint}>
            {t('projects.pathTraversal.requestHint')}
          </span>
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.pathTraversal.oobProvider')}</label>
          <input
            type="text"
            className="textInput"
            value={data.pathTraversalOobProvider ?? 'oast.fun'}
            onChange={(e) => updateField('pathTraversalOobProvider', e.target.value)}
            placeholder="oast.fun"
          />
          <span className={styles.fieldHint}>
            {t('projects.pathTraversal.oobProviderHint')}
          </span>
        </div>
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.pathTraversal.routeExposureFindings')}</h3>
      {data.routeExposureEnabled ? (
        <div>
          <div className={styles.toggleRow}>
            <div>
              <span className={styles.toggleLabel}>{t('projects.pathTraversal.reconstructGit')}</span>
              <p className={styles.toggleDescription}>
                {t('projects.pathTraversal.reconstructGitDescription')}
              </p>
              <p className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
                {t('projects.pathTraversal.needsExfiltration')}{' '}
                {onOpenRoe ? (
                  <button
                    type="button"
                    onClick={onOpenRoe}
                    style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent-primary)',
                             fontWeight: 500, cursor: 'pointer' }}
                  >
                    {t('projects.pathTraversal.roe')}
                  </button>
                ) : (
                  <>{t('projects.pathTraversal.roe')}</>
                )}
                .
              </p>
            </div>
            <Toggle
              checked={data.pathTraversalGitReconstructEnabled ?? false}
              onChange={(checked) => updateField('pathTraversalGitReconstructEnabled', checked)}
              aria-label={t('projects.pathTraversal.reconstructGit')}
            />
          </div>
          <div className={styles.toggleRow}>
            <div>
              <span className={styles.toggleLabel}>{t('projects.pathTraversal.validateSecrets')}</span>
              <p className={styles.toggleDescription}>
                {t('projects.pathTraversal.validateSecretsDescription')}
              </p>
            </div>
            <Toggle
              checked={data.pathTraversalValidateSecretsEnabled ?? false}
              onChange={(checked) => updateField('pathTraversalValidateSecretsEnabled', checked)}
              aria-label={t('projects.pathTraversal.validateSecrets')}
            />
          </div>
        </div>
      ) : (
        <p className={styles.fieldHint}>
          {t('projects.pathTraversal.routeExposureOff')}
        </p>
      )}
    </div>
  )
}
