'use client'

import { Info } from 'lucide-react'
import styles from './ActiveVersionOnlyNotice.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface ActiveVersionOnlyNoticeProps {
  /** Label of the version that IS the live graph (what the panel below shows). */
  activeVersionLabel: string
  /** Label of the past version the user is currently viewing. */
  viewedVersionLabel: string
  onOpenManager?: () => void
}

/**
 * F0: the RedZone / analytics panels run rich Cypher against the LIVE graph by
 * project_id, so they always reflect the ACTIVE version and cannot be recomputed
 * from a stored snapshot. Rather than silently showing active-version numbers
 * under a past-version header, say so - and point at Activate, which is the
 * supported way to analyze an older version.
 */
export function ActiveVersionOnlyNotice({
  activeVersionLabel,
  viewedVersionLabel,
  onOpenManager,
}: ActiveVersionOnlyNoticeProps) {
  const { t } = useI18n()
  return (
    <div className={styles.notice} role="status">
      <Info size={16} className={styles.icon} />
      <div>
        <p className={styles.title}>
          {t('graph.versions.activeVersionAnalysisTitle').replace('{activeVersion}', activeVersionLabel)}
        </p>
        <p className={styles.text}>
          {t('graph.versions.viewingSnapshotNote').replace('{viewedVersion}', viewedVersionLabel)}{' '}
          {onOpenManager ? (
            <button className={styles.link} onClick={onOpenManager}>
              {t('graph.versions.activateThisVersion')}
            </button>
           ) : t('graph.versions.activateThisVersion')}{' '}
          {t('graph.versions.toAnalyzeIt')}
        </p>
      </div>
    </div>
  )
}

export default ActiveVersionOnlyNotice
