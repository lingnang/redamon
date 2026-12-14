'use client'

import type { ReactNode } from 'react'
import { Shield, Scan, ArrowDown, Brain } from 'lucide-react'
import { TriageRunButton } from '@/components/triage/TriageRunButton'
import styles from './EmptyState.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface EmptyStateProps {
  onStartTriage: () => void
  projectId: string | null
  /** A run is live, so the button says so instead of offering a second one. */
  running?: boolean
  /** The live-run banner, when a run this page did not start is going. */
  banner?: ReactNode
}

export function EmptyState({ onStartTriage, projectId, running = false, banner }: EmptyStateProps) {
  const { t } = useI18n()
  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        {banner && <div className={styles.bannerSlot}>{banner}</div>}
        <div className={styles.iconWrapper}>
          <Shield size={48} strokeWidth={1.5} />
        </div>
        <h2 className={styles.title}>{t('cypherfix.noRemediations')}</h2>
        <p className={styles.description}>
          A triage run scores every finding in the graph, groups the ones that
          share a fix, and writes one fix item per group. The same run also
          produces the Priority Board&apos;s order, so both pages agree.
        </p>
        <div className={styles.steps}>
          <div className={styles.step}>
            <Scan size={16} />
            <span>{t('cypherfix.scoreFindings')}</span>
          </div>
          <ArrowDown size={14} className={styles.arrow} />
          <div className={styles.step}>
            <Brain size={16} />
            <span>{t('cypherfix.groupByFix')}</span>
          </div>
          <ArrowDown size={14} className={styles.arrow} />
          <div className={styles.step}>
            <Shield size={16} />
            <span>{t('cypherfix.oneFixPerGroup')}</span>
          </div>
        </div>
        <TriageRunButton
          projectId={projectId}
          onConfirm={onStartTriage}
          running={running}
          className={styles.startButton}
        />
      </div>
    </div>
  )
}
