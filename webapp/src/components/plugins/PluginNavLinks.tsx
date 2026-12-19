'use client'

import Link from 'next/link'
import { useI18n } from '@/i18n/I18nProvider'
import { usePluginContributions } from '@/hooks/usePluginContributions'
import { errorMessage } from '@/lib/apiError'
import { PluginBadge } from './PluginBadge'
import { PluginIcon } from './pluginIcons'
import styles from './PluginNavLinks.module.css'

/** The plugins' own pages, listed on the Plugins page (nav entries never go in the global header). */
export function PluginNavLinks() {
  const { t } = useI18n()
  const { data, error, refetch } = usePluginContributions()
  const withNav = (data ?? []).filter((c) => c.nav)
  if (!data && error) {
    return (
      <div className={styles.loadError} role="status" data-testid="plugin-nav-error">
        <span>{errorMessage(error, t('plugins.pluginItemsLoadFailed'))}</span>
        <button type="button" className="secondaryButton" onClick={() => void refetch()}>
          {t('plugins.retry')}
        </button>
      </div>
    )
  }
  if (withNav.length === 0) return null
  return (
    <section className={styles.section} aria-label={t('plugins.pluginPages')}>
      {withNav.map((c) => {
        return (
          <div key={c.pluginId} className={styles.entry}>
            <PluginIcon name={c.nav!.icon} size={14} aria-hidden />
            <span className={styles.label}>{c.nav!.label}</span>
            <PluginBadge label={c.displayName} />
            {c.updating && <span className={styles.updating}>{t('plugins.updating')}</span>}
            <Link href={`/plugins/${c.pluginId}`} className="secondaryButton" aria-label={t('plugins.openPlugin').replace('{name}', c.nav!.label)}>
              {t('common.open')}
            </Link>
          </div>
        )
      })}
    </section>
  )
}
