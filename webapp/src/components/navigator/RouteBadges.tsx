'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { routeBadgeLabel, ROUTE_BADGES } from './messages'
import styles from './Navigator.module.css'

export function RouteBadges({ routes }: { routes: readonly string[] }) {
  const { t } = useI18n()
  const shown = routes.filter((r) => ROUTE_BADGES[r])
  if (!shown.length) return null
  return (
    <div className={styles.badges}>
      {shown.map((r) => (
        <span key={r} className={styles.badge} data-route={r}>{ROUTE_BADGES[r].icon} {routeBadgeLabel(r, t)}</span>
      ))}
    </div>
  )
}
