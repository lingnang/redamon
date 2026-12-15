'use client'

import { useState, useRef } from 'react'
import { Upload, Loader2, CheckCircle, AlertCircle, FileArchive } from 'lucide-react'
import { useToast } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { readApiError, toApiError } from '@/lib/apiError'
import { IMPORT_MAX_UPLOAD_LABEL } from '@/app/api/projects/import/limits'
import styles from './page.module.css'

interface ImportStats {
  conversations: number
  messages: number
  remediations: number
  reports: number
  neo4jNodes: number
  neo4jRelationships: number
  artifacts: number
}

interface ImportResult {
  success: boolean
  projectId: string
  projectName: string
  stats: ImportStats
  /** What the import changed or dropped from the bundle (dropped hosts, skill toggles, Jev fallbacks). */
  warnings?: string[]
}

interface ImportModalProps {
  isOpen: boolean
  userId: string
  onClose: () => void
  onSuccess: () => void
}

export function ImportModal({ isOpen, userId, onClose, onSuccess }: ImportModalProps) {
  const toast = useToast()
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [status, setStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle')
  const [result, setResult] = useState<ImportResult | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  if (!isOpen) return null

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null
    setFile(selected)
    setStatus('idle')
    setResult(null)
    setErrorMessage('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return

    setStatus('uploading')
    setErrorMessage('')

    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch(`/api/projects/import?userId=${userId}`, {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) throw await readApiError(res, t('projects.importFailed'))
      const data: ImportResult = await res.json()
      setResult(data)
      setStatus('success')
      toast.success(t('projects.importedToast'))
      onSuccess()
    } catch (err) {
      setErrorMessage(toApiError(err, t('projects.importFailed')).message)
      setStatus('error')
      toast.error(t('projects.importFailedToast'))
    }
  }

  const handleClose = () => {
    setFile(null)
    setStatus('idle')
    setResult(null)
    setErrorMessage('')
    onClose()
  }

  return (
    <div className={styles.modalOverlay} onClick={handleClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h2 className={styles.modalTitle}>{t('projects.importTitle')}</h2>

        {status === 'idle' && (
          <form onSubmit={handleSubmit}>
            <div className="formGroup">
              <label className="formLabel">{t('projects.backupFile')}</label>
              <div
                style={{
                  border: '2px dashed var(--border-default)',
                  borderRadius: 'var(--radius-default)',
                  padding: 'var(--space-4)',
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: file ? 'var(--bg-tertiary)' : 'transparent',
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                {file ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-2)' }}>
                    <FileArchive size={16} />
                    <span style={{ fontSize: 'var(--text-sm)' }}>{file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                  </div>
                ) : (
                  <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
                    <Upload size={24} style={{ margin: '0 auto var(--space-2)', display: 'block' }} />
                    {t('projects.selectExportZip')}
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </div>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginTop: 'var(--space-1)' }}>
                {t('projects.importUnderCurrentUser').replace('{size}', IMPORT_MAX_UPLOAD_LABEL)}
              </p>
            </div>
            <div className={styles.modalActions}>
              <button
                type="button"
                className="secondaryButton"
                onClick={handleClose}
              >
                {t('projects.cancel')}
              </button>
              <button
                type="submit"
                className="primaryButton"
                disabled={!file}
              >
                <Upload size={14} />
                {t('projects.import')}
              </button>
            </div>
          </form>
        )}

        {status === 'uploading' && (
          <div style={{ textAlign: 'center', padding: 'var(--space-4)' }}>
            <Loader2 size={32} style={{ animation: 'spin 1s linear infinite', margin: '0 auto var(--space-3)', display: 'block' }} />
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              {t('projects.importingData')}
            </p>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
              {t('projects.largeImportHint')}
            </p>
          </div>
        )}

        {status === 'success' && result && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--success)' }}>
              <CheckCircle size={20} />
              <span style={{ fontWeight: 'var(--font-semibold)' }}>{t('projects.importSuccessful')}</span>
            </div>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', margin: 0 }}>
              {t('projects.restoredProject').replace('{name}', result.projectName)}
            </p>
            <div style={{
              fontSize: 'var(--text-xs)',
              color: 'var(--text-tertiary)',
              background: 'var(--bg-tertiary)',
              padding: 'var(--space-2)',
              borderRadius: 'var(--radius-default)',
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 'var(--space-1)',
            }}>
              <span>{t('projects.conversations')}: {result.stats.conversations}</span>
              <span>{t('projects.messages')}: {result.stats.messages}</span>
              <span>{t('projects.remediations')}: {result.stats.remediations}</span>
              <span>{t('projects.reports')}: {result.stats.reports}</span>
              <span>{t('projects.graphNodes')}: {result.stats.neo4jNodes}</span>
              <span>{t('projects.relationships')}: {result.stats.neo4jRelationships}</span>
              <span>{t('projects.artifacts')}: {result.stats.artifacts}</span>
            </div>
            {result.warnings && result.warnings.length > 0 && (
              <ul style={{ fontSize: 'var(--text-xs)', color: 'var(--status-warning-text)', margin: 0, paddingLeft: 'var(--space-4)' }}>
                {result.warnings.map(w => <li key={w}>{w}</li>)}
              </ul>
            )}
            <div className={styles.modalActions}>
              <button className="primaryButton" onClick={handleClose}>
                {t('projects.done')}
              </button>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--danger)' }}>
              <AlertCircle size={20} />
              <span style={{ fontWeight: 'var(--font-semibold)' }}>{t('projects.importFailed')}</span>
            </div>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', margin: 0 }}>
              {errorMessage}
            </p>
            <div className={styles.modalActions}>
              <button className="secondaryButton" onClick={handleClose}>
                {t('projects.close')}
              </button>
              <button className="primaryButton" onClick={() => { setStatus('idle'); setErrorMessage('') }}>
                {t('projects.tryAgain')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
