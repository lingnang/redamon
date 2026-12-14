'use client'

import React, { useState } from 'react'
import { Download, FileCode, Loader2, AlertCircle, CheckCircle } from 'lucide-react'
import { readApiError, toApiError } from '@/lib/apiError'
import styles from './FileDownloadCard.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface FileDownloadCardProps {
  filepath: string
  filename: string
  description: string
  source: string
  /** The run's project, whose workspace holds the file. A card from an older message has none. */
  projectId?: string
}

/**
 * Cards of messages written before downloads were scoped to a project point at the shared
 * sandbox's /tmp and name no project: the route refuses them, so say why instead of asking.
 */
export function FileDownloadCard({ filepath, filename, description, source, projectId }: FileDownloadCardProps) {
  const { t } = useI18n()
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [downloaded, setDownloaded] = useState(false)

  const handleDownload = async () => {
    if (!projectId) {
      setError(t('assistant.fileOutsideWorkspace'))
      return
    }
    setDownloading(true)
    setError(null)

    try {
      const resp = await fetch(`/api/agent/files?projectId=${encodeURIComponent(projectId)}&path=${encodeURIComponent(filepath)}`)

      if (!resp.ok) throw await readApiError(resp, t('assistant.downloadFailed'))

      const blob = await resp.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      setDownloaded(true)
    } catch (err) {
      setError(toApiError(err, t('assistant.downloadFailed')).message)
    } finally {
      setDownloading(false)
    }
  }

  const ext = filename.split('.').pop()?.toLowerCase() || ''
  const dangerExts = ['exe', 'elf', 'apk', 'hta', 'lnk', 'ps1', 'vba', 'war', 'macho']
  const isDangerous = dangerExts.includes(ext)

  return (
    <div className={styles.card} style={{ position: 'relative' }}>
      <div className={styles.iconContainer}>
        <FileCode size={20} className={isDangerous ? styles.iconDanger : styles.iconNormal} />
      </div>
      <div className={styles.info}>
        <div className={styles.filename}>{filename}</div>
        <div className={styles.description}>{description}</div>
        <div className={styles.meta}>
          <span className={styles.source}>{source}</span>
          <span className={styles.path}>{filepath}</span>
        </div>
      </div>
      <button
        className={`${styles.downloadButton} ${downloaded ? styles.downloaded : ''}`}
        onClick={handleDownload}
        disabled={downloading}
        title={downloaded ? t('assistant.downloadAgain') : t('assistant.downloadFile')}
      >
        {downloading ? (
          <Loader2 size={16} className={styles.spinner} />
        ) : downloaded ? (
          <CheckCircle size={16} />
        ) : (
          <Download size={16} />
        )}
      </button>
      {error && (
        <div className={styles.error}>
          <AlertCircle size={12} />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
