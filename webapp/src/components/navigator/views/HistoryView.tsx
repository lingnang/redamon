'use client'

import { Trash2, Plus } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import styles from '../Navigator.module.css'

export interface ThreadItem {
  id: string
  title: string
  lastMessageAt: string
}

function relative(iso: string, t: (key: any) => string): string {
  const ms = Date.now() - new Date(iso).getTime()
  const min = Math.round(ms / 60_000)
  if (min < 1) return t('navigator.justNow')
  if (min < 60) return t('navigator.minutesAgo').replace('{count}', String(min))
  const h = Math.round(min / 60)
  if (h < 24) return t('navigator.hoursAgo').replace('{count}', String(h))
  const d = Math.round(h / 24)
  return d === 1 ? t('navigator.yesterday') : t('navigator.daysAgo').replace('{count}', String(d))
}

/** The person's conversations on the current project (plan §9.10). */
export function HistoryView({ threads, loading, error, activeId, retentionDays, onOpen, onNew, onDelete, onRetry }: {
  threads: readonly ThreadItem[]
  loading: boolean
  error: string | null
  activeId: string | null
  retentionDays: number | null
  onOpen: (id: string) => void
  onNew: () => void
  onDelete: (id: string) => void
  onRetry: () => void
}) {
  const { t: tFn } = useI18n()
  return (
    <div className={styles.history} data-testid="navigator-history">
      <button type="button" className={styles.newButton} onClick={onNew}><Plus size={14} /> New conversation</button>
      {loading && (
        <ul className={styles.threadList} aria-busy="true">
          {[0, 1, 2].map((i) => <li key={i} className={styles.skeleton} />)}
        </ul>
      )}
      {!loading && error && (
        <div className={styles.inlineError}>{error} <button type="button" className={styles.linkButton} onClick={onRetry}>{t('navigator.retry')}</button></div>
      )}
      {!loading && !error && threads.length === 0 && <p className={styles.muted}>{t('navigator.noConversations')}</p>}
      {!loading && !error && threads.length > 0 && (
        <ul className={styles.threadList}>
          {threads.map((t) => (
            <li key={t.id} className={t.id === activeId ? styles.threadActive : undefined}>
              <button type="button" className={styles.threadOpen} onClick={() => onOpen(t.id)} title={t.title}>
                <span className={styles.threadTitle}>{t.title || t('navigator.untitledConversation')}</span>
                <span className={styles.threadTime}>{relative(t.lastMessageAt, tFn)}</span>
              </button>
              <button type="button" className={styles.iconButton} aria-label={t('navigator.deleteConversation').replace('{title}', t.title || t('navigator.conversation'))} onClick={() => onDelete(t.id)}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {retentionDays !== null && (
        <p className={styles.footerNote}>Conversations are deleted after {retentionDays} {retentionDays === 1 ? 'day' : 'days'} without activity.</p>
      )}
    </div>
  )
}
