'use client'

import { Bone, LoadingStatus, PanelBones, skeletonStyles as s } from '@/components/layout/AppLayout/RouteSkeleton'
import styles from './admin.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * Rendered inside AdminLayout, so the governance switch's notFound() still decides on the server
 * before it shows, and inside AdminConsole's content area, which renders it only for a section the
 * person may open. It holds no data.
 */
export default function AdminLoading() {
  const { t } = useI18n()
  return (
    <div className={styles.page} aria-busy="true">
      <LoadingStatus label={t('admin.loadingIamConsole')} />
      <div className={styles.header}>
        <div className={s.stack}>
          <Bone width={200} height={24} />
          <Bone width={360} height={14} />
        </div>
        <Bone width={120} height={30} />
      </div>
      <PanelBones rows={8} />
    </div>
  )
}
