'use client'

import { memo } from 'react'
import { Filter, X } from 'lucide-react'
import type { RemediationSeverity, RemediationStatus } from '@/lib/cypherfix-types'
import styles from './RemediationDashboard.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const SEVERITIES: RemediationSeverity[] = ['critical', 'high', 'medium', 'low', 'info']
const STATUSES: RemediationStatus[] = ['pending', 'in_progress', 'no_fix', 'code_review', 'pr_created', 'resolved', 'dismissed']

interface RemediationFiltersProps {
  severityFilter?: RemediationSeverity
  statusFilter?: RemediationStatus
  onSeverityChange: (severity: RemediationSeverity | undefined) => void
  onStatusChange: (status: RemediationStatus | undefined) => void
}

export const RemediationFilters = memo(function RemediationFilters({
  severityFilter,
  statusFilter,
  onSeverityChange,
  onStatusChange,
}: RemediationFiltersProps) {
  const { t } = useI18n()
  const statusLabels: Record<RemediationStatus, string> = {
    pending: t('cypherfix.pending'), in_progress: t('cypherfix.inProgress'), no_fix: t('cypherfix.noFix'),
    code_review: t('cypherfix.codeReview'), pr_created: t('cypherfix.prCreated'), resolved: t('cypherfix.resolved'), dismissed: t('cypherfix.dismissed'),
  }
  const severityLabels: Record<RemediationSeverity, string> = {
    critical: t('cypherfix.criticalSeverity'), high: t('cypherfix.high'), medium: t('cypherfix.medium'), low: t('cypherfix.low'), info: t('cypherfix.info'),
  }
  const hasFilters = !!severityFilter || !!statusFilter

  return (
    <div className={styles.filters}>
      <Filter size={12} className={styles.filterIcon} />

      <select
        className={styles.filterSelect}
        value={severityFilter || ''}
        onChange={e => onSeverityChange((e.target.value || undefined) as RemediationSeverity | undefined)}
      >
        <option value="" >{t('cypherfix.allSeverities')}</option>
        {SEVERITIES.map(s => (
          <option key={s} value={s}>{severityLabels[s]}</option>
        ))}
      </select>

      <select
        className={styles.filterSelect}
        value={statusFilter || ''}
        onChange={e => onStatusChange((e.target.value || undefined) as RemediationStatus | undefined)}
      >
        <option value="" >{t('cypherfix.allStatuses')}</option>
        {STATUSES.map(s => (
          <option key={s} value={s}>{statusLabels[s]}</option>
        ))}
      </select>

      {hasFilters && (
        <button
          className={styles.clearFilters}
          onClick={() => {
            onSeverityChange(undefined)
            onStatusChange(undefined)
          }}
        >
          <X size={12} />
          {t('cypherfix.clear')}
        </button>
      )}
    </div>
  )
})
