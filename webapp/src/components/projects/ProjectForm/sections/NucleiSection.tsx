'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { ChevronDown, Shield, Upload, Trash2, Loader2, FileText, Play, Info } from 'lucide-react'
import { Toggle, WikiInfoButton, useOptionalAlertModal } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { FileImportButton } from '../FileImportButton'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { RegistryFields } from '../RegistryFields'
import { readApiError, toApiError } from '@/lib/apiError'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface NucleiSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

interface CustomTemplate {
  id: string
  name: string
  severity: string
  file: string
  path: string
  size: number
  /** Relative to the signed-in (or acted-as) account; absent from an older server. */
  ownership?: 'own' | 'instance' | 'other'
  /** Another account's template, listed to an admin: its email, or null once the account is gone. */
  owner?: string | null
}

interface TemplatesResponse {
  templates?: CustomTemplate[]
  canManageAll?: boolean
}

type Translate = (key: MessageKey) => string

function ownershipLabel(template: CustomTemplate, t: Translate): string | null {
  if (template.ownership === 'own') return t('projects.nuclei.ownership.yours')
  if (template.ownership === 'instance') return t('projects.nuclei.ownership.instance')
  if (template.ownership === 'other') return template.owner
    ? t('projects.nuclei.ownership.owner').replace('{owner}', template.owner)
    : t('projects.nuclei.ownership.deletedOwner')
  return null
}

/** Why the signed-in account may not delete `t`, or null when it may. */
function deleteBlockedReason(template: CustomTemplate, canManageAll: boolean, t: Translate): string | null {
  if (canManageAll || template.ownership === undefined || template.ownership === 'own') return null
  return template.ownership === 'instance'
    ? t('projects.nuclei.deleteBlocked.instance')
    : t('projects.nuclei.deleteBlocked.owner')
}

const SEVERITY_OPTIONS = ['critical', 'high', 'medium', 'low', 'info']

export function NucleiSection({ data, updateField, onRun }: NucleiSectionProps) {
  const { t } = useI18n()
  const jevStatus = useHasJevProvider()
  const [isOpen, setIsOpen] = useState(true)
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([])
  const [canManageAll, setCanManageAll] = useState(false)
  const alerts = useOptionalAlertModal()
  const [isUploading, setIsUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const templateFileRef = useRef<HTMLInputElement>(null)

  const adoptTemplates = useCallback((json: TemplatesResponse) => {
    setCustomTemplates(json.templates || [])
    setCanManageAll(json.canManageAll === true)
  }, [])

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await fetch('/api/nuclei-templates')
      if (res.ok) {
        adoptTemplates(await res.json())
      }
    } catch {
      // Silently fail
    }
  }, [adoptTemplates])

  useEffect(() => {
    fetchTemplates()
  }, [fetchTemplates])

  const handleTemplateUpload = async (file: File) => {
    setIsUploading(true)
    setUploadError(null)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch('/api/nuclei-templates', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        setUploadError((await readApiError(res, t('projects.nuclei.uploadFailed'))).message)
        return
      }

      adoptTemplates(await res.json())
    } catch (err) {
      setUploadError(toApiError(err, t('projects.nuclei.uploadFailedRetry')).message)
    } finally {
      setIsUploading(false)
      if (templateFileRef.current) templateFileRef.current.value = ''
    }
  }

  const handleTemplateDelete = async (templatePath: string) => {
    setDeleteError(null)
    try {
      const res = await fetch(
        `/api/nuclei-templates?path=${encodeURIComponent(templatePath)}`,
        { method: 'DELETE' }
      )

      if (!res.ok) {
        setDeleteError((await readApiError(res, t('projects.nuclei.deleteFailed').replace('{path}', templatePath))).message)
        return
      }
      adoptTemplates(await res.json())
    } catch (err) {
      setDeleteError(toApiError(err, t('projects.nuclei.deleteFailed').replace('{path}', templatePath)).message)
    }
  }

  const handleTemplatePromote = async (t: CustomTemplate) => {
    setDeleteError(null)
    const ok = alerts
      ? await alerts.confirm(
          t('projects.nuclei.promoteConfirm').replace('{file}', t.file),
          t('projects.nuclei.promoteConfirmTitle'),
          { confirmLabel: t('projects.nuclei.promoteConfirmTitle') },
        )
      : true
    if (!ok) return
    try {
      const res = await fetch('/api/nuclei-templates', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: t.path, promote: true }),
      })
      if (!res.ok) {
        setDeleteError((await readApiError(res, t('projects.nuclei.promoteFailed').replace('{path}', t.path))).message)
        return
      }
      adoptTemplates(await res.json())
    } catch (err) {
      setDeleteError(toApiError(err, t('projects.nuclei.promoteFailed').replace('{path}', t.path)).message)
    }
  }

  const toggleSeverity = (severity: string) => {
    const current = data.nucleiSeverity ?? []
    if (current.includes(severity)) {
      updateField('nucleiSeverity', current.filter(s => s !== severity))
    } else {
      updateField('nucleiSeverity', [...current, severity])
    }
  }

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Shield size={16} />
          {t('projects.nuclei.sectionTitle')}
          <NodeInfoTooltip section="Nuclei" />
          <WikiInfoButton target="Nuclei" />
          <span className={styles.badgeActive}>{t('projects.nuclei.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.nucleiEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.nuclei.runNuclei')}
            >
              <Play size={10} /> {t('projects.nuclei.runPartialRecon')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.nucleiEnabled}
              onChange={(checked) => updateField('nucleiEnabled', checked)}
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
            {t('projects.nuclei.description')}
          </p>
          {data.nucleiEnabled && (
          <>
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.nuclei.severityTitle')}</h3>
            <p className={styles.fieldHint}>{t('projects.nuclei.severityHint')}</p>
            <TimeEstimate estimate={t('projects.nuclei.criticalOnlyEstimate')} />
            <div className={styles.checkboxGroup}>
              {SEVERITY_OPTIONS.map(severity => (
                <label key={severity} className="checkboxLabel">
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={(data.nucleiSeverity ?? []).includes(severity)}
                    onChange={() => toggleSeverity(severity)}
                  />
                  {t(`projects.nuclei.severity.${severity}` as MessageKey)}
                </label>
              ))}
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.rateLimit')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiRateLimit}
                onChange={(e) => updateField('nucleiRateLimit', parseInt(e.target.value) || 100)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.rateLimitHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.bulkSize')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiBulkSize}
                onChange={(e) => updateField('nucleiBulkSize', parseInt(e.target.value) || 25)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.bulkSizeHint')}</span>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.concurrency')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiConcurrency}
                onChange={(e) => updateField('nucleiConcurrency', parseInt(e.target.value) || 25)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.concurrencyHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.timeout')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiTimeout}
                onChange={(e) => updateField('nucleiTimeout', parseInt(e.target.value) || 10)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.timeoutHint')}</span>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.retries')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiRetries}
                onChange={(e) => updateField('nucleiRetries', parseInt(e.target.value) || 1)}
                min={0}
                max={10}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.retriesHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.maxRuntime')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiMaxRuntime}
                onChange={(e) => updateField('nucleiMaxRuntime', parseInt(e.target.value) || 86400)}
                min={600}
                max={604800}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.maxRuntimeHint')}</span>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.maxHostErrors')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiMaxHostError}
                onChange={(e) => updateField('nucleiMaxHostError', parseInt(e.target.value) || 30)}
                min={1}
                max={10000}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.maxHostErrorsHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.maxRedirects')}</label>
              <input
                type="number"
                className="textInput"
                value={data.nucleiMaxRedirects}
                onChange={(e) => updateField('nucleiMaxRedirects', parseInt(e.target.value) || 10)}
                min={0}
                max={50}
              />
              <span className={styles.fieldHint}>{t('projects.nuclei.maxRedirectsHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.nuclei.templateConfig')}</h3>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.templateFolders')}</label>
              <div className={styles.fileImportWrap}>
                <input
                  type="text"
                  className="textInput"
                  value={(data.nucleiTemplates ?? []).join(', ')}
                  onChange={(e) => updateField('nucleiTemplates', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                  placeholder={t('projects.nuclei.templateFoldersPlaceholder')}
                />
                <FileImportButton
                  fieldName="template folders"
                  onImport={(values) => updateField('nucleiTemplates', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.nuclei.templateFoldersHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.excludeTemplatePaths')}</label>
              <div className={styles.fileImportWrap}>
                <input
                  type="text"
                  className="textInput"
                  value={(data.nucleiExcludeTemplates ?? []).join(', ')}
                  onChange={(e) => updateField('nucleiExcludeTemplates', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                  placeholder={t('projects.nuclei.excludeTemplatePathsPlaceholder')}
                />
                <FileImportButton
                  fieldName="template paths"
                  onImport={(values) => updateField('nucleiExcludeTemplates', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.nuclei.excludeTemplatePathsHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.nuclei.customTemplatePaths')}</label>
              <div className={styles.fileImportWrap}>
                <textarea
                  className="textarea"
                  value={(data.nucleiCustomTemplates ?? []).join('\n')}
                  onChange={(e) => updateField('nucleiCustomTemplates', e.target.value.split('\n').filter(Boolean))}
                  placeholder="/path/to/custom-templates&#10;~/my-nuclei-templates"
                  rows={2}
                />
                <FileImportButton
                  variant="textarea"
                  fieldName="template paths"
                  onImport={(values) => updateField('nucleiCustomTemplates', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.nuclei.customTemplatePathsHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.nuclei.templateTags')}</h3>
            <p className={styles.fieldHint}>{t('projects.nuclei.templateTagsHint')}</p>
            <div className={styles.toggleRow} style={{ marginBottom: 'var(--space-2)', alignItems: 'center' }}>
              <AiToggleLabel
                label={t('projects.nuclei.aiTagSelection')}
                tooltip={
                  'AI prunes the include-tags list per scan based on detected tech stack ' +
                  '(drops irrelevant tags like wordpress on Node sites, adds tech-specific ' +
                  'tags like apache when detected). When on, the static Include Tags list ' +
                  'below is ignored. Same toggle as in the Target tab AI panel: flipping it ' +
                  'here flips it there. Candidate tag pool is built from the live ' +
                  'nuclei-templates volume (count >= 50, ~125 broad-category tags). ' +
                  (!data.aiInPipeline ? 'Enable "AI in Pipeline" in the Target tab to use this.' : '')
                }
              />
              <Toggle
                checked={data.nucleiAiTags}
                disabled={!data.aiInPipeline}
                onChange={(checked) => updateField('nucleiAiTags', checked)}
              />
            </div>
            {data.nucleiAiTags && (
              <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
                <span className={styles.fieldLabel}>{t('projects.nuclei.engine')}</span>
                <JevEngineControl
                  value={data.nucleiTagsAiUseJev}
                  enabled={data.aiInPipeline && data.nucleiAiTags}
                  jevStatus={jevStatus}
                  onSelect={(useJev) => updateField('nucleiTagsAiUseJev', useJev)}
                />
              </div>
            )}
            <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-4)', marginBottom: 'var(--space-2)' }}>
              <AiToggleLabel
                label={t('projects.nuclei.aiFalsePositiveFilter')}
                tooltip={
                  "Augments Nuclei's keyword-based WAF/rate-limit detection. " +
                  "When a finding's response carries a suspicious status code " +
                  '(403/406/418/429/503) but no keyword matched, the LLM classifies ' +
                  'the body as a block page or real hit. Catches rebranded WAF ' +
                  'blocks (AWS WAF JSON, custom Imperva, Fortinet) that the static ' +
                  'list misses, and avoids false positives where legitimate pages ' +
                  'contain words like "WAF" or "Access Denied". ' +
                  (!data.aiInPipeline ? 'Enable "AI in Pipeline" in the Target tab to use this.' : '')
                }
              />
              <Toggle
                checked={data.nucleiAiResponseFilter}
                disabled={!data.aiInPipeline}
                onChange={(checked) => updateField('nucleiAiResponseFilter', checked)}
              />
            </div>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.nuclei.includeTags')}</label>
                <div className={styles.fileImportWrap}>
                  <input
                    type="text"
                    className="textInput"
                    value={(data.nucleiTags ?? []).join(', ')}
                    onChange={(e) => updateField('nucleiTags', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                    placeholder={t('projects.nuclei.includeTagsPlaceholder')}
                    disabled={data.nucleiAiTags}
                    style={data.nucleiAiTags ? { opacity: 0.5 } : undefined}
                  />
                  <FileImportButton
                    fieldName="tags"
                    onImport={(values) => updateField('nucleiTags', values)}
                  />
                </div>
                <span className={styles.fieldHint}>
                  {data.nucleiAiTags ? (
                    <>Tags chosen by AI per scan based on tech fingerprint. The static list above is ignored.</>
                  ) : (
                    <>
                      Popular: cve, xss, sqli, rce, lfi, ssrf, xxe, ssti.
                      <strong> Empty</strong> means the built-in 8000-template pool will <em>not</em> run -
                      only the custom templates you select below. If both are empty, the detection pass is skipped.
                    </>
                  )}
                </span>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.nuclei.excludeTags')}</label>
                <div className={styles.fileImportWrap}>
                  <input
                    type="text"
                    className="textInput"
                    value={(data.nucleiExcludeTags ?? []).join(', ')}
                    onChange={(e) => updateField('nucleiExcludeTags', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                    placeholder={t('projects.nuclei.excludeTagsPlaceholder')}
                  />
                  <FileImportButton
                    fieldName="tags"
                    onImport={(values) => updateField('nucleiExcludeTags', values)}
                  />
                </div>
                <span className={styles.fieldHint}>{t('projects.nuclei.excludeTagsHint')}</span>
              </div>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.nuclei.templateOptions')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.autoUpdate')}</span>
                <p className={styles.toggleDescription}>{t('projects.nuclei.autoUpdateDescription')}</p>
              </div>
              <Toggle
                checked={data.nucleiAutoUpdateTemplates}
                onChange={(checked) => updateField('nucleiAutoUpdateTemplates', checked)}
              />
            </div>
            {/* Custom Templates Manager */}
            <div className={styles.fieldGroup}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)' }}>
                <div>
                  <span className={styles.fieldLabel}>{t('projects.nuclei.customTemplates')}</span>
                  <p className={styles.fieldHint}>
                    Templates you upload are yours: other members cannot see, replace or delete them.
                    Instance templates are shared with every member and only an administrator changes them.
                    Check templates to include in this project&apos;s scans.
                  </p>
                </div>
                <input
                  ref={templateFileRef}
                  type="file"
                  accept=".yaml,.yml"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) handleTemplateUpload(file)
                  }}
                />
                <button
                  type="button"
                  className="secondaryButton"
                  onClick={() => templateFileRef.current?.click()}
                  disabled={isUploading}
                >
                  {isUploading ? <Loader2 size={13} className={styles.spin} /> : <Upload size={13} />}
                  {isUploading ? 'Uploading...' : 'Upload .yaml'}
                </button>
              </div>

              {uploadError && <p className={styles.inlineError}>{uploadError}</p>}
              {deleteError && <p className={styles.inlineError}>{deleteError}</p>}

              {customTemplates.length === 0 ? (
                <p className={styles.itemEmpty}>{t('projects.nuclei.noCustomTemplates')}</p>
              ) : (
                <div className={styles.itemList}>
                  {customTemplates.map((t) => {
                    const selected = data.nucleiSelectedCustomTemplates ?? []
                    const isChecked = selected.includes(t.path)
                    // A stored selection can still be cleared; it cannot be made.
                    const selectBlocked = t.ownership === 'other' && !isChecked
                    const deleteBlocked = deleteBlockedReason(t, canManageAll)
                    const label = ownershipLabel(t)
                    return (
                      <div key={t.path} className={`${styles.itemRow} ${isChecked ? styles.itemRowOn : ''}`}>
                        <label
                          style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1, cursor: selectBlocked ? 'not-allowed' : 'pointer' }}
                          title={selectBlocked ? NOT_SELECTABLE : undefined}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Use ${t.file} in this project`}
                            disabled={selectBlocked}
                            checked={isChecked}
                            onChange={() => {
                              const current = data.nucleiSelectedCustomTemplates ?? []
                              if (isChecked) {
                                updateField('nucleiSelectedCustomTemplates', current.filter(p => p !== t.path))
                              } else {
                                updateField('nucleiSelectedCustomTemplates', [...current, t.path])
                              }
                            }}
                          />
                          <span className={`${styles.sevBadge} ${styles.sev}`} data-sev={t.severity}>
                            {t.severity}
                          </span>
                          <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {t.id}
                          </span>
                          {t.name && (
                            <span className={styles.itemMeta} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              - {t.name}
                            </span>
                          )}
                          {label && (
                            <span className={styles.itemMeta} data-ownership={t.ownership} style={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                              · {label}
                            </span>
                          )}
                        </label>
                        {canManageAll && (t.ownership === 'own' || t.ownership === 'other') && (
                          <button
                            type="button"
                            className="secondaryButton"
                            onClick={() => handleTemplatePromote(t)}
                            title={`Make ${t.file} an instance template every member can use`}
                          >
                            Make instance
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.removeButton}
                          onClick={() => handleTemplateDelete(t.path)}
                          disabled={deleteBlocked !== null}
                          aria-label={deleteBlocked ? `Cannot delete ${t.file}: ${deleteBlocked}` : `Delete ${t.file}`}
                          title={deleteBlocked ?? `Delete ${t.file}`}
                          style={deleteBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.newTemplatesOnly')}</span>
                <p className={styles.toggleDescription}>{t('projects.nuclei.newTemplatesOnlyDescription')}</p>
              </div>
              <Toggle
                checked={data.nucleiNewTemplatesOnly}
                onChange={(checked) => updateField('nucleiNewTemplatesOnly', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.addDastPass')}</span>
                <p className={styles.toggleDescription}>Runs a second nuclei pass with <code>-dast</code> on URLs with parameters (XSS, SQLi, SSTI, RCE fuzzing). Additive: your detection pass (CVEs, exposures, custom templates, tags) still runs first.</p>
                <TimeEstimate estimate="+50-100% scan time (extra DAST pass)" />
              </div>
              <Toggle
                checked={data.nucleiDastMode}
                onChange={(checked) => updateField('nucleiDastMode', checked)}
              />
            </div>
            {data.nucleiDastMode && (
              <div className={`${styles.callout} ${styles.calloutInfo}`}>
                <Info size={16} />
                <div>
                  <strong>How the two passes work.</strong> Pass 1 (detection) runs your full configuration: severities, tags, custom templates, the whole ~8000-template corpus minus what you exclude. Pass 2 (DAST) runs only the ~250 templates under <code>dast/</code> with <code>-dast</code> forced on, and ignores tag/template filters because those filters would empty-intersect with the DAST set and fatal with <em>&ldquo;no templates provided for scan.&rdquo;</em>
                  <br /><br />
                  <strong>DAST pass needs parameterized URLs.</strong> Built-in DAST templates fuzz query parameters (path/header/cookie/body fuzzing exists since v3.2 but is rare in stock templates). If <code>resource_enum</code> hasn&rsquo;t produced any URLs containing <code>?param=value</code>, the DAST pass is skipped automatically and only the detection pass runs. Run Katana / Hakrawler first if you want DAST coverage.
                  <br /><br />
                  <strong>Tag and template filters apply to the detection pass only.</strong> Want to bias the detection pass toward GraphQL? Set Include Tags <code>graphql,apollo,hasura</code> as usual: it filters pass 1 only, the DAST pass still runs unfiltered against your parameterized URLs.
                  <br /><br />
                  <strong>Cost:</strong> roughly 2x scan time when DAST is on (the two passes can&rsquo;t share work). Findings from both passes are merged into a single report.
                </div>
              </div>
            )}
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.nuclei.advancedOptions')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.headlessMode')}</span>
                <p className={styles.toggleDescription}>{t('projects.nuclei.headlessDescription')}</p>
                <TimeEstimate estimate="+100-200% scan time (browser rendering)" />
              </div>
              <Toggle
                checked={data.nucleiHeadless}
                onChange={(checked) => updateField('nucleiHeadless', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.systemDnsResolvers')}</span>
                <p className={styles.toggleDescription}>{t('projects.nuclei.systemDnsDescription')}</p>
              </div>
              <Toggle
                checked={data.nucleiSystemResolvers}
                onChange={(checked) => updateField('nucleiSystemResolvers', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.interactsh')}</span>
                <p className={styles.toggleDescription}>{t('projects.nuclei.interactshDescription')}</p>
              </div>
              <Toggle
                checked={data.nucleiInteractsh}
                onChange={(checked) => updateField('nucleiInteractsh', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.followRedirects')}</span>
                <p className={styles.toggleDescription}>{t('projects.nuclei.followRedirectsDescription')}</p>
              </div>
              <Toggle
                checked={data.nucleiFollowRedirects}
                onChange={(checked) => updateField('nucleiFollowRedirects', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.nuclei.scanAllIps')}</span>
                <p className={styles.toggleDescription}>{t('projects.nuclei.scanAllIpsDescription')}</p>
              </div>
              <Toggle
                checked={data.nucleiScanAllIps}
                onChange={(checked) => updateField('nucleiScanAllIps', checked)}
              />
            </div>
          </div>
          </>
          )}

          <RegistryFields
            keys={['nucleiTakeoverRunTimeout']}
            data={data}
            updateField={updateField}
            title={t('projects.nuclei.registryAdvanced')}
            description={t('projects.nuclei.registryDescription')}
          />
        </div>
      )}
    </div>
  )
}
