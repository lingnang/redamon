'use client'

import { useEffect, useRef, useState } from 'react'
import { Modal } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './NodeAgentModal.module.css'

interface NodeAgentModalProps {
  isOpen: boolean
  nodeLabel: string
  onClose: () => void
  onSubmit: (request: string) => void
}

export function NodeAgentModal({ isOpen, nodeLabel, onClose, onSubmit }: NodeAgentModalProps) {
  const { t } = useI18n()
  const [request, setRequest] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Each opening starts from an empty request.
  const [wasOpen, setWasOpen] = useState(isOpen)
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen)
    if (isOpen) setRequest('')
  }

  useEffect(() => {
    if (isOpen) {
      // Modal mounts via portal; focus after it paints.
      const t = setTimeout(() => textareaRef.current?.focus(), 50)
      return () => clearTimeout(t)
    }
  }, [isOpen])

  const trimmed = request.trim()

  const submit = () => {
    if (!trimmed) return
    onSubmit(trimmed)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      submit()
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('graph.nodeAgent.title')}
      size="default"
      closeOnOverlayClick={false}
      footer={
        <>
          <button type="button" className="secondaryButton" onClick={onClose}>{t('graph.nodeAgent.cancel')}</button>
          <button type="button" className="primaryButton" onClick={submit} disabled={!trimmed}>
            {t('graph.nodeAgent.startSession')}
          </button>
        </>
      }
    >
      <p className={styles.intro}>
        {t('graph.nodeAgent.introBefore')}{' '}
        <span className={styles.nodeLabel}>{nodeLabel}</span>. {t('graph.nodeAgent.introAfter')}
      </p>
      <label className={styles.fieldLabel} htmlFor="node-agent-request">
        {t('graph.nodeAgent.requestLabel')}
      </label>
      <textarea
        id="node-agent-request"
        ref={textareaRef}
        className="textarea"
        value={request}
        onChange={(e) => setRequest(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t('graph.nodeAgent.requestPlaceholder')}
        rows={5}
      />
      <p className={styles.hint}>{t('graph.nodeAgent.shortcut')}</p>
    </Modal>
  )
}
