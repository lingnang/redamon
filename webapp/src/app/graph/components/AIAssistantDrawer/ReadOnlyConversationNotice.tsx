'use client'

import { Lock, Plus } from 'lucide-react'
import type { ReadOnlyConversationView } from './hooks/useConversationRestoration'
import styles from './AIAssistantDrawer.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * In place of the composer while a read-only session is on screen (step 5.8, SH-22): another person's
 * shared session, or one reassigned from a deleted account, whose agent run cannot be continued.
 */
export function ReadOnlyConversationNotice({ view, onNewChat }: { view: ReadOnlyConversationView; onNewChat: () => void }) {
  const { t } = useI18n()
  const who = view.by ? (view.authorDeleted ? `${t('assistant.by')} ${view.by}（${t('assistant.accountDeleted')}）` : `${t('assistant.by')} ${view.by}`) : null
  const why = view.authorDeleted
    ? t('assistant.readOnlyDeleted')
    : t('assistant.readOnlyShared')
  return (
    <div className={styles.readOnlyNotice} role="status">
      <Lock size={13} aria-hidden="true" />
      <div className={styles.readOnlyNoticeText}>
        <strong>{t('assistant.readOnlySession')}{who ? ` ${who}` : ''}。</strong> {why}
      </div>
      <button type="button" className={styles.readOnlyNoticeButton} onClick={onNewChat}>
        <Plus size={12} aria-hidden="true" /> {t('assistant.newSession')}
      </button>
    </div>
  )
}
