'use client'

import { Crown } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import type { RootNotice } from '@/providers/AuthProvider'
import styles from './AdminNotices.module.css'

/**
 * The header's Root banner (step 2.5, ID-10, master plan §14.4): admins only, identity switch
 * on. While the boot's automatic choice waits for the host it names Root and how to change
 * it; an unconfirmed Root is protected but has no Root-only powers (it cannot transfer Root
 * yet), so the wording says when it can. With no Root, the Root-only actions wait for the
 * host. `undefined` (switch off, or the Root could not be read) and a confirmed Root show nothing.
 */
export function RootBanner({ root }: { root: RootNotice | null | undefined }) {
  const { t } = useI18n()
  if (root === undefined || (root && root.confirmed)) return null
  if (root === null) {
    return (
      <div role="status" aria-label={t('admin.rootBanner.noRootLabel')} className={`${styles.banner} ${styles.rootNotice}`}>
        <Crown size={14} className={styles.icon} aria-hidden />
        <span>
          <strong>{t('admin.rootBanner.noRootTitle')}</strong> {t('admin.rootBanner.noRootBody')} <code>./redamon.sh set-root &lt;email&gt;</code>.
        </span>
      </div>
    )
  }
  // The date as recorded (UTC), unambiguous in every locale.
  const on = root.chosenAt ? t('admin.rootBanner.onDate').replace('{date}', root.chosenAt.slice(0, 10)) : ''
  return (
    <div role="status" aria-label={t('admin.rootBanner.autoChosenLabel')} className={`${styles.banner} ${styles.rootNotice}`}>
      <Crown size={14} className={styles.icon} aria-hidden />
      <span>
        {t('admin.rootBanner.autoChosenPrefix')}<strong>{root.email}</strong>{t('admin.rootBanner.autoChosenSuffix')}{on}. {t('admin.rootBanner.confirmHint')} <code>./redamon.sh set-root &lt;email&gt;</code>.
      </span>
    </div>
  )
}
