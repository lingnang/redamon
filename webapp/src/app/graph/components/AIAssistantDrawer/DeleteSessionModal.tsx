'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui'
import { errorMessage, fetchJson } from '@/lib/apiError'
import type { AgentVulnerabilityMode, AgentVulnerabilityPreviewResponse } from '@/lib/agentVulnerabilities/types'
import styles from './ConversationHistory.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const PREVIEW_FAILED = 'Could not check the vulnerabilities the agent found'

type Preview =
  | { state: 'loading' }
  | { state: 'ready'; value: AgentVulnerabilityPreviewResponse }
  | { state: 'failed'; message: string }

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

interface DeleteSessionModalProps {
  conversation: { id: string; title: string }
  onCancel: () => void
  /** Deletes the session with the chosen mode; the modal stays open, busy, until it settles. */
  onConfirm: (mode: AgentVulnerabilityMode) => void | Promise<void>
}

/**
 * The keep-or-delete modal of a session delete. Keeping the vulnerabilities the agent found is the
 * default; "Also delete" removes only the ones this session alone found and no person touched, needs
 * graph:edit (the server checks it again), and is not offered when the preview could not be read.
 * Mounted when it opens, so every opening starts on "Keep" with a fresh preview.
 */
export function DeleteSessionModal({ conversation, onCancel, onConfirm }: DeleteSessionModalProps) {
  const { t } = useI18n()
  const [preview, setPreview] = useState<Preview>({ state: 'loading' })
  const [mode, setMode] = useState<AgentVulnerabilityMode>('keep')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetchJson<AgentVulnerabilityPreviewResponse>(
      `/api/conversations/${conversation.id}/agent-vulnerabilities`, { signal: controller.signal }, PREVIEW_FAILED,
    ).then(
      (value) => setPreview({ state: 'ready', value }),
      (err) => {
        if (!controller.signal.aborted) setPreview({ state: 'failed', message: errorMessage(err, PREVIEW_FAILED) })
      },
    )
    return () => controller.abort()
  }, [conversation.id])

  const ready = preview.state === 'ready' ? preview.value : null
  const vulns = ready?.agentVulnerabilities
  const canDelete = ready?.canDeleteFindings === true && (vulns?.deletable ?? 0) > 0
  // A disabled or vanished option never stays chosen: what is sent is what the person can see selected.
  const chosen: AgentVulnerabilityMode = canDelete ? mode : 'keep'

  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm(chosen)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      isOpen
      onClose={busy ? () => {} : onCancel}
      title={`${t('assistant.deleteSession')} "${conversation.title || t('assistant.newSession')}"?`}
      size="default"
      footer={
        <>
          <button type="button" className="secondaryButton" onClick={onCancel} disabled={busy}>
            {t('assistant.cancel')}
          </button>
          <button type="button" className={`secondaryButton ${styles.deleteConfirm}`} onClick={() => void confirm()} disabled={busy}>
            {busy ? t('assistant.deleting') : t('assistant.delete')}
          </button>
        </>
      }
    >
      <p className={styles.deleteText}>
        {ready
          ? t('assistant.deleteChatSummary').replace('{steps}', count(ready.chain.steps, t('assistant.step'), t('assistant.steps'))).replace('{findings}', count(ready.chain.findings, t('assistant.chainFinding'), t('assistant.chainFindings')))
          : t('assistant.deleteChatChain')}
      </p>

      {preview.state === 'loading' && (
        <div className={styles.deleteStatus} role="status">
          <Loader2 size={12} className={styles.spinner} />
          <span>{t('assistant.checkingSessionVulns')}</span>
        </div>
      )}

      {preview.state === 'failed' && (
        <div className={styles.deleteWarning} role="alert">
          <AlertCircle size={12} />
          <span>{preview.message}. {t('assistant.sessionVulnsKept')}</span>
        </div>
      )}

      {vulns && vulns.total > 0 && (
        <>
          <p className={styles.deleteText}>
            {t('assistant.agentAddedVulns')} {count(vulns.total, t('assistant.vulnerability'), t('assistant.vulnerabilities'))} {t('assistant.toPriorityBoard')}
          </p>
          <div className={styles.deleteChoice} role="radiogroup" aria-label={t('assistant.agentFoundVulns')}>
            <label className={styles.deleteOption}>
              <input type="radio" name="agent-vulnerabilities" checked={chosen === 'keep'} onChange={() => setMode('keep')} disabled={busy} />
              <span className={styles.deleteOptionBody}>
                <span>{t('assistant.keepVulns')} {count(vulns.total, t('assistant.vulnerability'), t('assistant.vulnerabilities'))}（{t('assistant.recommended')}）</span>
                <span className={styles.deleteHint}>{t('assistant.keepVulnsHint')}</span>
              </span>
            </label>
            <label className={`${styles.deleteOption} ${canDelete ? '' : styles.deleteOptionDisabled}`}>
              <input
                type="radio"
                name="agent-vulnerabilities"
                checked={chosen === 'delete'}
                onChange={() => setMode('delete')}
                disabled={!canDelete || busy}
              />
              <span className={styles.deleteOptionBody}>
                <span >{t('assistant.deleteOnlySessionVulns')}</span>
                {!ready?.canDeleteFindings ? (
                  <span className={styles.deleteHint}>{t('assistant.projectManagerDeleteOnly')}</span>
                ) : (
                  <>
                    <span className={styles.deleteHint}>
                      {vulns.deletable > 0 ? `${vulns.deletable} ${t('assistant.willBeDeleted')}` : t('assistant.noneCanBeDeleted')}
                    </span>
                    {vulns.shared > 0 && (
                      <span className={styles.deleteHint}>
                        {vulns.shared} {t('assistant.keptSharedByOtherSession')}
                      </span>
                    )}
                    {vulns.protected > 0 && (
                      <span className={styles.deleteHint}>
                        {vulns.protected} {t('assistant.keptHumanTouched')}
                      </span>
                    )}
                    {vulns.rows.length > 0 && (
                      <details className={styles.deleteList}>
                        <summary>{t('assistant.showDeletable')} {vulns.deletable}</summary>
                        <ul>
                          {vulns.rows.map((row) => (
                            <li key={row.id}>
                              {row.name || row.id}
                              {row.severity ? ` · ${row.severity}` : ''}
                              {row.host ? ` · ${row.host}` : ''}
                            </li>
                          ))}
                          {vulns.deletable > vulns.rows.length && <li>{t('assistant.andMore')} {vulns.deletable - vulns.rows.length}</li>}
                        </ul>
                      </details>
                    )}
                  </>
                )}
              </span>
            </label>
          </div>
        </>
      )}
    </Modal>
  )
}
