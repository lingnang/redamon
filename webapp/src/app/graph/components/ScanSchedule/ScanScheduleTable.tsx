'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, Play, Pause, Trash2, CalendarClock, UserCheck } from 'lucide-react'
import { useAlertModal, useToast, WikiInfoButton } from '@/components/ui'
import { ScanQueuePanel, kindLabel } from './ScanQueuePanel'
import { usePaged, Pager } from './pagination'
import { scopeStartProblem } from '@/lib/scopeGroups'
import { fetchJson, toApiError } from '@/lib/apiError'
import { useRefusal } from '@/hooks/useRefusal'
import { fetchProjectRow, useProjectRow } from '@/hooks/useProjectRow'
import styles from './ScanScheduleTable.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface Schedule {
  id: string
  label: string
  mode: 'once' | 'interval' | 'cron'
  runAt: string | null
  intervalMinutes: number | null
  cronExpr: string | null
  scanMode: 'new' | 'overwrite'
  enabled: boolean
  nextRunAt: string | null
  lastRunAt: string | null
  /** Who created it (absent from an older server). */
  createdBy?: Person | null
  /**
   * Why the schedule stopped itself (step 5.5): `actor_no_access` when the person it runs as lost
   * access to the project, `ownership_transferred` when it was the old owner's and the project changed
   * owner (step 5.12). Only a confirmation turns it back on. Absent from an older server.
   */
  pausedReason?: string | null
}

/** A person the timeline names: who created a schedule or started a run. */
interface Person {
  name: string | null
  email: string
}

interface Job {
  id: string
  /** full_recon for a ScanJob row; the queue kind for a finished queued job. */
  kind: string
  trigger: 'manual' | 'scheduled'
  mode: 'new' | 'overwrite' | null
  status: string
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  nodeCount: number | null
  ramReason: string | null
  /** Finding sources a full_recon could not fully re-check (circuit breakers).
   *  null = unknown/complete, N>0 = partial. */
  degradedSources: number | null
  version: { seq: number; label: string } | null
  /** Who started it, where the run records it (absent from an older server). */
  startedBy?: Person | null
}

interface ScanScheduleTableProps {
  projectId: string | null
}

function fmt(iso: string | null): string {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
}

function personLabel(p: Person | null | undefined): string {
  return p ? p.name || p.email : '-'
}

function duration(job: Job, hourUnit: string, minuteUnit: string): string {
  if (!job.startedAt || !job.finishedAt) return '-'
  const ms = new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime()
  if (!Number.isFinite(ms) || ms < 0) return '-'
  const mins = Math.floor(ms / 60000)
  return mins >= 60 ? `${Math.floor(mins / 60)}${hourUnit} ${mins % 60}${minuteUnit}` : `${mins}${minuteUnit}`
}

// Both pauses wait for a confirmation, which makes the confirmer the schedule's actor (step 5.5): the
// person it ran as lost access, or the project changed owner and it was the old owner's (step 5.12).
const pausedForAccess = (s: Schedule) => s.pausedReason === 'actor_no_access' || s.pausedReason === 'ownership_transferred'

/**
 * The Scans tab: a project's whole scan lifecycle, in time order.
 *
 * Scheduled scans (what will run) -> Scan queue (what is running or waiting now)
 * -> Run history (what already ran). The history is the honest record of what
 * happened: a run that could not start shows up as `failed` or `deferred_ram`
 * with the reason, rather than silently not happening.
 */
export function ScanScheduleTable({ projectId }: ScanScheduleTableProps) {
  const { t } = useI18n()
  const { alertError, confirm, dangerConfirm } = useAlertModal()
  const describe = (s: Schedule) => s.mode === 'once' ? `${t('scans.onceAt')} ${fmt(s.runAt)}` : s.mode === 'interval' ? `${t('scans.every')} ${s.intervalMinutes} ${t('scans.minutes')}` : t('scans.cronScheduleDescription').replace('{expression}', s.cronExpr ?? '')
  // A read share lists schedules and runs (recon:read) and changes none (step 4.11).
  const scheduleRefusal = useRefusal('recon:schedule', projectId)?.text ?? null
  const historyRefusal = useRefusal('scan:versions_delete', projectId)?.text ?? null
  const toast = useToast()
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  // Run-history multi-select (checkboxes on the left of the history table).
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [clearing, setClearing] = useState(false)
  // The paused-for-scope badge, from the project's saved scope (the shared row): computed live, not
  // from run history, since an MCP rescope or an RoE apply pauses schedules too, and fixing the list
  // must clear the badge at once.
  const queryClient = useQueryClient()
  const { data: projectRow } = useProjectRow(projectId)
  const scopeProblem = useMemo(
    () => (projectRow ? scopeStartProblem(projectRow as unknown as Parameters<typeof scopeStartProblem>[0]) : null),
    [projectRow],
  )

  // create form
  const [mode, setMode] = useState<Schedule['mode']>('interval')
  const [runAt, setRunAt] = useState('')
  const [intervalMinutes, setIntervalMinutes] = useState(1440)
  const [cronExpr, setCronExpr] = useState('0 3 * * *')
  const [scanMode, setScanMode] = useState<Schedule['scanMode']>('new')
  const [label, setLabel] = useState('')

  // Depends on `projectId` ONLY. The alert helpers are rebuilt by their provider
  // whenever an alert opens or closes, so depending on one here would re-run the
  // effect below on every alert - and reporting a load failure through an alert
  // would then re-trigger the load that failed, in a request storm.
  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setLoadError(null)
    // The row read again with the list, so the badge is checked live. Best-effort: the schedules
    // load does not wait on it, and a failed read keeps the row held.
    fetchProjectRow(queryClient, projectId).catch(() => {})
    try {
      const body = await fetchJson<{ schedules?: Schedule[]; jobs?: Job[] }>(
        `/api/projects/${projectId}/schedules`, undefined, t('scans.loadSchedulesFailed'),
      )
      setSchedules(body.schedules ?? [])
      setJobs(body.jobs ?? [])
      // Drop any selection that no longer maps to a visible row.
      setSelected(new Set())
    } catch (err) {
      setLoadError(toApiError(err, t('scans.loadSchedulesFailed')).message)
    } finally {
      setLoading(false)
    }
  }, [projectId, queryClient, t])

  useEffect(() => { load() }, [load])

  const create = async () => {
    if (!projectId) return
    setCreating(true)
    try {
      await fetchJson(`/api/projects/${projectId}/schedules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          label,
          scanMode,
          ...(mode === 'once' ? { runAt: runAt ? new Date(runAt).toISOString() : null } : {}),
          ...(mode === 'interval' ? { intervalMinutes: Number(intervalMinutes) } : {}),
          ...(mode === 'cron' ? { cronExpr } : {}),
        }),
      }, t('scans.createScheduleFailed'))
      toast.info(t('scans.scheduleCreated'))
      setLabel('')
      load()
    } catch (err) {
      alertError(toApiError(err, t('scans.createScheduleFailed')).message, t('scans.scheduleNotCreated'))
    } finally {
      setCreating(false)
    }
  }

  const patch = async (s: Schedule, data: Record<string, unknown>) => {
    if (!projectId) return
    setBusyId(s.id)
    try {
      await fetchJson(`/api/projects/${projectId}/schedules/${s.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }, t('scans.updateScheduleFailed'))
      load()
    } catch (err) {
      alertError(toApiError(err, t('scans.updateScheduleFailed')).message, t('scans.schedule'))
    } finally {
      setBusyId(null)
    }
  }

  // A schedule paused because its actor lost access is taken over, never re-enabled as that person
  // (D-13): the confirmation makes the person confirming its actor.
  const confirmSchedule = async (s: Schedule) => {
    if (!projectId) return
    const why = s.pausedReason === 'ownership_transferred'
      ? t('scans.schedulePausedOwnerChanged').replace('{person}', personLabel(s.createdBy))
      : t('scans.schedulePausedNoAccess').replace('{person}', personLabel(s.createdBy))
    const yes = await confirm(
      t('scans.confirmScheduleTakeover').replace('{schedule}', describe(s)).replace('{why}', why),
      t('scans.confirmSchedule'),
    )
    if (!yes) return
    setBusyId(s.id)
    try {
      await fetchJson(`/api/projects/${projectId}/schedules/${s.id}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }, t('scans.confirmScheduleFailed'))
      toast.info(t('scans.scheduleConfirmed'))
      load()
    } catch (err) {
      alertError(toApiError(err, t('scans.confirmScheduleFailed')).message, t('scans.schedule'))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (s: Schedule) => {
    if (!projectId) return
    const confirmed = await dangerConfirm(
      t('scans.deleteScheduleConfirm').replace('{schedule}', describe(s)),
      t('scans.deleteSchedule')
    )
    if (!confirmed) return
    setBusyId(s.id)
    try {
      await fetchJson(`/api/projects/${projectId}/schedules/${s.id}`, { method: 'DELETE' }, t('scans.deleteScheduleFailed'))
      toast.info(t('scans.scheduleDeleted'))
      load()
    } catch (err) {
      alertError(toApiError(err, t('scans.deleteScheduleFailed')).message, t('scans.schedule'))
    } finally {
      setBusyId(null)
    }
  }

  const toggleJob = (jobId: string) =>
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(jobId)) next.delete(jobId)
      else next.add(jobId)
      return next
    })

  const allSelected = jobs.length > 0 && selected.size === jobs.length
  const toggleAll = () =>
    setSelected(allSelected ? new Set() : new Set(jobs.map(j => j.id)))

  // Each table shows at most 30 rows (fixed) and pages through the rest.
  const schedPage = usePaged(schedules)
  const historyPage = usePaged(jobs)

  const deleteSelected = async () => {
    if (!projectId || selected.size === 0) return
    const n = selected.size
    const confirmed = await dangerConfirm(
      t('scans.deleteRunHistoryConfirm').replace('{count}', String(n)),
      t('scans.deleteRunHistory')
    )
    if (!confirmed) return
    setClearing(true)
    try {
      const body = await fetchJson<{ deleted?: number }>(`/api/projects/${projectId}/schedules/history`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selected) }),
      }, t('scans.clearRunHistoryFailed'))
      const deleted = body.deleted ?? n
      toast.info(t(deleted === 1 ? 'scans.runHistoryDeletedOne' : 'scans.runHistoryDeleted').replace('{count}', String(deleted)))
      load()
    } catch (err) {
      alertError(toApiError(err, t('scans.clearRunHistoryFailed')).message, t('scans.runHistory'))
    } finally {
      setClearing(false)
    }
  }

  return (
    <div className={styles.wrap}>
      <section className={styles.section}>
        <h3 className={styles.heading}>
          <CalendarClock size={14} /> {t('scans.scheduledScans')}
          <WikiInfoButton target="ScanSchedule" title={t('scans.scansWiki')} />
          {loading && <Loader2 size={12} className={styles.spinner} />}
        </h3>

        {loadError && <div className={styles.loadError}>{loadError}</div>}

        {/* Schedules run full recon ONLY: the schedule runner calls startFullScan
            and enqueues kind 'full_recon'. C-11: queue-origin jobs never appear in
            this schedule-keyed table; they are in the Scan queue section below. */}
        <p className={styles.hint}>
          {t('scans.scheduleFullDescription')}
        </p>

        <div className={styles.form}>
          <label className={styles.field}>
            {t('scans.when')}
            <select className={styles.input} value={mode} onChange={e => setMode(e.target.value as Schedule['mode'])}>
              <option value="once">{t('scans.once')}</option>
              <option value="interval">{t('scans.everyNMinutes')}</option>
              <option value="cron">{t('scans.cronExpression')}</option>
            </select>
          </label>
          {mode === 'once' && (
            <label className={styles.field}>
              {t('scans.dateTimeLocal')}
              <input className={styles.input} type="datetime-local" value={runAt} onChange={e => setRunAt(e.target.value)} />
            </label>
          )}
          {mode === 'interval' && (
            <label className={styles.field}>
              {t('scans.minutes')}
              <input
                className={styles.input}
                type="number"
                min={15}
                value={intervalMinutes}
                onChange={e => setIntervalMinutes(Number(e.target.value))}
              />
            </label>
          )}
          {mode === 'cron' && (
            <label className={styles.field}>
              {t('scans.expressionUtc')}
              <input className={styles.input} value={cronExpr} onChange={e => setCronExpr(e.target.value)} placeholder="0 3 * * *" />
            </label>
          )}
          <label className={styles.field}>
            {t('scans.previousGraph')}
            <select className={styles.input} value={scanMode} onChange={e => setScanMode(e.target.value as Schedule['scanMode'])}>
              <option value="new">{t('scans.keepNewVersion')}</option>
              <option value="overwrite">{t('scans.overwriteDiscard')}</option>
            </select>
          </label>
          <label className={styles.field}>
            {t('scans.label')}
            <input className={styles.input} value={label} maxLength={120} onChange={e => setLabel(e.target.value)} placeholder={t('scans.optional')} />
          </label>
          <button className={styles.createBtn} onClick={create} disabled={creating || !projectId || !!scheduleRefusal}
            title={scheduleRefusal ?? undefined}>
            {creating ? <Loader2 size={13} className={styles.spinner} /> : <Plus size={13} />}
            <span>{t('scans.addSchedule')}</span>
          </button>
        </div>

        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t('scans.label')}</th><th>{t('scans.schedule')}</th><th>{t('scans.previousGraph')}</th>
              <th>{t('scans.nextRun')}</th><th>{t('scans.lastRun')}</th><th>{t('scans.createdBy')}</th><th>{t('scans.state')}</th><th>{t('scans.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {schedules.length === 0 && (
              <tr><td colSpan={8} className={styles.empty}>{t('scans.noScheduledScans')}</td></tr>
            )}
            {schedPage.slice.map(s => (
              <tr key={s.id}>
                <td>{s.label || '-'}</td>
                <td>{describe(s)}</td>
                <td>{s.scanMode === 'new' ? t('scans.keepAsVersion') : t('scans.overwrite')}</td>
                <td className={styles.muted}>{s.enabled ? fmt(s.nextRunAt) : '-'}</td>
                <td className={styles.muted}>{fmt(s.lastRunAt)}</td>
                <td className={styles.muted} title={s.createdBy?.email}>{personLabel(s.createdBy)}</td>
                <td>
                  <span className={s.enabled ? styles.badgeOn : styles.badgeOff}>
                    {s.enabled ? t('scans.enabled') : t('scans.disabled')}
                  </span>
                  {pausedForAccess(s) && (
                    <span className={styles.accessBadge}>
                      {s.pausedReason === 'ownership_transferred'
                        ? <>{t('scans.pausedOwnerTransferred').replace('{person}', personLabel(s.createdBy))}</>
                        : <>{t('scans.pausedActorNoAccess').replace('{person}', personLabel(s.createdBy))}</>}
                    </span>
                  )}
                  {scopeProblem && (
                    <span className={styles.scopeBadge} title={scopeProblem.message}>
                      {s.enabled ? t('scans.nextRunRefused') : t('scans.paused')}{t('scans.scopeStatusSeparator')}{t('scans.savedScopeInvalid')}
                      {scopeProblem.invalid.length > 0 && ` (${scopeProblem.invalid.map(i => i.entry).join(', ')})`}
                      {t('scans.scopeActionsSeparator')}{t('scans.editTargetList')}{s.enabled ? '' : ` ${t('scans.andReenable')}`}
                    </span>
                  )}
                </td>
                <td className={styles.actions}>
                  {pausedForAccess(s) && !s.enabled ? (
                    <button
                      className={styles.iconBtn}
                      disabled={busyId === s.id || !!scopeProblem || !!scheduleRefusal}
                      onClick={() => confirmSchedule(s)}
                      title={scheduleRefusal ?? (scopeProblem ? t('scans.fixTargetListFirst') : t('scans.confirmRunAsYou'))}
                      aria-label={t('scans.confirmSchedule')}
                    >
                      <UserCheck size={13} />
                    </button>
                  ) : (
                    <button
                      className={styles.iconBtn}
                      disabled={busyId === s.id || (!s.enabled && !!scopeProblem) || !!scheduleRefusal}
                      onClick={() => patch(s, { enabled: !s.enabled })}
                      title={scheduleRefusal ? scheduleRefusal : s.enabled ? t('scans.disable') : scopeProblem ? t('scans.fixTargetListFirst') : t('scans.enable')}
                    >
                      {s.enabled ? <Pause size={13} /> : <Play size={13} />}
                    </button>
                  )}
                  <button
                    className={`${styles.iconBtn} ${styles.dangerBtn}`}
                    disabled={busyId === s.id || !!scheduleRefusal}
                    onClick={() => remove(s)}
                    title={scheduleRefusal ?? t('scans.deleteSchedule')}
                  >
                    <Trash2 size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager page={schedPage.page} pageCount={schedPage.pageCount} total={schedPage.total} onPage={schedPage.setPage} />
      </section>

      {/* Between the schedules that produce work and the history of work that
          finished: what is running or waiting right now. */}
      <ScanQueuePanel projectId={projectId} />

      <section className={styles.section}>
        <div className={styles.historyHead}>
          <h3 className={styles.heading}>{t('scans.runHistory')}</h3>
          {selected.size > 0 && (
            <button className={styles.clearBtn} onClick={deleteSelected} disabled={clearing || !!historyRefusal}
              title={historyRefusal ?? undefined}>
              {clearing ? <Loader2 size={13} className={styles.spinner} /> : <Trash2 size={13} />}
              <span>{t('scans.deleteSelected')} ({selected.size})</span>
            </button>
          )}
        </div>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.checkCol}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  disabled={jobs.length === 0}
                  aria-label={t('scans.selectAllRuns')}
                  title={t('scans.selectAll')}
                />
              </th>
              <th>{t('scans.type')}</th><th>{t('scans.trigger')}</th><th>{t('scans.mode')}</th><th>{t('scans.status')}</th><th>{t('scans.version')}</th>
              <th>{t('scans.started')}</th><th>{t('scans.startedBy')}</th><th>{t('scans.duration')}</th><th className={styles.num}>{t('scans.nodes')}</th><th>{t('scans.reason')}</th>
            </tr>
          </thead>
          <tbody>
            {jobs.length === 0 && (
              <tr><td colSpan={11} className={styles.empty}>{t('scans.noScansRecorded')}</td></tr>
            )}
            {historyPage.slice.map(j => (
              <tr key={j.id} className={selected.has(j.id) ? styles.rowSelected : undefined}>
                <td className={styles.checkCol}>
                  <input
                    type="checkbox"
                    checked={selected.has(j.id)}
                    onChange={() => toggleJob(j.id)}
                    aria-label={`${t('scans.selectRun')} ${j.version ? `v${j.version.seq}` : j.id}`}
                  />
                </td>
                <td>{kindLabel(j.kind, t)}</td>
                <td>{j.trigger === 'manual' ? t('scans.manual') : t('scans.scheduled')}</td>
                <td>{j.mode === 'new' ? t('scans.newVersion') : j.mode === 'overwrite' ? t('scans.overwrite') : '-'}</td>
                <td>
                  <span className={
                    j.status === 'completed' ? styles.statusOk
                    : j.status === 'running' ? styles.statusRunning
                    : j.status === 'deferred_ram' ? styles.statusDeferred
                    : styles.statusBad
                  }>
                    {j.status === 'completed' ? t('scans.completed') : j.status === 'running' ? t('scans.running') : j.status === 'deferred_ram' ? t('scans.deferredResources') : j.status === 'failed' ? t('scans.failed') : j.status}
                  </span>
                  {typeof j.degradedSources === 'number' && j.degradedSources > 0 && (
                    <span className={styles.partialBadge}
                      title={t('scans.partialSourceRecheck')}>
                      {t('scans.partial')} — {j.degradedSources} {t('scans.sourcesSkipped')}
                    </span>
                  )}
                </td>
                <td className={styles.muted}>{j.version ? `v${j.version.seq}` : '-'}</td>
                <td className={styles.muted}>{fmt(j.startedAt ?? j.createdAt)}</td>
                <td className={styles.muted} title={j.startedBy?.email}>{personLabel(j.startedBy)}</td>
                <td className={styles.muted}>{duration(j, t('scans.hoursShort'), t('scans.minutesShort'))}</td>
                <td className={styles.num}>{j.nodeCount ?? '-'}</td>
                <td className={styles.muted}>{j.ramReason ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pager page={historyPage.page} pageCount={historyPage.pageCount} total={historyPage.total} onPage={historyPage.setPage} />
      </section>
    </div>
  )
}

export default ScanScheduleTable
