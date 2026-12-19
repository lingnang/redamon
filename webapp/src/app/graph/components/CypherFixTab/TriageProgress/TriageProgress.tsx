'use client'

import { memo } from 'react'
import { Loader2, CheckCircle, AlertCircle, X, Brain, CircleStop, Info } from 'lucide-react'
import {
  TRIAGE_PHASES,
  TRIAGE_PHASE_LABELS,
  type TriagePhase,
  type TriageFindingPayload,
} from '@/lib/cypherfix-types'
import styles from './TriageProgress.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

export const PHASE_LABELS = TRIAGE_PHASE_LABELS

const TRIAGE_SEVERITY_KEYS: Record<string, MessageKey> = {
  critical: 'cypherfix.criticalSeverity',
  high: 'cypherfix.high',
  medium: 'cypherfix.medium',
  low: 'cypherfix.low',
  info: 'cypherfix.info',
}

const LOCALIZED_PHASE_KEYS: Record<TriagePhase, MessageKey> = {
  authorizing: 'cypherfix.phase.authorizing',
  scoring: 'cypherfix.phase.scoring',
  grouping: 'cypherfix.phase.grouping',
  reviewing: 'cypherfix.phase.reviewing',
  writing_remediations: 'cypherfix.phase.writing_remediations',
  publishing: 'cypherfix.phase.publishing',
}

interface TriageProgressProps {
  isVisible: boolean
  phase: TriagePhase | null
  progress: number
  /** The newest findings; only the last few are listed. */
  findings: readonly TriageFindingPayload[]
  /** Every finding the run sent: `findings` is capped. */
  findingCount: number
  /** The finished run's own total of remediation items; null until it says. */
  remediationCount: number | null
  thinking: string
  error: string | null
  /** A message that is not a failure, e.g. a Stop refused while publishing. */
  notice?: string | null
  status: string
  /** Feature name for the header, e.g. "Priority Board". Defaults to the CypherFix
   *  wording so the CypherFix page is unchanged. */
  title?: string
  onClose: () => void
  onStop: () => void
}

export const TriageProgress = memo(function TriageProgress({
  isVisible,
  phase,
  progress,
  findings,
  findingCount,
  remediationCount,
  thinking,
  error,
  notice = null,
  status,
  title = 'Vulnerability Triage',
  onClose,
  onStop,
}: TriageProgressProps) {
  const { t } = useI18n()
  if (!isVisible) return null

  const displayTitle = title === 'Vulnerability Triage' ? t('cypherfix.vulnerabilityTriage') : title
  const isRunning = status === 'running' || status === 'connecting'
  const isCompleted = status === 'completed'
  const isError = status === 'error'
  const isStopped = status === 'stopped'
  const isPublishing = phase === 'publishing'
  const phaseLabel = phase ? t(LOCALIZED_PHASE_KEYS[phase]) : t('cypherfix.starting')
  const phaseIndex = phase ? TRIAGE_PHASES.indexOf(phase) : -1

  return (
    <div className={styles.overlay}>
      <div className={styles.card}>
        {/* Header */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            {isRunning && <Loader2 size={16} className={styles.spinner} />}
            {isCompleted && <CheckCircle size={16} className={styles.successIcon} />}
            {isError && <AlertCircle size={16} className={styles.errorIcon} />}
            {isStopped && <CircleStop size={16} className={styles.stoppedIcon} />}
            <span className={styles.headerTitle}>
              {isCompleted ? `${displayTitle} ${t('cypherfix.complete')}`
                : isError ? `${displayTitle} ${t('cypherfix.failed')}`
                  : isStopped ? `${displayTitle} ${t('cypherfix.stopped')}` : displayTitle}
            </span>
          </div>
          <div className={styles.headerRight}>
            {isRunning && (
              // Hiding is not stopping: the run goes on, and the page shows it
              // as its banner.
              <button className={styles.stopBtn} onClick={onClose} title={t('cypherfix.hideRunContinues')}>
                {t('cypherfix.hide')}
              </button>
            )}
            {isRunning && (
              <button
                className={styles.stopBtn}
                onClick={onStop}
                disabled={isPublishing}
                title={isPublishing ? t('cypherfix.publishingStopRefusal') : t('cypherfix.stopRunNothingPublished')}
              >
                {t('cypherfix.stop')}
              </button>
            )}
            {(isCompleted || isError || isStopped) && (
              <button className={styles.closeBtn} onClick={onClose} aria-label={t('cypherfix.closePanel')}>
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Progress */}
        <div className={styles.progressSection}>
          <div className={styles.progressBar}>
            <div
              className={styles.progressFill}
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <div className={styles.phaseLabel}>{phaseLabel}</div>
          <ol className={styles.steps} aria-label={t('cypherfix.runPhases')}>
            {TRIAGE_PHASES.map((step: TriagePhase, i) => {
              const state = isCompleted || i < phaseIndex ? 'done'
                : i === phaseIndex ? 'current' : 'todo'
              return (
                <li
                  key={step}
                  className={`${styles.step} ${styles[`step_${state}`] ?? ''}`}
                  aria-current={state === 'current' ? 'step' : undefined}
                >
                  {t(LOCALIZED_PHASE_KEYS[step])}
                </li>
              )
            })}
          </ol>
        </div>

        {notice && (
          <div className={styles.noticeBox} role="status">
            <Info size={14} />
            {notice}
          </div>
        )}

        {isStopped && (
          <div className={styles.stoppedSection}>
            <p>
              {t('cypherfix.stoppedBeforePublishing')}
            </p>
            <button className={styles.stopBtn} onClick={onClose}>{t('cypherfix.close')}</button>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className={styles.errorBox}>
            <AlertCircle size={14} />
            {error}
          </div>
        )}

        {/* Thinking */}
        {thinking && isRunning && (
          <div className={styles.thinkingSection}>
            <Brain size={12} className={styles.thinkingIcon} />
            <span className={styles.thinkingText}>
              {thinking.length > 200 ? thinking.slice(-200) + '...' : thinking}
            </span>
          </div>
        )}

        {/* Live findings */}
        {findings.length > 0 && (
          <div className={styles.findingsSection}>
            <div className={styles.findingsHeader}>
              {t('cypherfix.findings')}: {findingCount.toLocaleString()}
            </div>
            <div className={styles.findingsList}>
              {findings.slice(-6).map((f, i) => (
                <div key={i} className={styles.findingItem}>
                  <span className={`${styles.findingSeverity} ${styles[`sev_${TRIAGE_SEVERITY_KEYS[f.severity.toLowerCase()] ? t(TRIAGE_SEVERITY_KEYS[f.severity.toLowerCase()]) : f.severity}`]}`}>
                    {f.severity}
                  </span>
                  <span className={styles.findingTitle}>{f.title}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Completed summary */}
        {isCompleted && (
          <div className={styles.completedSection}>
            <p>{t('cypherfix.generated')} {(remediationCount ?? findingCount).toLocaleString()} {t('cypherfix.remediationItems')}.</p>
            <button className={styles.viewBtn} onClick={onClose}>
              {t('cypherfix.viewDashboard')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
})
