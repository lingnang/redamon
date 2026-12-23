'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { Bone, LoadingStatus, RowBones, skeletonStyles as s } from '@/components/layout/AppLayout/RouteSkeleton'
import styles from './page.module.css'

export default function ReportsLoading() {
  const { t } = useI18n()
  return (
    <div className={styles.page} aria-busy="true">
      <LoadingStatus label={t('layout.loading.page')} />
      <div className={styles.header}>
        <div className={s.row}>
          <Bone width={18} height={18} />
          <Bone width={170} height={20} />
        </div>
        <div className={s.row}>
          <Bone width={220} height={30} />
          <Bone width={150} height={30} />
        </div>
      </div>
      <div className={s.listBody}>
        <RowBones rows={6} height={56} />
      </div>
    </div>
  )
}
