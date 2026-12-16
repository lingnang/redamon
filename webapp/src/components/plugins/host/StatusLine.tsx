'use client'

import { Loader2 } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './host.module.css'

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <div className={styles.loading}>
      <Loader2 size={14} className={styles.spin} aria-hidden /> {label ?? t('plugins.host.loading')}
    </div>
  )
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className={styles.error} role="alert">
      {message}
    </div>
  )
}

export function Message({ message }: { message: string }) {
  return (
    <div className={styles.message} role="status">
      {message}
    </div>
  )
}
