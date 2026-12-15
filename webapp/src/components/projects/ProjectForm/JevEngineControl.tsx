'use client'

import { AlertTriangle } from 'lucide-react'
import type { JevProviderStatus } from '@/hooks/useHasJevProvider'
import styles from './JevEngineControl.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface JevEngineControlProps {
  /** true = the hook runs on Jev; false = on the LLM in aiPipelineModel. */
  value: boolean
  /** Writes the specific *AiUseJev field. Each caller passes a literal field name. */
  onSelect: (useJev: boolean) => void
  /** Whether AI is active for this hook (aiInPipeline, and any per-hook flag). */
  enabled: boolean
  jevStatus: JevProviderStatus
  /** Why the control is disabled when `enabled` is false. Defaults to the master switch. */
  disabledHint?: string
  /**
   * `engine` (default): LLM | Jev on an LLM hook. `jevOnly`: Off | Jev on a hook
   * that has no LLM twin, where false means the step runs without AI.
   */
  variant?: 'engine' | 'jevOnly'
}

/**
 * The LLM | Jev engine switch under a recon AI hook, or the Off | Jev switch of
 * a Jev-only hook (`variant="jevOnly"`). Both follow the same rules.
 *
 * It never auto-resets a stored `true`: a project with no valid selected provider
 * keeps the choice (the hook falls back to its static list at scan time), and a
 * badge says so. Switching a disabled-but-selected Jev back to LLM is allowed.
 * The server (validateJevEngineChange) is the authority on a switch-on.
 */
export function JevEngineControl({
  value, onSelect, enabled, jevStatus, disabledHint, variant = 'engine',
}: JevEngineControlProps) {
  const { t } = useI18n()
  const jevOnly = variant === 'jevOnly'
  const noToken = jevStatus === 'no'
  const loading = jevStatus === 'loading'
  const error = jevStatus === 'error'

  // A failed lookup must not invite a switch-on without a validated selection.
  const jevButtonDisabled = !enabled || loading || (jevStatus !== 'yes' && !value)

  const jevTitle = !enabled
    ? disabledHint ?? t('projects.jev.enableAiFirst')
    : loading
    ? t('projects.jev.checkingProvider')
    : noToken
    ? t('projects.jev.selectProviderHint')
    : error
    ? t('projects.jev.providerCheckFailed')
    : jevOnly
    ? t('projects.jev.runHookOnProvider')
    : t('projects.jev.useProviderInsteadOfLlm')

  return (
    <div className={styles.wrap}>
      <div className={styles.segmented} role="group" aria-label={jevOnly ? t('projects.jev.hook') : t('projects.jev.aiEngine')}>
        <button
          type="button"
          className={`${styles.option} ${!value ? styles.active : ''}`}
          aria-pressed={!value}
          disabled={!enabled}
          title={!enabled ? jevTitle
            : jevOnly ? t('projects.jev.leaveHookOff')
            : t('projects.jev.useLlm')}
          onClick={() => onSelect(false)}
        >
          {jevOnly ? t('projects.jev.off') : 'LLM'}
        </button>
        <button
          type="button"
          className={`${styles.option} ${value ? styles.active : ''}`}
          aria-pressed={value}
          disabled={jevButtonDisabled}
          title={jevTitle}
          onClick={() => onSelect(true)}
        >
          Jev
        </button>
      </div>
      {error && (
        <span className={styles.note} role="status">
          <AlertTriangle size={12} /> {t('projects.jev.checkFailedFallback')}
        </span>
      )}
      {value && noToken && (
        <span className={styles.badge}>
          {t('projects.jev.noValidSelectionFallback')}
        </span>
      )}
    </div>
  )
}
