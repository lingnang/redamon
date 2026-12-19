'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, FolderSearch, Upload, X, Loader2, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { FileImportButton } from '../FileImportButton'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { readApiError, toApiError } from '@/lib/apiError'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

const BUILTIN_WORDLISTS = [
  { name: 'common.txt', path: '/usr/share/seclists/Discovery/Web-Content/common.txt' },
  { name: 'directory-list-2.3-small.txt', path: '/usr/share/seclists/Discovery/Web-Content/directory-list-2.3-small.txt' },
  { name: 'raft-medium-directories.txt', path: '/usr/share/seclists/Discovery/Web-Content/raft-medium-directories.txt' },
]

const DEFAULT_WORDLIST = BUILTIN_WORDLISTS[0].path

interface CustomWordlist {
  name: string
  path: string
  size: number
}

interface FfufSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  projectId?: string
  mode: 'create' | 'edit'
  onRun?: () => void
}

export function FfufSection({ data, updateField, projectId, mode, onRun }: FfufSectionProps) {
  const { t } = useI18n()
  const jevStatus = useHasJevProvider()
  const [isOpen, setIsOpen] = useState(true)
  const [customWordlists, setCustomWordlists] = useState<CustomWordlist[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // The wordlist routes need a saved project they can check ownership of, so a
  // create-mode form, whose id is only pre-generated, cannot upload yet.
  const canUpload = !!projectId && mode === 'edit'

  const fetchCustomWordlists = useCallback(async () => {
    if (!canUpload) return
    try {
      const res = await fetch(`/api/projects/${projectId}/wordlists`)
      if (res.ok) {
        const json = await res.json()
        setCustomWordlists(json.wordlists || [])
      }
    } catch {
      // Silently fail -- custom wordlists just won't appear
    }
  }, [canUpload, projectId])

  useEffect(() => {
    fetchCustomWordlists()
  }, [fetchCustomWordlists])

  const handleUpload = async (file: File) => {
    if (!projectId) return
    setIsUploading(true)
    setUploadError(null)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch(`/api/projects/${projectId}/wordlists`, {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        setUploadError((await readApiError(res, t('projects.ffuf.uploadFailed'))).message)
        return
      }

      const result = await res.json()
      setCustomWordlists(result.wordlists || [])
      if (result.uploaded?.path) {
        updateField('ffufWordlist', result.uploaded.path)
      }
    } catch (err) {
      setUploadError(toApiError(err, t('projects.ffuf.uploadFailedTryAgain')).message)
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDelete = async (name: string) => {
    if (!projectId) return
    setDeleteError(null)

    try {
      const res = await fetch(
        `/api/projects/${projectId}/wordlists?name=${encodeURIComponent(name)}`,
        { method: 'DELETE' }
      )

      if (!res.ok) {
        setDeleteError((await readApiError(res, t('projects.ffuf.deleteFailed').replace('{name}', name))).message)
        return
      }
      const result = await res.json()
      setCustomWordlists(result.wordlists || [])

      const deletedPath = `/app/recon/wordlists/${projectId}/${name}`
      if (data.ffufWordlist === deletedPath) {
        updateField('ffufWordlist', DEFAULT_WORDLIST)
      }
    } catch (err) {
      setDeleteError(toApiError(err, t('projects.ffuf.deleteFailed').replace('{name}', name)).message)
    }
  }

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <FolderSearch size={16} />
          {t('projects.ffuf.title')}
          <NodeInfoTooltip section="Ffuf" />
          <WikiInfoButton target="Ffuf" />
          <span className={styles.badgeActive}>{t('projects.toolStatus.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.ffufEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.ffuf.run')}
            >
              <Play size={10} /> {t('projects.runPartialRecon')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.ffufEnabled}
              onChange={(checked) => updateField('ffufEnabled', checked)}
            />
          </div>
          <ChevronDown
            size={16}
            className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`}
          />
        </div>
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.ffuf.description')}
          </p>

          {data.ffufEnabled && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.ffufThreads}
                    onChange={(e) => updateField('ffufThreads', parseInt(e.target.value) || 40)}
                    min={1}
                    max={200}
                  />
                  <span className={styles.fieldHint}>{t('projects.ffuf.threadsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.rateLimit')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.ffufRate}
                    onChange={(e) => updateField('ffufRate', parseInt(e.target.value) || 0)}
                    min={0}
                  />
                  <span className={styles.fieldHint}>{t('projects.ffuf.rateLimitHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.parallelism')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.ffufParallelism ?? 20}
                    onChange={(e) => updateField('ffufParallelism', parseInt(e.target.value) || 20)}
                    min={1}
                    max={50}
                  />
                  <span className={styles.fieldHint}>{t('projects.ffuf.parallelismHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.requestTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.ffufTimeout}
                    onChange={(e) => updateField('ffufTimeout', parseInt(e.target.value) || 10)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.ffuf.requestTimeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.maxTime')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.ffufMaxTime}
                    onChange={(e) => updateField('ffufMaxTime', parseInt(e.target.value) || 1800)}
                    min={60}
                  />
                  <span className={styles.fieldHint}>{t('projects.ffuf.maxTimeHint')}</span>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>
                  {t('projects.ffuf.wordlist')} <span className={styles.itemMeta} style={{ fontWeight: 400 }}>({t('projects.ffuf.builtInOrUpload')})</span>
                </label>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 'var(--space-2)',
                    alignItems: 'stretch',
                  }}
                >
                  <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <select
                      className="select"
                      value={data.ffufWordlist}
                      onChange={(e) => updateField('ffufWordlist', e.target.value || DEFAULT_WORDLIST)}
                      aria-label={t('projects.ffuf.wordlist')}
                    >
                      <optgroup label={t('projects.ffuf.builtInWordlists')}>
                        {BUILTIN_WORDLISTS.map((wl) => (
                          <option key={wl.path} value={wl.path}>
                            {wl.name}
                          </option>
                        ))}
                      </optgroup>
                      {canUpload && customWordlists.length === 0 && (
                        <optgroup label={t('projects.ffuf.customLists')}>
                          <option disabled value="__ffuf_no_custom_yet__">
                            {t('projects.ffuf.noCustomListsYet')}
                          </option>
                        </optgroup>
                      )}
                      {customWordlists.length > 0 && (
                        <optgroup label={t('projects.ffuf.customLists')}>
                          {customWordlists.map((wl) => (
                            <option key={wl.path} value={wl.path}>
                              {wl.name} ({formatSize(wl.size)})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,text/plain"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) handleUpload(file)
                    }}
                  />
                  <button
                    type="button"
                    className="secondaryButton"
                    style={{
                      whiteSpace: 'nowrap',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      flex: '0 0 auto',
                      alignSelf: 'flex-start',
                    }}
                    onClick={() => (canUpload ? fileInputRef.current?.click() : undefined)}
                    disabled={isUploading || !canUpload}
                    title={
                      !canUpload
                        ? t('projects.ffuf.saveProjectToUpload')
                        : t('projects.ffuf.uploadWordlistTitle')
                    }
                  >
                    {isUploading ? <Loader2 size={14} className={styles.spinner} /> : <Upload size={14} />}
                    {isUploading ? t('projects.ffuf.uploading') : t('projects.ffuf.uploadTxt')}
                  </button>
                </div>
                {uploadError && (
                  <span className={styles.inlineError}>{uploadError}</span>
                )}
                {!uploadError && !canUpload && (
                  <span className={styles.fieldHint}>
                    {t('projects.ffuf.saveProjectFirstHint')}
                  </span>
                )}
                {!uploadError && canUpload && (
                  <span className={styles.fieldHint}>
                    {t('projects.ffuf.customFilesHint')}
                  </span>
                )}
              </div>

              {customWordlists.length > 0 && canUpload && (
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.uploadedWordlists')}</label>
                  <div className={styles.itemList}>
                    {customWordlists.map((wl) => (
                      <div
                        key={wl.name}
                        className={`${styles.itemRow} ${data.ffufWordlist === wl.path ? styles.itemRowOn : ''}`}
                      >
                        <span>
                          {wl.name}
                          <span className={styles.itemMeta} style={{ marginLeft: 'var(--space-2)' }}>
                            {formatSize(wl.size)}
                          </span>
                        </span>
                        <button
                          type="button"
                          className={styles.removeButton}
                          onClick={() => handleDelete(wl.name)}
                          title={t('projects.ffuf.deleteWordlist').replace('{name}', wl.name)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                  {deleteError && <span className={styles.inlineError}>{deleteError}</span>}
                </div>
              )}

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.matchStatusCodes')}</label>
                  <div className={styles.fileImportWrap}>
                    <input
                      type="text"
                      className="textInput"
                      value={(data.ffufMatchCodes ?? []).join(', ')}
                      onChange={(e) => updateField('ffufMatchCodes', e.target.value.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n)))}
                    />
                    <FileImportButton
                      fieldName={t('projects.ffuf.statusCodes')}
                      validator={(t) => /^\d+$/.test(t)}
                      onImport={(values) => updateField('ffufMatchCodes', values.map(v => parseInt(v)).filter(n => !isNaN(n)))}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.ffuf.matchStatusCodesHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.filterStatusCodes')}</label>
                  <div className={styles.fileImportWrap}>
                    <input
                      type="text"
                      className="textInput"
                      value={(data.ffufFilterCodes ?? []).join(', ')}
                      onChange={(e) => updateField('ffufFilterCodes', e.target.value.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n)))}
                    />
                    <FileImportButton
                      fieldName="status codes"
                      validator={(t) => /^\d+$/.test(t)}
                      onImport={(values) => updateField('ffufFilterCodes', values.map(v => parseInt(v)).filter(n => !isNaN(n)))}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.ffuf.filterStatusCodesHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.filterResponseSize')}</label>
                  <input
                    type="text"
                    className="textInput"
                    value={data.ffufFilterSize}
                    onChange={(e) => updateField('ffufFilterSize', e.target.value)}
                    placeholder={t('projects.ffuf.filterResponseSizePlaceholder')}
                  />
                  <span className={styles.fieldHint}>{t('projects.ffuf.filterResponseSizeHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.extensions')}</label>
                  <div className={styles.toggleRow} style={{ marginBottom: 'var(--space-2)', alignItems: 'center' }}>
                    <AiToggleLabel
                      label={t('projects.ffuf.useAiForExtensions')}
                      tooltip={t('projects.ffuf.useAiForExtensionsHint') + (!data.aiInPipeline ? ` ${t('projects.ffuf.enableAiPipelineHint')}` : '')}
                    />
                    <Toggle
                      checked={data.ffufAiExtensions}
                      disabled={!data.aiInPipeline}
                      onChange={(checked) => updateField('ffufAiExtensions', checked)}
                    />
                  </div>
                  {data.ffufAiExtensions && (
                    <div className={styles.toggleRow} style={{ marginBottom: 'var(--space-2)', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <span className={styles.fieldLabel}>{t('projects.ffuf.engine')}</span>
                      <JevEngineControl
                        value={data.ffufAiUseJev}
                        enabled={data.aiInPipeline && data.ffufAiExtensions}
                        jevStatus={jevStatus}
                        onSelect={(useJev) => updateField('ffufAiUseJev', useJev)}
                      />
                    </div>
                  )}
                  <div className={styles.fileImportWrap}>
                    <input
                      type="text"
                      className="textInput"
                      value={(data.ffufExtensions ?? []).join(', ')}
                      onChange={(e) => updateField('ffufExtensions', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                      placeholder={t('projects.ffuf.extensionsPlaceholder')}
                      disabled={data.ffufAiExtensions}
                      style={data.ffufAiExtensions ? { opacity: 0.5 } : undefined}
                    />
                    <FileImportButton
                      fieldName="extensions"
                      onImport={(values) => updateField('ffufExtensions', values)}
                    />
                  </div>
                  <span className={styles.fieldHint}>
                    {data.ffufAiExtensions
                      ? t('projects.ffuf.aiExtensionsHint')
                      : t('projects.ffuf.extensionsHint')}
                  </span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.ffuf.options')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.ffuf.autoCalibrate')}</span>
                    <p className={styles.toggleDescription}>{t('projects.ffuf.autoCalibrateHint')}</p>
                  </div>
                  <Toggle
                    checked={data.ffufAutoCalibrate}
                    onChange={(checked) => updateField('ffufAutoCalibrate', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.ffuf.smartFuzz')}</span>
                    <p className={styles.toggleDescription}>{t('projects.ffuf.smartFuzzHint')}</p>
                  </div>
                  <Toggle
                    checked={data.ffufSmartFuzz}
                    onChange={(checked) => updateField('ffufSmartFuzz', checked)}
                  />
                </div>
                {data.ffufSmartFuzz && (
                  <div className={styles.fieldGroup} style={{ marginTop: '0.5rem' }}>
                    <label className={styles.fieldLabel}>{t('projects.ffuf.smartFuzzMaxBasePaths')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.ffufSmartFuzzMaxBasePaths ?? 20}
                      onChange={(e) => updateField('ffufSmartFuzzMaxBasePaths', parseInt(e.target.value) || 20)}
                      min={1}
                      max={50}
                    />
                    <span className={styles.fieldHint}>
                      {t('projects.ffuf.smartFuzzMaxBasePathsHint')}
                    </span>
                    <div className={styles.toggleRow} style={{ marginTop: 'var(--space-2)', alignItems: 'center', gap: 'var(--space-2)' }}>
                      <AiToggleLabel
                        label={t('projects.ffuf.rankDirectoriesWithJev')}
                        tooltip={t('projects.ffuf.rankDirectoriesWithJevHint') + (!data.aiInPipeline ? ` ${t('projects.ffuf.enableAiPipelineHint')}` : '')}
                      />
                      <JevEngineControl
                        variant="jevOnly"
                        value={data.ffufJevBasePaths}
                        enabled={data.aiInPipeline}
                        jevStatus={jevStatus}
                        disabledHint={t('projects.ffuf.enableAiPipelineHint')}
                        onSelect={(on) => updateField('ffufJevBasePaths', on)}
                      />
                    </div>
                  </div>
                )}
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.ffuf.followRedirects')}</span>
                    <p className={styles.toggleDescription}>{t('projects.ffuf.followRedirectsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.ffufFollowRedirects}
                    onChange={(checked) => updateField('ffufFollowRedirects', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.ffuf.recursion')}</span>
                    <p className={styles.toggleDescription}>{t('projects.ffuf.recursionHint')}</p>
                  </div>
                  <Toggle
                    checked={data.ffufRecursion}
                    onChange={(checked) => updateField('ffufRecursion', checked)}
                  />
                </div>
                {data.ffufRecursion && (
                  <div className={styles.fieldGroup} style={{ marginTop: '0.5rem' }}>
                    <label className={styles.fieldLabel}>{t('projects.ffuf.recursionDepth')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.ffufRecursionDepth}
                      onChange={(e) => updateField('ffufRecursionDepth', parseInt(e.target.value) || 2)}
                      min={1}
                      max={5}
                    />
                  </div>
                )}
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.ffuf.customHeaders')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.ffuf.requestHeaders')}</label>
                  <div className={styles.fileImportWrap}>
                    <textarea
                      className="textarea"
                      value={(data.ffufCustomHeaders ?? []).join('\n')}
                      onChange={(e) => updateField('ffufCustomHeaders', e.target.value.split('\n').filter(Boolean))}
                      placeholder={t('projects.ffuf.requestHeadersPlaceholder')}
                      rows={3}
                    />
                    <FileImportButton
                      variant="textarea"
                      fieldName="headers"
                      onImport={(values) => updateField('ffufCustomHeaders', values)}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.ffuf.requestHeadersHint')}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
