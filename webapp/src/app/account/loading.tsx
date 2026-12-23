'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { Bone, LoadingStatus, RowBones } from '@/components/layout/AppLayout/RouteSkeleton'
import styles from './page.module.css'

export default function AccountLoading() {
  const { t } = useI18n()
  return (
    <main className={styles.page} aria-busy="true">
      <LoadingStatus label={t('layout.loading.page')} />
      <div className={styles.header}>
        <Bone width={160} height={24} />
        <Bone width="60%" height={14} />
      </div>
      {[3, 4, 3].map((rows, i) => (
        <section key={i} className={styles.section}>
          <Bone width={140} height={16} />
          <RowBones rows={rows} height={30} />
        </section>
      ))}
    </main>
  )
}
