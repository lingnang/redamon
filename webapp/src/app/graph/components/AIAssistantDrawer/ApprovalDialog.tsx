'use client'

import React from 'react'
import { AlertCircle, ShieldAlert } from 'lucide-react'
import type { ApprovalRequestPayload } from '@/lib/websocket-types'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './AIAssistantDrawer.module.css'

interface ApprovalDialogProps {
  awaitingApproval: boolean
  approvalRequest: ApprovalRequestPayload | null
  modificationText: string
  isLoading: boolean
  /** False while the socket is down: a decision then could not reach the agent. */
  isConnected?: boolean
  setModificationText: (v: string) => void
  handleApproval: (decision: 'approve' | 'modify' | 'abort') => void
}

export function ApprovalDialog({
  awaitingApproval,
  approvalRequest,
  modificationText,
  isLoading,
  isConnected = true,
  setModificationText,
  handleApproval,
}: ApprovalDialogProps) {
  const { t } = useI18n()
  if (!awaitingApproval || !approvalRequest) return null
  const blocked = isLoading || !isConnected

  return (
    <div className={styles.approvalDialog}>
      <div className={styles.approvalHeader}>
        <AlertCircle size={16} />
        <span>{t('assistant.phaseRequest')}</span>
      </div>
      <div className={styles.approvalContent}>
        <p className={styles.approvalTransition}>
          <span className={styles.approvalFrom}>{approvalRequest.from_phase}</span>
          <span className={styles.approvalArrow}>→</span>
          <span className={styles.approvalTo}>{approvalRequest.to_phase}</span>
        </p>

        <div className={styles.approvalDisclaimer}>
          <ShieldAlert size={16} className={styles.approvalDisclaimerIcon} />
          <p className={styles.approvalDisclaimerText}>
            {t('assistant.activeWarning')}
          </p>
        </div>

        <p className={styles.approvalReason}>{approvalRequest.reason}</p>

        {approvalRequest.planned_actions.length > 0 && (
          <div className={styles.approvalSection}>
            <strong>{t('assistant.plannedActions')}</strong>
            <ul>
              {approvalRequest.planned_actions.map((action, i) => (
                <li key={i}>{action}</li>
              ))}
            </ul>
          </div>
        )}

        {approvalRequest.risks.length > 0 && (
          <div className={styles.approvalSection}>
            <strong>{t('assistant.risks')}</strong>
            <ul>
              {approvalRequest.risks.map((risk, i) => (
                <li key={i}>{risk}</li>
              ))}
            </ul>
          </div>
        )}

        <textarea
          className={styles.modificationInput}
          placeholder={t('assistant.modificationPlaceholder')}
          value={modificationText}
          onChange={(e) => setModificationText(e.target.value)}
        />
      </div>
      {!isConnected && (
        <p className={styles.decisionNotConnected} role="status">
          {t('assistant.notConnected')}
        </p>
      )}
      <div className={styles.approvalActions}>
        <button
          className={`${styles.approvalButton} ${styles.approvalButtonApprove}`}
          onClick={() => handleApproval('approve')}
          disabled={blocked}
        >
          {t('assistant.approve')}
        </button>
        <button
          className={`${styles.approvalButton} ${styles.approvalButtonModify}`}
          onClick={() => handleApproval('modify')}
          disabled={blocked || !modificationText.trim()}
        >
          {t('assistant.modify')}
        </button>
        <button
          className={`${styles.approvalButton} ${styles.approvalButtonAbort}`}
          onClick={() => handleApproval('abort')}
          disabled={blocked}
        >
          {t('assistant.abort')}
        </button>
      </div>
    </div>
  )
}
