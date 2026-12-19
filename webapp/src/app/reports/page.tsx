'use client'

import { useState, useCallback, useMemo } from 'react'
import { FileText, Download, ExternalLink, Trash2, Loader2, AlertCircle, Sparkles, ChevronDown } from 'lucide-react'
import { useAllReports, type ReportMeta } from '@/hooks/useReports'
import { useI18n } from '@/i18n/I18nProvider'
import type { Locale } from '@/i18n/messages'
import { useProjects } from '@/hooks/useProjects'
import { useProject } from '@/providers/ProjectProvider'
import { projectTargetLabel } from '@/lib/projectSummary'
import { useToast, WikiInfoButton } from '@/components/ui'
import { errorMessage, readApiError, toApiError } from '@/lib/apiError'
import { FeatureModelLine } from '@/components/shared/FeatureModelGate'
import { useRefusalCheck } from '@/hooks/useRefusal'
import { readsOwnerCatalog } from '@/hooks/useProjectOwnerCatalog'
import type { MyAccess } from '@/lib/authz/projectAccess'
import styles from './page.module.css'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string, locale: Locale): string {
  try {
    return new Date(iso).toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })
  } catch { return iso }
}

/** Why a report has no narratives, from the route's `narrativesSkipped` code. */
function skippedReason(code: string, t: ReturnType<typeof useI18n>['t']): string {
  if (code === 'use_agent_required') return t('reports.skipUseAgent')
  if (code === 'owner_model_required') return t('reports.skipOwnerModel')
  if (code.startsWith('agent_')) return t('reports.skipAgentUnavailable')
  if (code.startsWith('unreadable_answer')) return t('reports.skipUnreadable')
  return t('reports.skipModelFailed')
}

/** The list names the target (`targetLabel`); a row added from a generate answer carries the scope instead. */
function targetOf(project: NonNullable<ReportMeta['project']>): string {
  return project.targetLabel ?? projectTargetLabel(project)
}

function riskLabelText(label: string | null | undefined, t: ReturnType<typeof useI18n>['t']): string {
  switch (label?.toLowerCase()) {
    case 'critical': return t('reports.critical')
    case 'high': return t('reports.high')
    case 'medium': return t('reports.medium')
    case 'low': return t('reports.low')
    default: return label ?? ''
  }
}

function riskClass(label?: string): string {
  switch (label?.toLowerCase()) {
    case 'critical': return styles.riskCritical
    case 'high': return styles.riskHigh
    case 'medium': return styles.riskMedium
    case 'low': return styles.riskLow
    default: return ''
  }
}

export default function ReportsPage() {
  const { t, locale } = useI18n()
  const { userId } = useProject()
  const toast = useToast()
  const {
    reports, isLoading, error: listError, generate, isGenerating, generateError,
    deleteReportAsync, isDeleting, hasNextPage, loadMore, isLoadingMore,
  } = useAllReports()

  const { data: projects } = useProjects(userId || undefined, { enabled: !!userId })
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  // Reports span projects, so each action reads its own project's access from the list rows
  // (`myAccess`, RBAC_SHARING_ENABLED on): a read share downloads and opens, and neither generates
  // nor deletes (step 4.11). Without `myAccess` nothing is refused here.
  const refusalCheck = useRefusalCheck()
  const accessOf = useMemo(() => {
    const byId = new Map<string, MyAccess>()
    for (const p of projects ?? []) if (p.myAccess) byId.set(p.id, p.myAccess)
    return (projectId: string) => byId.get(projectId) ?? null
  }, [projects])
  const generateRefusal = selectedProjectId
    ? refusalCheck('reports:generate', accessOf(selectedProjectId))?.text ?? null
    : null
  // A project the person does not own runs its narratives on the OWNER's model, or none (P5-06),
  // by the rule the project form and the graph page read the owner's catalog with.
  const ownerModel = selectedProjectId ? readsOwnerCatalog(accessOf(selectedProjectId)) : false

  const handleGenerate = useCallback(async () => {
    if (!selectedProjectId) return
    try {
      // null: the user cancelled the model prompt, so nothing started.
      const report = await generate(selectedProjectId, { ownerModel })
      if (!report) return
      if (report.narrativesSkipped) {
        toast.warning(t('reports.generatedWithoutNarratives').replace('{reason}', skippedReason(report.narrativesSkipped, t)).replace('{code}', report.narrativesSkipped))
      } else {
        toast.info(t('reports.started'))
      }
    } catch (e) {
      // The same text stays on the page as generateError.
      toast.error(errorMessage(e, t('reports.generateFailed')))
    }
  }, [generate, selectedProjectId, ownerModel, toast])

  const handleDelete = useCallback(async (projectId: string, reportId: string) => {
    try {
      await deleteReportAsync({ projectId, reportId })
      toast.success(t('reports.deleted'))
    } catch (e) {
      toast.error(errorMessage(e, t('reports.deleteFailed')))
    }
    setDeleteConfirm(null)
  }, [deleteReportAsync, toast, t])

  const handleDownload = useCallback(async (report: ReportMeta) => {
    try {
      const url = `/api/projects/${report.projectId}/reports/${report.id}`
      const res = await fetch(url)
      if (!res.ok) throw await readApiError(res, t('reports.downloadFailed'))
      const blob = await res.blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${report.title || 'report'}.html`
      a.click()
      URL.revokeObjectURL(a.href)
      toast.success(t('reports.downloaded'))
    } catch (e) {
      toast.error(toApiError(e, t('reports.downloadFailed')).message)
    }
  }, [toast, t])

  const handleOpen = useCallback((report: ReportMeta) => {
    window.open(`/api/projects/${report.projectId}/reports/${report.id}`, '_blank')
  }, [])

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <FileText size={18} />
          <h2 className={styles.title}>{t('reports.title')}</h2>
          {/* Only the loaded pages are counted, so a list with more to load says so. */}
          <span className={styles.count}>{reports.length}{hasNextPage ? '+' : ''}</span>
          <WikiInfoButton target="reports" title={t('reports.openWiki')} />
        </div>

        <div className={styles.generateSection}>
          <div className={styles.pickerWrapper}>
            <select
              className={styles.projectPicker}
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              disabled={isGenerating}
            >
              <option value="">{t('reports.selectProject')}</option>
              {projects?.map(p => {
                const target = projectTargetLabel(p)
                return (
                  <option key={p.id} value={p.id}>
                    {p.name}{target ? ` (${target})` : ''}
                  </option>
                )
              })}
            </select>
            <ChevronDown size={12} className={styles.pickerChevron} />
          </div>
          <button
            className={styles.generateBtn}
            onClick={handleGenerate}
            disabled={isGenerating || !selectedProjectId || !!generateRefusal}
            title={generateRefusal ?? undefined}
          >
            {isGenerating ? (
              <>
                <Loader2 size={13} className={styles.spin} />
                <span>{t('reports.generating')}</span>
              </>
            ) : (
              <>
                <FileText size={13} />
                <span>{t('reports.generate')}</span>
              </>
            )}
          </button>
          {ownerModel ? (
            <span
              className={styles.ownerModelLine}
              data-feature-model="report_narratives"
              title={t('reports.ownerModelHint')}
            >
              {t('reports.ownerNarrativesModel')}
            </span>
          ) : (
            <FeatureModelLine featureId="report_narratives" label={t('reports.narrativesModel')} />
          )}
        </div>
      </div>

      {generateRefusal && (
        <p className={styles.readOnlyNote} role="note">
          {generateRefusal}: {t('reports.readOnlyHint')}
        </p>
      )}

      {generateError && (
        <div className={styles.error}>
          <AlertCircle size={13} />
          <span>{generateError.message}</span>
        </div>
      )}

      {isLoading ? (
        <div className={styles.empty}>
          <Loader2 size={20} className={styles.spin} />
          <span>{t('reports.loading')}</span>
        </div>
      ) : listError && reports.length === 0 ? (
        // A failed list is not an empty one: "No reports generated yet" hid it.
        <div className={styles.error} role="alert">
          <AlertCircle size={13} />
          <span>{t('reports.failed')} {errorMessage(listError, t('reports.failedFetch'))}</span>
        </div>
      ) : reports.length === 0 ? (
        <div className={styles.empty}>
          <FileText size={32} className={styles.emptyIcon} />
          <p className={styles.emptyTitle}>{t('reports.emptyTitle')}</p>
          <p className={styles.emptyHint}>
            {t('reports.emptyHint')}
          </p>
        </div>
      ) : (
        <div className={styles.list}>
          {listError && <div className={styles.error} role="alert">{errorMessage(listError, t('reports.failedFetch'))}</div>}
          {reports.map(report => {
            const deleteRefusal = refusalCheck('reports:delete', accessOf(report.projectId))?.text ?? null
            return (
            <div key={report.id} className={styles.row}>
              <div className={styles.rowMain}>
                <div className={styles.rowTitle}>
                  <span className={styles.reportTitle}>{report.title}</span>
                  {report.hasNarratives && (
                    <span className={styles.narrativeBadge} title={t('reports.narrativesIncluded')}>
                      <Sparkles size={10} />
                      AI
                    </span>
                  )}
                </div>
                <div className={styles.rowMeta}>
                  {report.project && (
                    <>
                      <span className={styles.projectName}>{report.project.name}</span>
                      {targetOf(report.project) && (
                        <span className={styles.projectDomain}>{targetOf(report.project)}</span>
                      )}
                      <span className={styles.sep}>|</span>
                    </>
                  )}
                  <span>{formatDate(report.createdAt, locale)}</span>
                  <span className={styles.sep}>|</span>
                  <span>{formatBytes(report.fileSize)}</span>
                  {report.metrics.riskScore != null && (
                    <>
                      <span className={styles.sep}>|</span>
                      <span className={`${styles.riskBadge} ${riskClass(report.metrics.riskLabel)}`}>
                        {report.metrics.riskScore}/100 {riskLabelText(report.metrics.riskLabel, t)}
                      </span>
                    </>
                  )}
                  {report.metrics.totalVulnerabilities != null && (
                    <>
                      <span className={styles.sep}>|</span>
                      <span>{report.metrics.totalVulnerabilities} {t('reports.vulnerabilitiesShort')}</span>
                    </>
                  )}
                  {(report.metrics.criticalCount ?? 0) > 0 && (
                    <span className={styles.criticalCount}>
                      {report.metrics.criticalCount} {t('reports.critical')}
                    </span>
                  )}
                  {(report.metrics.highCount ?? 0) > 0 && (
                    <span className={styles.highCount}>
                      {report.metrics.highCount} {t('reports.high')}
                    </span>
                  )}
                  {report.metrics.totalRemediations != null && report.metrics.totalRemediations > 0 && (
                    <>
                      <span className={styles.sep}>|</span>
                      <span>{report.metrics.totalRemediations} {t('reports.remediations')}</span>
                    </>
                  )}
                  {(report.metrics.exploitableCount ?? 0) > 0 && (
                    <>
                      <span className={styles.sep}>|</span>
                      <span className={styles.exploitCount}>{report.metrics.exploitableCount} {t('reports.exploitable')}</span>
                    </>
                  )}
                  {(report.metrics.agentVulnerabilities ?? 0) > 0 && (
                    <>
                      <span className={styles.sep}>|</span>
                      <span className={styles.agentCount} data-testid="report-agent-findings"
                        title={t('reports.agentFindingsTitle')}>
                        {report.metrics.agentVulnerabilities} {t('reports.agentFindings')} · {report.metrics.agentProven ?? 0} {t('reports.demonstrated')}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className={styles.rowActions}>
                <button
                  className={styles.actionBtn}
                  onClick={() => handleDownload(report)}
                  title={t('reports.download')}
                >
                  <Download size={14} />
                </button>
                <button
                  className={styles.actionBtn}
                  onClick={() => handleOpen(report)}
                  title={t('reports.openNewTab')}
                >
                  <ExternalLink size={14} />
                </button>
                {deleteConfirm === report.id ? (
                  <div className={styles.confirmDelete}>
                    <button
                      className={styles.confirmYes}
                      onClick={() => handleDelete(report.projectId, report.id)}
                      disabled={isDeleting}
                    >
                      {t('reports.deleteAction')}
                    </button>
                    <button
                      className={styles.confirmNo}
                      onClick={() => setDeleteConfirm(null)}
                    >
                      {t('reports.cancel')}
                    </button>
                  </div>
                ) : (
                  <button
                    className={`${styles.actionBtn} ${styles.deleteBtn}`}
                    onClick={() => setDeleteConfirm(report.id)}
                    disabled={!!deleteRefusal}
                    title={deleteRefusal ?? t('reports.delete')}
                    aria-label={t('reports.delete')}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
            )
          })}
          {hasNextPage && (
            <button className={styles.generateBtn} onClick={() => loadMore()} disabled={isLoadingMore}>
              {isLoadingMore ? t('reports.loadingMore') : t('reports.loadMore')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
