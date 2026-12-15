'use client'

import React from 'react'
import { Bot, Wifi, WifiOff, Loader2, AlertTriangle, Eye, EyeOff, History, Plus, Download, FolderOpen } from 'lucide-react'
import { ConnectionStatus } from '@/lib/websocket-types'
import { useTheme } from '@/hooks/useTheme'
import { useI18n } from '@/i18n/I18nProvider'
import { Tooltip } from '@/components/ui/Tooltip/Tooltip'
import { ConversationHistory, type ConversationSharingControls } from './ConversationHistory'
import { formatTokenCount } from '@/lib/formatTokens'
import { describeWsClose } from '@/hooks/agentWsClose'
import type { Conversation } from '@/hooks/useConversations'
import type { AgentVulnerabilityMode } from '@/lib/agentVulnerabilities/types'
import type { ChatItem } from './types'
import type { TokenTotals } from './hooks/useChatState'
import type { MessageKey } from '@/i18n/messages'
import styles from './AIAssistantDrawer.module.css'

interface DrawerHeaderProps {
  status: ConnectionStatus
  reconnectAttempt: number
  sessionId: string
  requireToolConfirmation: boolean
  hasOtherChains: boolean
  isOtherChainsHidden: boolean
  onToggleOtherChains?: () => void
  showHistory: boolean
  setShowHistory: (v: boolean) => void
  handleNewChat: () => void
  handleDownloadMarkdown: () => void | Promise<void>
  chatItems: readonly ChatItem[]
  /** The session's tokens (useChatState), which a total over chatItems alone would lose past the cap. */
  tokenTotals: TokenTotals
  onClose: () => void
  onOpenFileSystem?: () => void
  conversations: Conversation[]
  conversationsLoading?: boolean
  handleSelectConversation: (conv: Conversation) => void
  handleDeleteConversation: (id: string, mode: AgentVulnerabilityMode) => void | Promise<void>
  handleHistoryNewChat: () => void
  /** Why the socket is not connected (the hook's error). */
  connectionError?: string | null
  /** The last close the agent sent, kept while reconnecting. */
  lastClose?: { code: number; reason: string } | null
  /** The URL dialed, without its query. */
  socketUrl?: string | null
  /** The agent service's own health answer, asked once the socket has failed. */
  agentHealthError?: string | null
  /** The session list could not be loaded. */
  conversationsError?: string | null
  /** Conversation sharing in the history (step 5.8); absent without write sharing in force. */
  historySharing?: ConversationSharingControls | null
}

/** The lines under the status that say why the drawer is not connected. */
export function connectionDetailLines(
  { status, connectionError, lastClose, socketUrl, agentHealthError }:
    Pick<DrawerHeaderProps, 'status' | 'connectionError' | 'lastClose' | 'socketUrl' | 'agentHealthError'>,
  t?: (key: MessageKey) => string,
): string[] {
  const where = socketUrl ? ` · ${socketUrl}` : ''
  const tr = (key: MessageKey, fallback: string) => t ? t(key) : fallback
  const last = lastClose
    ? tr('assistant.lastConnectionClose', 'Last connection: {detail}{where}').replace('{detail}', describeWsClose(lastClose.code, lastClose.reason, t)).replace('{where}', where)
    : null
  if (status === ConnectionStatus.FAILED) {
    const lines = [connectionError || last || tr('assistant.couldNotConnect', 'Could not connect{where}').replace('{where}', where)]
    if (agentHealthError) lines.push(tr('assistant.agentServiceDetail', 'Agent service: {detail}').replace('{detail}', agentHealthError))
    return lines
  }
  if (status === ConnectionStatus.RECONNECTING && lastClose) {
    return [last!]
  }
  return []
}

export function DrawerHeader({
  status,
  reconnectAttempt,
  sessionId,
  requireToolConfirmation,
  hasOtherChains,
  isOtherChainsHidden,
  onToggleOtherChains,
  showHistory,
  setShowHistory,
  handleNewChat,
  handleDownloadMarkdown,
  chatItems,
  tokenTotals,
  onClose,
  onOpenFileSystem,
  conversations,
  conversationsLoading,
  handleSelectConversation,
  handleDeleteConversation,
  handleHistoryNewChat,
  connectionError,
  lastClose,
  socketUrl,
  agentHealthError,
  conversationsError,
  historySharing,
}: DrawerHeaderProps) {
  const { isLight } = useTheme()
  const { t } = useI18n()
  const detailLines = connectionDetailLines({ status, connectionError, lastClose, socketUrl, agentHealthError }, t)

  // The header is a dark strip in dark mode and a light strip in light mode, so
  // the status color needs to shift: bright emerald/red read on the dark header,
  // but on the light header they wash out, so use deeper shades for contrast.
  const getConnectionStatusColor = () => {
    if (status === ConnectionStatus.CONNECTED) return isLight ? '#047857' : '#10b981'
    return isLight ? '#dc2626' : '#ef4444'
  }

  const getConnectionStatusIcon = () => {
    const color = getConnectionStatusColor()
    if (status === ConnectionStatus.CONNECTED) {
      return <Wifi size={12} className={styles.connectionIcon} style={{ color }} />
    } else if (status === ConnectionStatus.RECONNECTING) {
      return <Loader2 size={12} className={`${styles.connectionIcon} ${styles.spinner}`} style={{ color }} />
    } else {
      return <WifiOff size={12} className={styles.connectionIcon} style={{ color }} />
    }
  }

  const getConnectionStatusText = () => {
    switch (status) {
      case ConnectionStatus.CONNECTING: return t('assistant.connecting')
      case ConnectionStatus.CONNECTED: return t('assistant.connected')
      case ConnectionStatus.RECONNECTING: return `${t('assistant.reconnecting')} (${reconnectAttempt}/5)`
      case ConnectionStatus.FAILED: return t('assistant.connectionFailed')
      case ConnectionStatus.DISCONNECTED: return t('assistant.disconnected')
    }
  }

  const { input: totalInput, output: totalOutput } = tokenTotals
  const hasTokenTotal = totalInput > 0 || totalOutput > 0

  return (
    <>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.headerIcon}>
            <Bot size={16} />
          </div>
          <div className={styles.headerText}>
            <h2 className={styles.title}>{t('assistant.aiAgent')}</h2>
            <div className={styles.connectionStatus}>
              {getConnectionStatusIcon()}
              <span className={styles.subtitle} style={{ color: getConnectionStatusColor() }}>
                {getConnectionStatusText()}
              </span>
              <span className={styles.sessionCode} title={sessionId}>
                {t('assistant.session')}: {sessionId.slice(-8)}
              </span>
              {hasTokenTotal && (
                <Tooltip content={t('assistant.sessionLlmUsage').replace('{input}', totalInput.toLocaleString()).replace('{output}', totalOutput.toLocaleString())}>
                  <span className={styles.tokenTotal}>
                    {t('assistant.inputShort')} {formatTokenCount(totalInput)} · {t('assistant.outputShort')} {formatTokenCount(totalOutput)}
                  </span>
                </Tooltip>
              )}
              {!requireToolConfirmation && (
                <Tooltip content={t('assistant.autoExecWarning')}>
                  <div className={styles.dangerBadge}>
                    <AlertTriangle size={12} />
                    <span>{t('assistant.autoExec')}</span>
                  </div>
                </Tooltip>
              )}
            </div>
            {detailLines.length > 0 && (
              <div role="status" aria-label={t('assistant.agentConnectionDetail')}>
                {detailLines.map((line, i) => (
                  <div
                    key={i}
                    className={`${styles.connectionDetail} ${status === ConnectionStatus.RECONNECTING ? styles.connectionDetailMuted : ''}`}
                  >
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className={styles.headerActions}>
          {hasOtherChains && onToggleOtherChains && (
            <button
              className={`${styles.iconButton} ${isOtherChainsHidden ? styles.iconButtonActive : ''}`}
              onClick={onToggleOtherChains}
              title={isOtherChainsHidden ? t('assistant.showAllSessions') : t('assistant.showCurrentSession')}
              aria-label={isOtherChainsHidden ? t('assistant.showAllSessions') : t('assistant.showCurrentSession')}
            >
              {isOtherChainsHidden ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
          )}
          <button
            className={styles.iconButton}
            onClick={() => setShowHistory(!showHistory)}
            title={t('assistant.sessionHistory')}
            aria-label={t('assistant.sessionHistory')}
          >
            <History size={14} />
          </button>
          <button
            className={styles.iconButton}
            onClick={handleNewChat}
            title={t('assistant.newSession')}
            aria-label={t('assistant.startNewSession')}
          >
            <Plus size={14} />
          </button>
          <button
            className={styles.iconButton}
            onClick={handleDownloadMarkdown}
            title={t('assistant.downloadMarkdown')}
            aria-label={t('assistant.downloadMarkdown')}
            disabled={chatItems.length === 0}
          >
            <Download size={14} />
          </button>
          {onOpenFileSystem && (
            <button
              className={styles.iconButton}
              onClick={onOpenFileSystem}
              title={t('assistant.openWorkspace')}
              aria-label={t('assistant.openWorkspace')}
            >
              <FolderOpen size={14} />
            </button>
          )}
          <button
            className={styles.closeButton}
            onClick={onClose}
            aria-label={t('assistant.closeAssistant')}
          >
            &times;
          </button>
        </div>
      </div>

      {showHistory && (
        <ConversationHistory
          conversations={conversations}
          loading={conversationsLoading}
          currentSessionId={sessionId}
          onBack={() => setShowHistory(false)}
          onSelect={handleSelectConversation}
          onDelete={handleDeleteConversation}
          onNewChat={handleHistoryNewChat}
          error={conversationsError}
          sharing={historySharing}
        />
      )}
    </>
  )
}
