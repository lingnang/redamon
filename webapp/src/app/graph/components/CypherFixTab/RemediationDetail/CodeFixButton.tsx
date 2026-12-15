'use client'

import { memo } from 'react'
import Link from 'next/link'
import { Code, GitPullRequest, ExternalLink, AlertTriangle, RefreshCw, Settings } from 'lucide-react'
import { codefixSupported, remediationTypeLabel, type Remediation } from '@/lib/cypherfix-types'
import styles from './RemediationDetail.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface CodeFixButtonProps {
  remediation: Remediation
  onStartCodeFix: (remediationId: string) => void
  missingSettings?: string[]
  projectId?: string
}

export const CodeFixButton = memo(function CodeFixButton({
  remediation,
  onStartCodeFix,
  missingSettings = [],
  projectId,
}: CodeFixButtonProps) {
  const { t } = useI18n()
  // If PR already exists, show link instead
  if (remediation.prUrl) {
    return (
      <div className={styles.codeFixArea}>
        <a
          href={remediation.prUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.prLink}
        >
          <GitPullRequest size={16} />
          {t('cypherfix.viewPullRequest')}
          <ExternalLink size={12} />
        </a>
        <span className={styles.prStatus}>
{t('cypherfix.prStatus')}: {remediation.prStatus}
        </span>
      </div>
    )
  }

  // The run goes on with no tab open, so it can be opened again: a review may be waiting.
  if (remediation.status === 'in_progress') {
    return (
      <div className={styles.codeFixArea}>
        <button className={styles.codeFixBtn} onClick={() => onStartCodeFix(remediation.id)}>
          <Code size={16} />
          {t('cypherfix.openRunningCodeFix')}
        </button>
        <p className={styles.codeFixHint}>
          {t('cypherfix.fixRunsInBackground')}
        </p>
      </div>
    )
  }

  // If agent ran but couldn't fix - show notes and retry button
  if (remediation.status === 'no_fix') {
    return (
      <div className={styles.codeFixArea}>
        {remediation.agentNotes && (
          <div className={styles.agentNotes}>
            <AlertTriangle size={14} />
            <div>
              <strong>{t('cypherfix.agentCouldNotFix')}</strong>
              <p>{remediation.agentNotes}</p>
            </div>
          </div>
        )}
        <button
          className={styles.codeFixBtn}
          onClick={() => onStartCodeFix(remediation.id)}
          disabled={missingSettings.length > 0}
        >
          <RefreshCw size={16} />
          {t('cypherfix.retryCodeFixAgent')}
        </button>
      </div>
    )
  }

  if (!codefixSupported(remediation.remediationType)) {
    return (
      <div className={styles.codeFixArea}>
        <p className={styles.noCodeFix}>
          {t('cypherfix.manualInterventionRequired').replace('{type}', remediationTypeLabel(remediation.remediationType))}
        </p>
      </div>
    )
  }

  const settingsMissing = missingSettings.length > 0

  return (
    <div className={styles.codeFixArea}>
      {settingsMissing && (
        <div className={styles.settingsAlert}>
          <AlertTriangle size={14} />
          <span>
            {t('cypherfix.missingSettings').replace('{settings}', missingSettings.join(', '))}
            {t('cypherfix.updateProjectSettings')}
            {projectId && (
              <>
                {' '}
                <Link
                  href={`/projects/${projectId}/settings?tab=cypherfix`}
                  className={styles.settingsLink}
                >
                  <Settings size={12} />
                  {t('cypherfix.openCypherFixSettings')}
                </Link>
              </>
            )}
          </span>
        </div>
      )}
      <button
        className={styles.codeFixBtn}
        onClick={() => onStartCodeFix(remediation.id)}
        disabled={settingsMissing}
      >
        <Code size={16} />
        {t('cypherfix.startCodeFixAgent')}
      </button>
      {!settingsMissing && (
        <p className={styles.codeFixHint}>
          {t('cypherfix.codeFixProcessHint')}
        </p>
      )}
    </div>
  )
})
