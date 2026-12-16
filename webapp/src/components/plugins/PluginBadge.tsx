'use client'

import { Puzzle } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './plugins.module.css'

/** Marks what a RedAmon plugin contributes, so it is never mistaken for core UI (or for MCP Tool Plugins). */
export function PluginBadge({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <span className={styles.badge} title={t('plugins.badgeTitle')}>
      <Puzzle size={10} aria-hidden />
      {label ?? t('plugins.badgeLabel')}
    </span>
  )
}
