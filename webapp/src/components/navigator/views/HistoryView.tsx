'use client'

import type { MessageKey } from '@/i18n/messages'
import { Trash2, Plus } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import styles from '../Navigator.module.css'

export interface ThreadItem {
  id: string
  title: string
  lastMessageAt: string
}

function relative(iso: string, t: (key: MessageKey) => string): string {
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
      <button type="button" className={styles.newButton} onClick={onNew}><Plus size={14} /> {tFn('navigator.newConversation')}</button>
      {loading && (
        <ul className={styles.threadList} aria-busy="true">
          {[0, 1, 2].map((i) => <li key={i} className={styles.skeleton} />)}
        </ul>
      )}
      {!loading && error && (
        <div className={styles.inlineError}>{error} <button type="button" className={styles.linkButton} onClick={onRetry}>{tFn('navigator.retry')}</button></div>
      )}
      {!loading && !error && threads.length === 0 && <p className={styles.muted}>{tFn('navigator.noConversations')}</p>}
      {!loading && !error && threads.length > 0 && (
        <ul className={styles.threadList}>
          {threads.map((thread) => (
            <li key={thread.id} className={thread.id === activeId ? styles.threadActive : undefined}>
              <button type="button" className={styles.threadOpen} onClick={() => onOpen(thread.id)} title={thread.title}>
                <span className={styles.threadTitle}>{thread.title || tFn('navigator.untitledConversation')}</span>
                <span className={styles.threadTime}>{relative(thread.lastMessageAt, tFn)}</span>
              </button>
              <button type="button" className={styles.iconButton} aria-label={tFn('navigator.deleteConversation').replace('{title}', thread.title || tFn('navigator.conversation'))} onClick={() => onDelete(thread.id)}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {retentionDays !== null && (
        <p className={styles.footerNote}>{tFn('navigator.retentionNotice').replace('{days}', String(retentionDays))}</p>
      )}
    </div>
  )
}
