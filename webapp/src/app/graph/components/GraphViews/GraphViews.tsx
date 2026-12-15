'use client'

import { useState, useRef, useCallback, useMemo, useEffect } from 'react'
import { Loader2, Sparkles, RefreshCw, Save, ListFilter } from 'lucide-react'
import { GraphCanvas } from '../GraphCanvas'
import { useDimensions } from '../../hooks'
import { useGraphViews } from '../../hooks/useGraphViews'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import type { GraphData, GraphNode } from '../../types'
import styles from './GraphViews.module.css'

interface GraphViewsProps {
  projectId: string
  userId: string
  modelConfigured: boolean
  is3D: boolean
  showLabels: boolean
  isDark: boolean
  onFilterCreated?: () => void
  onFilterCreatedAndSelect?: (filterId: string) => void
}

const EXAMPLE_QUERIES: { label: MessageKey; items: MessageKey[] }[] = [
  { label: 'graph.graphViews.examples.infrastructure', items: ['graph.graphViews.examples.allSubdomainsFourIps', 'graph.graphViews.examples.subdomains443Technologies', 'graph.graphViews.examples.servicesNonStandardPorts', 'graph.graphViews.examples.ipsWithSsh', 'graph.graphViews.examples.cnameSubdomains'] },
  { label: 'graph.graphViews.examples.vulnerabilitiesCves', items: ['graph.graphViews.examples.criticalVulnerabilitiesPorts', 'graph.graphViews.examples.technologiesKnownCves', 'graph.graphViews.examples.nucleiCriticalHigh', 'graph.graphViews.examples.gvmKevTargets', 'graph.graphViews.examples.cvesCvssOverNine'] },
  { label: 'graph.graphViews.examples.webApplication', items: ['graph.graphViews.examples.injectableEndpoints', 'graph.graphViews.examples.expiredTlsCertificates', 'graph.graphViews.examples.javascriptSecrets', 'graph.graphViews.examples.missingSecurityHeaders'] },
  { label: 'graph.graphViews.examples.threatIntelligence', items: ['graph.graphViews.examples.otxThreatPulses', 'graph.graphViews.examples.malwareThreatPulses', 'graph.graphViews.examples.externalDomainsRecon'] },
  { label: 'graph.graphViews.examples.attackChains', items: ['graph.graphViews.examples.attackChainsExploitation', 'graph.graphViews.examples.criticalChainFindings', 'graph.graphViews.examples.gvmConfirmedExploits'] },
]
export function GraphViews({
  projectId,
  userId,
  modelConfigured,
  is3D,
  showLabels,
  isDark,
  onFilterCreated,
  onFilterCreatedAndSelect,
}: GraphViewsProps) {
  const { t } = useI18n()
  const {
    createView,
    generateCypher,
    executeCypher,
    actionError,
    clearActionError,
  } = useGraphViews(projectId)

  const [nlQuery, setNlQuery] = useState('')
  const [viewName, setViewName] = useState('')
  const [generatedCypher, setGeneratedCypher] = useState<string | null>(null)
  const [previewData, setPreviewData] = useState<GraphData | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null)
  const [examplesOpen, setExamplesOpen] = useState(false)

  const canvasRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const dimensions = useDimensions(canvasRef)

  useEffect(() => {
    if (!examplesOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setExamplesOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [examplesOpen])

  const handleGenerate = useCallback(async () => {
    if (!nlQuery.trim()) return
    setGenerating(true)
    setPreviewError(null)
    setGeneratedCypher(null)
    setPreviewData(null)

    const result = await generateCypher(nlQuery.trim(), userId)

    if ('error' in result) {
      setPreviewError(result.error)
      setGenerating(false)
      return
    }

    setGeneratedCypher(result.cypher)
    setViewName(nlQuery.trim().slice(0, 60))

    // Execute the generated cypher for preview
    setPreviewLoading(true)
    const execResult = await executeCypher(result.cypher)
    setGenerating(false)
    setPreviewLoading(false)

    if ('error' in execResult) {
      setPreviewError(execResult.error)
      setPreviewData(null)
    } else {
      setPreviewData({
        nodes: execResult.nodes || [],
        links: execResult.links || [],
        projectId,
      })
    }
  }, [nlQuery, userId, projectId, generateCypher, executeCypher])

  const handleRegenerate = useCallback(async () => {
    setGeneratedCypher(null)
    setPreviewData(null)
    setPreviewError(null)
    await handleGenerate()
  }, [handleGenerate])

  const handleSave = useCallback(async () => {
    if (!generatedCypher || !viewName.trim()) return
    clearActionError()
    setSaving(true)
    const result = await createView(viewName.trim(), nlQuery.trim(), generatedCypher)
    setSaving(false)
    if (result) {
      setNlQuery('')
      setViewName('')
      setGeneratedCypher(null)
      setPreviewData(null)
      setPreviewError(null)
      setSelectedNode(null)
      onFilterCreated?.()
    }
  }, [generatedCypher, viewName, nlQuery, createView, onFilterCreated, clearActionError])

  const handleSaveAndSelect = useCallback(async () => {
    if (!generatedCypher || !viewName.trim()) return
    clearActionError()
    setSaving(true)
    const result = await createView(viewName.trim(), nlQuery.trim(), generatedCypher)
    setSaving(false)
    if (result) {
      setNlQuery('')
      setViewName('')
      setGeneratedCypher(null)
      setPreviewData(null)
      setPreviewError(null)
      setSelectedNode(null)
      onFilterCreatedAndSelect?.(result.id)
    }
  }, [generatedCypher, viewName, nlQuery, createView, onFilterCreatedAndSelect, clearActionError])

  const handleDiscard = useCallback(() => {
    setNlQuery('')
    setViewName('')
    setGeneratedCypher(null)
    setPreviewData(null)
    setPreviewError(null)
    setSelectedNode(null)
  }, [])

  const handleExampleClick = useCallback((example: string) => {
    setNlQuery(example)
    setExamplesOpen(false)
  }, [])

  const nodeCount = useMemo(() => previewData?.nodes.length ?? 0, [previewData])

  return (
    <div className={styles.container}>
      <div className={styles.splitLayout}>
        {/* Left panel - form controls */}
        <div className={styles.leftPanel}>
          <div className={styles.header}>
            <div className={styles.headerLeft}>
              <h2 className={styles.title}>{t('graph.graphViews.title')}</h2>
              <span className={styles.subtitle}>
                {t('graph.graphViews.subtitle')}
              </span>
            </div>
          </div>

          {!modelConfigured && (
            <div className={styles.noLlmBanner}>
              <Sparkles size={14} />
              <span>{t('graph.graphViews.configureModel')}</span>
            </div>
          )}

          <div className={styles.createForm}>
            <div className={styles.labelRow}>
              <label className={styles.label}>{t('graph.graphViews.describeSurface')}</label>
              <div className={styles.examplesDropdown} ref={dropdownRef}>
                <button
                  className={styles.examplesToggle}
                  onClick={() => setExamplesOpen(o => !o)}
                  title={t('graph.graphViews.exampleQueries')}
                  disabled={generating}
                >
                  <ListFilter size={13} />
                </button>
                {examplesOpen && (
                  <div className={styles.examplesMenu}>
                    {EXAMPLE_QUERIES.map((group, gi) => (
                      <div key={gi} className={styles.examplesGroup}>
                        <span className={styles.examplesGroupLabel}>{t(group.label)}</span>
                        {group.items.map((item, ii) => (
                          <button
                            key={ii}
                            className={styles.examplesItem}
                            onClick={() => handleExampleClick(t(item))}
                          >
                            {t(item)}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <textarea
              className={styles.textarea}
              placeholder={t('graph.graphViews.queryPlaceholder')}
              value={nlQuery}
              onChange={e => setNlQuery(e.target.value)}
              rows={3}
              disabled={generating || !modelConfigured}
            />

            <div className={styles.generateRow}>
              <button
                className={styles.generateBtn}
                onClick={handleGenerate}
                disabled={!nlQuery.trim() || generating || !modelConfigured}
              >
                {generating ? (
                  <>
                    <Loader2 size={14} className={styles.spin} />
                    <span>{t('graph.graphViews.generating')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>{t('graph.graphViews.generateCypher')}</span>
                  </>
                )}
              </button>
            </div>

            {previewError && (
              <div className={styles.errorBanner}>
                <span>{previewError}</span>
                <button className={styles.retryBtn} onClick={handleRegenerate}>
                  <RefreshCw size={12} />
                  {t('graph.graphViews.retry')}
                </button>
              </div>
            )}

            {generatedCypher && (
              <>
                <div className={styles.cypherBlock}>
                  <div className={styles.cypherHeader}>
                    <label className={styles.label}>{t('graph.graphViews.generatedCypher')}</label>
                    <button className={styles.retryBtn} onClick={handleRegenerate}>
                      <RefreshCw size={12} />
                      {t('graph.graphViews.regenerate')}
                    </button>
                  </div>
                  <pre className={styles.cypherCode}>{generatedCypher}</pre>
                </div>

                <div className={styles.saveRow}>
                  <input
                    className={styles.nameInput}
                    placeholder={t('graph.graphViews.surfaceName')}
                    value={viewName}
                    onChange={e => setViewName(e.target.value)}
                  />
                  <button
                    className={styles.saveBtn}
                    onClick={handleSave}
                    disabled={!viewName.trim() || saving}
                  >
                    {saving ? (
                      <Loader2 size={14} className={styles.spin} />
                    ) : (
                      <Save size={14} />
                    )}
                    <span>{saving ? t('graph.graphViews.saving') : t('graph.graphViews.save')}</span>
                  </button>
                  <button
                    className={styles.saveSelectBtn}
                    onClick={handleSaveAndSelect}
                    disabled={!viewName.trim() || saving}
                  >
                    {saving ? (
                      <Loader2 size={14} className={styles.spin} />
                    ) : (
                      <Save size={14} />
                    )}
                    <span>{saving ? t('graph.graphViews.saving') : t('graph.graphViews.saveAndSelect')}</span>
                  </button>
                  <button className={styles.discardBtn} onClick={handleDiscard}>
                    {t('graph.graphViews.discard')}
                  </button>
                </div>
                {actionError && (
                  <div className={styles.errorBanner} role="alert">
                    <span>{t('graph.graphViews.notSaved').replace('{error}', actionError)}</span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right panel - graph preview */}
        <div className={styles.rightPanel}>
          <div className={styles.previewHeader}>
            <span className={styles.label}>
              {t('graph.graphViews.preview')}{nodeCount > 0 && ` (${nodeCount} ${t('graph.graphViews.nodes')})`}
            </span>
          </div>
          <div ref={canvasRef} className={styles.previewCanvas}>
            <GraphCanvas
              data={previewData ?? undefined}
              isLoading={previewLoading}
              error={previewError ? new Error(previewError) : null}
              projectId={projectId}
              is3D={is3D}
              width={dimensions.width}
              height={dimensions.height}
              showLabels={showLabels}
              selectedNode={selectedNode}
              onNodeClick={setSelectedNode}
              isDark={isDark}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
