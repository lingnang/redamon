'use client'

import { memo } from 'react'
import { Lightbulb } from 'lucide-react'
import { fixComplexityLabel, type Remediation } from '@/lib/cypherfix-types'
import styles from './RemediationDetail.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface SolutionSectionProps {
  remediation: Remediation
}

export const SolutionSection = memo(function SolutionSection({ remediation }: SolutionSectionProps) {
  const { t } = useI18n()
  if (!remediation.solution) return null

  return (
    <div className={styles.section}>
      <h4 className={styles.sectionTitle}>
        <Lightbulb size={14} />
        {t('cypherfix.suggestedSolution')}
      </h4>
      <div className={styles.solutionText}>{remediation.solution}</div>

      <div className={styles.metaRow}>
        <span className={styles.metaLabel}>{t('cypherfix.complexity')}：</span>
        <span className={styles.metaValue}>{fixComplexityLabel(remediation.fixComplexity)}</span>
        <span className={styles.metaLabel}>{t('cypherfix.estimatedFiles')}：</span>
        <span className={styles.metaValue}>{remediation.estimatedFiles}</span>
      </div>
    </div>
  )
})
