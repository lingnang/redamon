'use client'

import { useState } from 'react'
import { ArrowLeft, Plus, Trash2, MessageSquare, Loader2, AlertCircle, Share2, Lock } from 'lucide-react'
import type { Conversation } from '@/hooks/useConversations'
import type { MessageKey } from '@/i18n/messages'
import type { AgentVulnerabilityMode } from '@/lib/agentVulnerabilities/types'
import { CONVERSATION_LIST_LIMIT, isWholeConversationList } from '@/lib/conversationList'
import { DeleteSessionModal } from './DeleteSessionModal'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './ConversationHistory.module.css'

const PHASE_COLORS: Record<string, { color: string; bg: string }> = {
  informational: { color: '#059669', bg: 'rgba(5, 150, 105, 0.1)' },
  exploitation: { color: 'var(--status-warning)', bg: 'rgba(245, 158, 11, 0.1)' },
  post_exploitation: { color: 'var(--status-error)', bg: 'rgba(239, 68, 68, 0.1)' },
}

function formatRelativeTime(dateStr: string, t: (key: MessageKey) => string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return t('assistant.justNow')
  if (minutes < 60) return t('assistant.minutesAgo').replace('{count}', String(minutes))
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('assistant.hoursAgo').replace('{count}', String(hours))
  const days = Math.floor(hours / 24)
  if (days < 7) return t('assistant.daysAgo').replace('{count}', String(days))
  return new Date(dateStr).toLocaleDateString()
}

/** Who wrote another person's session, as the list names it (step 5.8). */
export function conversationAuthorText(conv: Pick<Conversation, 'access'>, t?: (key: MessageKey) => string): string | null {
  const access = conv.access
  if (!access?.by) return null
  const by = t ? t('assistant.by') : 'by'
  const deleted = t ? t('assistant.accountDeleted') : 'account deleted'
  return access.authorDeleted ? `${by} ${access.by} (${deleted})` : `${by} ${access.by}`
}

/**
 * Conversation sharing in the history (step 5.8), present only with write sharing in force: Share / Stop
 * sharing on the viewer's own sessions, and the owner's "co-owners see every session".
 */
export interface ConversationSharingControls {
  /** Offer Share / Stop sharing on the viewer's own sessions (agent:conversations_share). */
  canShare: boolean
  onShare: (id: string, shared: boolean) => void
  /** The project's policy once read; `editable` for the owner. Null: not read, or not readable. */
  policy: { managersSeeAll: boolean; editable: boolean; onChange: (value: boolean) => void } | null
}

interface ConversationHistoryProps {
  conversations: Conversation[]
  currentSessionId: string
  onBack: () => void
  onSelect: (conversation: Conversation) => void
  /** Deletes a session; `mode` says whether the vulnerabilities the agent found in it go too. */
  onDelete: (id: string, mode: AgentVulnerabilityMode) => void | Promise<void>
  onNewChat: () => void
  loading?: boolean
  /** The list could not be loaded: shown instead of "No sessions yet", or above a stale list. */
  error?: string | null
  sharing?: ConversationSharingControls | null
}

export function ConversationHistory({
  conversations,
  currentSessionId,
  onBack,
  onSelect,
  onDelete,
  onNewChat,
  loading = false,
  error = null,
  sharing = null,
}: ConversationHistoryProps) {
  const { t } = useI18n()
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null)

  const handleDeleteClick = (e: React.MouseEvent, conv: Conversation) => {
    e.stopPropagation()
    setDeleteTarget(conv)
  }

  const handleConfirmDelete = async (id: string, mode: AgentVulnerabilityMode) => {
    try {
      await onDelete(id, mode)
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.header}>
        <button className={styles.backButton} onClick={onBack} title={t('assistant.backToChat')}>
          <ArrowLeft size={14} />
        </button>
        <span className={styles.headerTitle}>{t('assistant.sessions')}</span>
        <button className={styles.newChatButton} onClick={onNewChat}>
          <Plus size={12} />
          {t('assistant.newSession')}
        </button>
      </div>

      {sharing?.policy && (sharing.policy.editable || sharing.policy.managersSeeAll) && (
        <div className={styles.policyRow}>
          {sharing.policy.editable ? (
            <label className={styles.policyLabel}>
              <input
                type="checkbox"
                checked={sharing.policy.managersSeeAll}
                onChange={(e) => sharing.policy?.onChange(e.target.checked)}
              />
              <span>{t('assistant.coOwnersReadEverySession')}</span>
            </label>
          ) : (
            <span className={styles.policyLabel}>{t('assistant.ownerAllowsCoOwnersRead')}</span>
          )}
        </div>
      )}

      <div className={styles.list}>
        {error && conversations.length > 0 && (
          <div className={styles.listError} role="alert">
            <AlertCircle size={12} />
            <span>{error}</span>
          </div>
        )}
        {error && conversations.length === 0 ? (
          <div className={styles.empty} role="alert">
            <AlertCircle size={22} style={{ marginBottom: 8, opacity: 0.7 }} />
            <span>{t('assistant.sessionsLoadFailed')}</span>
            <span className={styles.emptyDetail}>{error}</span>
          </div>
        ) : loading && conversations.length === 0 ? (
          <div className={styles.empty}>
            <Loader2 size={22} className={styles.spinner} />
            <span>{t('assistant.loadingSessions')}</span>
          </div>
        ) : conversations.length === 0 ? (
          <div className={styles.empty}>
            <MessageSquare size={24} style={{ marginBottom: 8, opacity: 0.5 }} />
            <span>{t('assistant.noSessionsYet')}</span>
          </div>
        ) : (
          conversations.map((conv) => {
            const phaseStyle = PHASE_COLORS[conv.currentPhase] || PHASE_COLORS.informational
            const isActive = conv.sessionId === currentSessionId
            const mine = conv.access?.mine !== false
            const author = conversationAuthorText(conv, t)
            const shareable = mine && sharing?.canShare === true && conv.access !== undefined

            return (
              <div key={conv.id}>
                <div
                  className={`${styles.item} ${isActive ? styles.itemActive : ''}`}
                  onClick={() => {
                    if (!isActive) onSelect(conv)
                  }}
                >
                  <div className={styles.itemContent}>
                    <div className={styles.itemTitle}>
                      {conv.title || t('assistant.newSessionTitle')}
                    </div>
                    <div className={styles.itemMeta}>
                      <span className={styles.itemTime} title={conv.sessionId}>
                        {conv.sessionId.slice(-8)}
                      </span>
                      <span className={styles.itemTime}>
                        {formatRelativeTime(conv.updatedAt, t)}
                      </span>
                      <span
                        className={styles.phaseBadge}
                        style={{
                          color: phaseStyle.color,
                          backgroundColor: phaseStyle.bg,
                          borderColor: phaseStyle.color,
                        }}
                      >
                        {conv.currentPhase.replace('_', ' ')}
                      </span>
                      {conv.iterationCount > 0 && (
                        <span className={styles.itemTime}>
                          {t('assistant.stepLabel')} {conv.iterationCount}
                        </span>
                      )}
                      {conv.agentRunning && <span className={styles.runningDot} title={t('assistant.agentRunning')} />}
                      {conv.access?.readOnly && (
                        <span className={styles.readOnlyBadge} title={t('assistant.opensReadOnly')}>
                          <Lock size={9} /> {t('assistant.readOnly')}
                        </span>
                      )}
                      {mine && conv.access?.shared && <span className={styles.sharedBadge}>{t('assistant.shared')}</span>}
                    </div>
                    {author && <div className={styles.itemAuthor}>{author}</div>}
                  </div>
                  {shareable && (
                    <button
                      className={styles.shareButton}
                      onClick={(e) => {
                        e.stopPropagation()
                        sharing?.onShare(conv.id, !conv.access?.shared)
                      }}
                      title={conv.access?.shared ? t('assistant.stopSharingSession') : t('assistant.shareSessionReadOnly')}
                      aria-label={conv.access?.shared ? t('assistant.stopSharingSession') : t('assistant.shareSession')}
                      aria-pressed={conv.access?.shared === true}
                    >
                      <Share2 size={13} />
                    </button>
                  )}
                  {mine && (
                    <button
                      className={styles.deleteButton}
                      onClick={(e) => handleDeleteClick(e, conv)}
                      title={t('assistant.deleteSession')}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            )
          })
        )}
        {!isWholeConversationList(conversations) && (
          <div className={styles.listNote} role="note">
            {t('assistant.newestSessionsListed').replace('{count}', String(CONVERSATION_LIST_LIMIT))} {t('assistant.olderSessionOpenHint')}
          </div>
        )}
      </div>

      {deleteTarget && (
        <DeleteSessionModal
          key={deleteTarget.id}
          conversation={deleteTarget}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={(mode) => handleConfirmDelete(deleteTarget.id, mode)}
        />
      )}
    </div>
  )
}
