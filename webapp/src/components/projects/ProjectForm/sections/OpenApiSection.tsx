'use client'

import { useEffect, useState } from 'react'
import { Braces, ChevronDown, Play, Plus, Trash2 } from 'lucide-react'
import type { Project } from '@prisma/client'
import { Toggle, WikiInfoButton } from '@/components/ui'
import { field } from '@/lib/reconSettings/registry'
import { documentInProjectScope } from '@/lib/openapiSourceStatus'
import { useOpenApiSourceLabels } from '@/hooks/useOpenApiSourceLabels'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { numericDefault } from '../formDefaults'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface OpenApiSource {
  id?: string
  url: string
  serverOverride?: string
  enabled?: boolean
}

interface OpenApiSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
  /** Edit mode: the last runs' per-document status is read for this project. */
  projectId?: string
}

export const OPENAPI_IDLE_MESSAGE = 'No documents configured and Auto-discover is off'

const DEFAULT_DISCOVERY_PATHS: string[] = (() => {
  const value = field('openapiDiscoveryPaths')?.default
  return Array.isArray(value) ? value.filter((p): p is string => typeof p === 'string') : []
})()

function arrayValue<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : []
}

// ProjectForm's pattern: crypto.randomUUID is missing on a plain-HTTP origin.
function newSourceId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `src-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function clamp(raw: string, min: number, max: number, cleared: number): number {
  const n = Number.parseInt(raw, 10)
  return Number.isNaN(n) ? cleared : Math.min(max, Math.max(min, n))
}

const BADGE_TONES: Record<string, string> = {
  Imported: 'success',
  'Not fetched yet': 'muted',
}

function StatusBadge({ label }: { label: string }) {
  const { t } = useI18n()
  const translated = label === 'Imported' ? t('projects.openapi.status.imported') : label === 'Not fetched yet' ? t('projects.openapi.status.notFetched') : label
  return (
    <span className={styles.statusBadge} data-tone={BADGE_TONES[label] ?? 'warning'}>
      {translated}
    </span>
  )
}

export function OpenApiSection({ data, updateField, onRun, projectId }: OpenApiSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const [statusEntries, setStatusEntries] = useState<unknown>(undefined)
  const enabled = data.openapiEnabled ?? true
  const autoDiscover = data.openapiAutoDiscover ?? false
  const discoveryPaths = data.openapiDiscoveryPaths ?? DEFAULT_DISCOVERY_PATHS
  const sources = arrayValue<OpenApiSource>(data.openapiSources)
  const idle = enabled && !autoDiscover && !sources.some(s => s?.enabled !== false && s?.url)
  const labels = useOpenApiSourceLabels(statusEntries, sources)

  useEffect(() => {
    if (!projectId) return
    let cancelled = false
    fetch(`/api/recon/${projectId}/graph-inputs/OpenAPI`)
      .then(res => (res.ok ? res.json() : null))
      .then(body => { if (!cancelled) setStatusEntries(body?.openapiSourceStatus ?? null) })
      .catch(() => { if (!cancelled) setStatusEntries(null) })
    return () => { cancelled = true }
  }, [projectId])

  const setSources = (next: OpenApiSource[]) => {
    updateField('openapiSources', next as unknown as FormData['openapiSources'])
  }
  const updateSource = (index: number, patch: Partial<OpenApiSource>) => {
    setSources(sources.map((source, sourceIndex) => sourceIndex === index ? { ...source, ...patch } : source))
  }
  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Braces size={16} /> {t('projects.openapi.title')}
          <NodeInfoTooltip section="OpenAPI" />
          <WikiInfoButton target="OpenAPI" />
          <span className={styles.badgeActive}>{t('projects.openapi.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && enabled && (
            <button type="button" onClick={(event) => { event.stopPropagation(); onRun() }} className={styles.runPartialButton} title={t('projects.openapi.run')}>
              <Play size={10} /> {t('projects.openapi.runPartial')}
            </button>
          )}
          <div onClick={(event) => event.stopPropagation()}>
            <Toggle checked={enabled} onChange={(checked) => updateField('openapiEnabled', checked)} />
          </div>
          <ChevronDown size={16} className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.openapi.description')}
          </p>

          {enabled && idle && (
            <p className={styles.fieldHint} role="status">
              {t('projects.openapi.idleMessage')}: {t('projects.openapi.idleSuffix')}
            </p>
          )}

          {enabled && (
            <>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.openapi.autoDiscover')}</span>
                  <p className={styles.toggleDescription}>{t('projects.openapi.autoDiscoverHint')}</p>
                </div>
                <Toggle checked={autoDiscover} onChange={(checked) => updateField('openapiAutoDiscover', checked)} />
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.openapi.discoveryPaths')}</h3>
                <p className={styles.fieldHint}>{t('projects.openapi.discoveryPathsHint')}</p>
                {discoveryPaths.length > 0 && (
                  <div className={styles.itemList}>
                    {discoveryPaths.map((path, index) => (
                      <div className={styles.listInputRow} key={`openapi-path-${index}`}>
                        <input className="textInput" aria-label={t('projects.openapi.discoveryPath').replace('{index}', String(index + 1))} value={path} placeholder="/api-docs/" onChange={(event) => updateField('openapiDiscoveryPaths', discoveryPaths.map((value, i) => i === index ? event.target.value : value))} />
                        <button type="button" className={styles.removeButton} aria-label={t('projects.openapi.removeDiscoveryPath').replace('{index}', String(index + 1))} title={t('projects.openapi.remove')} onClick={() => updateField('openapiDiscoveryPaths', discoveryPaths.filter((_, i) => i !== index))}><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                )}
                <div className={styles.controlRow}>
                  <button type="button" className={styles.actionButton} disabled={discoveryPaths.length >= 200} onClick={() => updateField('openapiDiscoveryPaths', [...discoveryPaths, ''])}><Plus size={14} /> {t('projects.openapi.addPath')}</button>
                  <button type="button" className="secondaryButton" onClick={() => updateField('openapiDiscoveryPaths', [...DEFAULT_DISCOVERY_PATHS])}>{t('projects.openapi.restoreDefaults')}</button>
                </div>
              </div>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.openapi.fetchTimeout')}</label>
                  <input type="number" className="textInput" min={1} max={60} value={data.openapiTimeout ?? 10} onChange={(event) => updateField('openapiTimeout', clamp(event.target.value, 1, 60, numericDefault('openapiTimeout')))} />
                  <span className={styles.fieldHint}>{t('projects.openapi.fetchTimeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.openapi.maximumDocuments')}</label>
                  <input type="number" className="textInput" min={1} max={200} value={data.openapiMaxDocuments ?? 50} onChange={(event) => updateField('openapiMaxDocuments', clamp(event.target.value, 1, 200, numericDefault('openapiMaxDocuments')))} />
                  <span className={styles.fieldHint}>{t('projects.openapi.maximumDocumentsHint')}</span>
                </div>
              </div>

              <div className={styles.groupHeader}>
                <h3 className={styles.subSectionTitle}>{t('projects.openapi.configuredDocuments')}</h3>
                <p className={styles.fieldHint}>
                  Protected specifications use the project&apos;s Authenticated Session; its headers and cookies are
                  sent only to the exact document origin. A token in a document URL is stored and exported with the
                  project. Endpoints a removed document declared are cleared at the next full recon. Rows left blank
                  are not saved.
                </p>
              </div>
              {sources.map((source, index) => {
                const inScope = source.url ? documentInProjectScope(source.url, data) : null
                return (
                  <div className={styles.subSection} key={source.id ?? `openapi-source-${index}`}>
                    <div className={styles.docCardHead}>
                      <div className={styles.sourceCardHeading}>
                        <strong className={styles.sourceCardTitle}>{t('projects.openapi.source').replace('{index}', String(index + 1))}</strong>
                        {projectId && labels[index] && <StatusBadge label={labels[index]!} />}
                      </div>
                      <div className={styles.controlRow}>
                        <Toggle checked={source.enabled ?? true} onChange={(checked) => updateSource(index, { enabled: checked })} />
                        <button type="button" className={styles.removeButton} onClick={() => setSources(sources.filter((_, i) => i !== index))} aria-label={t('projects.openapi.removeSource').replace('{index}', String(index + 1))} title={t('projects.openapi.remove')}><Trash2 size={14} /></button>
                      </div>
                    </div>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.openapi.documentUrl')}</label>
                        <input type="url" className="textInput" value={source.url} placeholder={t('projects.openapi.documentUrlPlaceholder')} onChange={(event) => updateSource(index, { url: event.target.value })} />
                        {inScope === false && (
                          <span className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
                            {t('projects.openapi.outsideScope')}
                          </span>
                        )}
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.openapi.serverOverride')}</label>
                        <input type="url" className="textInput" value={source.serverOverride ?? ''} placeholder={t('projects.openapi.serverOverridePlaceholder')} onChange={(event) => updateSource(index, { serverOverride: event.target.value || undefined })} />
                      </div>
                    </div>
                  </div>
                )
              })}
              <button type="button" className={styles.actionButton} onClick={() => setSources([...sources, { id: newSourceId(), url: '', enabled: true }])}><Plus size={14} /> {t('projects.openapi.addDocument')}</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
