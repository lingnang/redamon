'use client'

/**
 * The Logs tab of /graph (LOGS_MANAGEMENT §7.3, D2): the project's saved scan, agent, triage and
 * CodeFix logs, with filters, the disk they take, a zip of a selection, a delete, and a viewer.
 * The tab shows only to whoever may read them (ViewTabs), but that is cosmetic: every call here is
 * decided by its route, and a refusal is shown as the route words it.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { RefreshCw, ScrollText, Settings } from 'lucide-react'
import { CopyButton, useAlertModal, useToast, WikiInfoButton } from '@/components/ui'
import { readApiError, toApiError } from '@/lib/apiError'
import {
  LOG_GROUPS, LOG_STATUSES, type LogEntry, type LogGroup, type LogRefusal, type LogRefusalReason, type LogStatus,
  type LogsDeleteResult,
} from '@/lib/logs/types'
import { LogsSettingsPanel } from './LogsSettingsPanel'
import { LogsTable } from './LogsTable'
import { LogViewer } from './LogViewer'
import {
  TIME_WINDOWS, entryUrl, formatBytes, logsUrl, projectDiskPath, runLabel, withinWindow,
  type TimeWindow,
} from './logsDisplay'
import { useProjectLogs } from './useProjectLogs'
import { logGroupLabel, logStatusLabel, logTimeWindowLabel } from './logsI18n'
import styles from './LogsView.module.css'

type StatusFilter = LogStatus | 'unknown' | 'all'

export function refusalSummary(
  refused: readonly LogRefusal[],
  t: (key: import('@/i18n/messages').MessageKey) => string,
): string {
  const labels: Readonly<Record<LogRefusalReason, string>> = {
    log_in_use: t('graph.logs.refusalRunning'),
    not_found: t('graph.logs.refusalNotFound'),
    invalid_id: t('graph.logs.refusalInvalidId'),
    io_error: t('graph.logs.refusalIoError'),
  }
  const counts = new Map<LogRefusalReason, number>()
  for (const r of refused) counts.set(r.reason, (counts.get(r.reason) ?? 0) + 1)
  const parts = [...counts].map(([reason, n]) => `${n} ${labels[reason]}`)
  return `${refused.length} ${t(refused.length === 1 ? 'graph.logs.refusalCountOne' : 'graph.logs.refusalCountMany')}: ${parts.join('; ')}`
}

/**
 * Fetch an attachment and hand it to the browser: the error text, or null. Aborted with the view,
 * so a download the person left behind never starts later; an aborted one reports nothing, there
 * being nobody left to tell.
 */
async function saveAttachment(
  url: string, init: RequestInit, fallbackName: string, failed: string, signal: AbortSignal,
): Promise<string | null> {
  try {
    const res = await fetch(url, { ...init, signal })
    if (!res.ok) return signal.aborted ? null : (await readApiError(res, failed)).message
    const blob = await res.blob()
    if (signal.aborted) return null
    const named = /filename="([^"]+)"/i.exec(res.headers.get('content-disposition') || '')
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = named ? named[1] : fallbackName
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 1000)
    return null
  } catch (err) {
    return signal.aborted ? null : toApiError(err, failed).message
  }
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`

interface LogsViewProps {
  projectId: string
  /**
   * The entry a `?view=logs&log=` link named (`id` null when it named none or a malformed one).
   * A new object each time a link is followed, so following the same link again opens it again.
   */
  initialLog?: { id: string | null } | null
}

export function LogsView({ projectId, initialLog = null }: LogsViewProps) {
  const { t } = useI18n()
  const { logs, error, loading, fetchedAt, refresh } = useProjectLogs(projectId)
  const { alertError, alertWarning, dangerConfirm } = useAlertModal()
  const toast = useToast()

  const [group, setGroup] = useState<LogGroup | 'all'>('all')
  const [search, setSearch] = useState('')
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [busy, setBusy] = useState<'zip' | 'delete' | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Aborts the downloads in flight when the view goes (another tab, another page).
  const lifetime = useRef<AbortController | null>(null)
  useEffect(() => {
    const ctrl = new AbortController()
    lifetime.current = ctrl
    return () => ctrl.abort()
  }, [])

  // A followed link opens its entry once the list it names has loaded; an id the list does not
  // hold just leaves the tab open.
  const [linkApplied, setLinkApplied] = useState<LogsViewProps['initialLog']>(null)
  if (logs && initialLog && initialLog !== linkApplied) {
    setLinkApplied(initialLog)
    if (initialLog.id && logs.entries.some((e) => e.id === initialLog.id)) setViewingId(initialLog.id)
  }

  const entries = useMemo(() => logs?.entries ?? [], [logs])
  const groupCounts = useMemo(() => {
    const counts = new Map<LogGroup, number>()
    for (const e of entries) counts.set(e.group, (counts.get(e.group) ?? 0) + 1)
    return counts
  }, [entries])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return entries.filter((e) => {
      if (group !== 'all' && e.group !== group) return false
      if (status === 'unknown' ? e.status !== null : status !== 'all' && e.status !== status) return false
      if (!withinWindow(e, timeWindow, fetchedAt)) return false
      if (!query) return true
      return [e.id, logGroupLabel(e.group, t), runLabel(e), e.title, e.runId, e.kind, e.by]
        .some((v) => typeof v === 'string' && v.toLowerCase().includes(query))
    })
  }, [entries, group, status, timeWindow, search, fetchedAt, t])

  const viewing = viewingId ? entries.find((e) => e.id === viewingId) ?? null : null

  const download = async (entry: LogEntry, bundle = false) => {
    const signal = lifetime.current?.signal
    if (!signal) return
    const name = bundle ? `${entry.group}_${entry.stem}.zip` : `${entry.stem}.log`
    const failure = await saveAttachment(
      `${entryUrl(projectId, entry)}/download?bundle=${bundle ? 1 : 0}`, {}, name, t('graph.logs.downloadFailed'), signal,
    )
    if (failure) void alertError(failure, t('graph.logs.downloadFailedTitle'))
  }

  const zip = async (ids: string[]) => {
    const signal = lifetime.current?.signal
    if (!signal) return
    setBusy('zip')
    try {
      const failure = await saveAttachment(
        `${logsUrl(projectId)}/zip`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) },
        `logs_${projectId}.zip`, t('graph.logs.archiveFailed'), signal,
      )
      if (failure) void alertError(failure, t('graph.logs.downloadFailedTitle'))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (targets: LogEntry[]) => {
    if (targets.length === 0) return
    const ok = await dangerConfirm(
      t('graph.logs.deleteConfirm').replace('{count}', String(targets.length)),
      t('graph.logs.deleteLogs'),
      { confirmLabel: t('graph.logs.delete') },
    )
    if (!ok) return
    setBusy('delete')
    try {
      const res = await fetch(logsUrl(projectId), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: targets.map((e) => e.id) }),
      })
      if (!res.ok) {
        void alertError((await readApiError(res, t('graph.logs.deleteFailed'))).message, t('graph.logs.deleteFailedTitle'))
        return
      }
      const result = await res.json() as LogsDeleteResult
      if (result.deleted.length > 0) toast.success(t('graph.logs.deletedCount').replace('{count}', String(result.deleted.length)))
      if (result.refused.length > 0) void alertWarning(refusalSummary(result.refused, t), t('graph.logs.someNotDeleted'))
      if (viewingId && result.deleted.includes(viewingId)) setViewingId(null)
    } catch (err) {
      void alertError(toApiError(err, t('graph.logs.deleteFailed')).message, t('graph.logs.deleteFailedTitle'))
    } finally {
      setBusy(null)
      void refresh()
    }
  }

  const diskPath = projectDiskPath(projectId)

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <div className={styles.chips} role="group" aria-label={t('graph.logs.logGroup')}>
          <button type="button" aria-pressed={group === 'all'}
            className={`chip chipClickable ${group === 'all' ? 'chipSelected' : ''}`} onClick={() => setGroup('all')}>
            {t('graph.logs.all')} <span className={styles.chipCount}>{entries.length}</span>
          </button>
          {LOG_GROUPS.map((g) => (
            <button key={g} type="button" aria-pressed={group === g}
              className={`chip chipClickable ${group === g ? 'chipSelected' : ''}`} onClick={() => setGroup(g)}>
              {logGroupLabel(g, t)} <span className={styles.chipCount}>{groupCounts.get(g) ?? 0}</span>
            </button>
          ))}
        </div>

        <div className={styles.filters}>
          <div className={`searchInput ${styles.search}`}>
            <input
              type="search"
              className="searchInputField"
              placeholder={t('graph.logs.searchLogs')}
              aria-label={t('graph.logs.searchLogs')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="select" aria-label={t('graph.logs.started')} value={timeWindow} onChange={(e) => setTimeWindow(e.target.value as TimeWindow)}>
            {TIME_WINDOWS.map((w) => <option key={w.value} value={w.value}>{logTimeWindowLabel(w.value, t)}</option>)}
          </select>
          <select className="select" aria-label={t('graph.logs.status')} value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="all">{t('graph.logs.anyStatus')}</option>
            {LOG_STATUSES.map((s) => <option key={s} value={s}>{logStatusLabel(s, t)}</option>)}
            <option value="unknown">{t('graph.logs.unknown')}</option>
          </select>
          {logs && (
            <span className={styles.usage} title={t('graph.logs.usageHint')}>
              {formatBytes(logs.usageBytes)} {t('graph.logs.onDisk')} · {t('graph.logs.entriesCount').replace('{count}', String(entries.length))}
            </span>
          )}
          <button type="button" className={styles.refresh} onClick={() => { void refresh() }}
            aria-label={t('graph.logs.refresh')} title={t('graph.logs.refresh')}>
            <RefreshCw size={13} />
          </button>
          <button type="button" className={styles.refresh} onClick={() => setSettingsOpen((open) => !open)}
            aria-label={t('graph.logs.loggingSettings')} title={t('graph.logs.settingsHint')} aria-expanded={settingsOpen}>
            <Settings size={13} />
          </button>
          <WikiInfoButton target="Logs" title={t('graph.logs.openWiki')} />
        </div>

        <div className={styles.disk}>
          <span>{t('graph.logs.onDisk')}:</span>
          <code className={styles.diskPath}>{diskPath}</code>
          <CopyButton text={diskPath} title={t('graph.logs.copyFolderPath')} />
        </div>
      </div>

      {logs && !logs.available && (
        <p className={styles.notice} role="status">
          {t('graph.logs.archiveUnavailable')}
        </p>
      )}
      {error && (
        <div className={styles.error} role="alert">
          <span>{error}</span>
          <button type="button" className={styles.retry} onClick={() => { void refresh() }}>{t('graph.logs.retry')}</button>
        </div>
      )}

      {loading ? (
        <div className={styles.placeholder}>{t('graph.logs.loading')}</div>
      ) : !logs ? null : entries.length === 0 ? (
        <div className={styles.emptyState}>
          <ScrollText size={28} />
          <p className={styles.emptyTitle}>{t('graph.logs.noLogs')}</p>
          <p className={styles.emptyText}>
            {t('graph.logs.emptyDescription')}
          </p>
        </div>
      ) : (
        <div className={styles.split}>
          <div className={styles.tablePane}>
            <LogsTable
              projectId={projectId}
              entries={filtered}
              viewingId={viewing?.id ?? null}
              busy={busy}
              onView={(e) => setViewingId((id) => (id === e.id ? null : e.id))}
              onDownload={(e) => { void download(e) }}
              onZip={(ids) => { void zip(ids) }}
              onDelete={(targets) => { void remove(targets) }}
            />
          </div>
          {viewing && (
            <div className={styles.viewerPane}>
              <LogViewer
                key={`${projectId}/${viewing.id}`}
                projectId={projectId}
                entry={viewing}
                onClose={() => setViewingId(null)}
                onDownload={(e, bundle) => { void download(e, bundle) }}
              />
            </div>
          )}
        </div>
      )}

      {settingsOpen && <LogsSettingsPanel projectId={projectId} onClose={() => setSettingsOpen(false)} />}
    </div>
  )
}
