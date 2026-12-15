'use client'

import { use } from 'react'
import { ExternalLink } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import { safeExternalUrl } from '@/lib/plugins/externalLink'
import styles from './page.module.css'

export default function ExternalLinkPage({ searchParams }: { searchParams: Promise<{ url?: string | string[] }> }) {
  const { t } = useI18n()
  const { url: raw } = use(searchParams)
  const url = typeof raw === 'string' ? safeExternalUrl(raw) : null

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>{t('plugins.leavingRedAmon')}</h1>
        {url ? (
          <>
            <p className={styles.text}>{t('plugins.externalLinkNotice')}</p>
            <code className={styles.url} data-testid="external-url">{url}</code>
            <p className={styles.host}>{t('plugins.host')}: <strong>{new URL(url).host}</strong></p>
            <a className="primaryButton" href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden /> {t('plugins.openExternalLink')}</a>
          </>
        ) : (
          <p className={styles.text}>{t('plugins.externalLinkBlocked')}</p>
        )}
      </div>
    </main>
  )
}
