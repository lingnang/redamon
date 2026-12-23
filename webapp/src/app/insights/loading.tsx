'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { Bone, CardGridBones, LoadingStatus, PanelBones, skeletonStyles as s } from '@/components/layout/AppLayout/RouteSkeleton'
import styles from './insights.module.css'
import { cx } from './ui/cx'

export default function InsightsLoading() {
  const { t } = useI18n()
  return (
    <div className={styles.root} aria-busy="true">
      <LoadingStatus label={t('layout.loading.page')} />
      <main className={cx('ins-scroll')}>
        <div className={cx('ins-page')}>
          <div className={s.stack}>
            <div className={s.row}>
              <Bone width={120} height={24} />
              <Bone width={220} height={16} />
              <span className={s.spacer} />
              <Bone width={200} height={30} />
              <Bone width={30} height={30} />
            </div>
            <Bone height={72} />
            <CardGridBones cards={4} />
            <div className={s.row}>
              {Array.from({ length: 5 }, (_, i) => <Bone key={i} width={96} height={26} />)}
            </div>
            <PanelBones rows={6} />
          </div>
        </div>
      </main>
    </div>
  )
}
