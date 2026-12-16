'use client'

import { Scale, ArrowUpCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { DISCLAIMER_GITHUB_URL } from '@/lib/disclaimerVersion'
import { useVersionCheck } from '@/hooks/useVersionCheck'
import { usePreferencePersistError } from '@/hooks/useUserPreferences'
import { useErrorToast } from '@/hooks/useErrorToast'
import { SystemMeter } from '@/components/system/SystemMeter'
import styles from './Footer.module.css'
import { useI18n } from '@/i18n/I18nProvider'

export function Footer() {
  const { t } = useI18n()
  const currentYear = new Date().getFullYear()
  const { currentVersion, latestVersion, updateAvailable } = useVersionCheck()
  const router = useRouter()
  // Mounted on every page, unlike the tables and the graph that write preferences.
  useErrorToast(usePreferencePersistError(), t('layout.footer.preferenceNotSaved'))

  return (
    <footer className={styles.footer}>
      <div className={styles.content}>
        <div className={styles.left}>
          <span className={styles.copyright}>
            {t('layout.footer.copyright').replace('{year}', String(currentYear))}
          </span>
          <a
            href={DISCLAIMER_GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.legalLink}
          >
            <Scale size={12} />
            {t('layout.footer.legalTerms')}
          </a>
        </div>
        <div className={styles.right}>
          <SystemMeter />
          <div className={styles.versionWrapper}>
            {updateAvailable && latestVersion && (
              <button
                className={styles.updateBadge}
                onClick={() => router.push('/settings?tab=system')}
                title={t('layout.footer.updateTo').replace('{version}', String(latestVersion))}
              >
                <ArrowUpCircle size={12} />
                {t('layout.footer.versionAvailable').replace('{version}', String(latestVersion))}
              </button>
            )}
            <span className={styles.version}>v{currentVersion}</span>
          </div>
        </div>
      </div>
    </footer>
  )
}
