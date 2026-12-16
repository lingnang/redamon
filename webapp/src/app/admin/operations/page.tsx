'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useAlertModal } from '@/components/ui'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { fetchJson, toApiError } from '@/lib/apiError'
import { scanKindText } from '@/components/settings/api-usage/format'
import type {
  OperationsView, OpsAgentRun, OpsPerson, OpsProject, OpsSandbox, OpsScan, OpsShell, OpsTriageRun, SourceState,
} from '@/lib/authz/adminOperations'
import { partialAnswerLine } from '@/lib/sandbox/contract'
import { reversePortCell } from '@/lib/sandbox/reversePort'
import { sandboxStopSummary } from '@/app/graph/components/GraphToolbar/emergencyStopScope'
import { useConsoleSections } from '../AdminConsole'
import { whenLabel } from '../shares/shareWords'
import { ConsoleHeader } from '../ConsoleHeader'
import { SECTION_ICONS } from '../consoleIcons'
import consoleStyles from '../admin.module.css'
import pageStyles from '@/app/settings/users/page.module.css'
import overviewStyles from '../projects/overview.module.css'
import styles from './operations.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * How often a visible view reads the instance again. Each read asks the agent, the orchestrator and
 * the sandbox gateway (up to 8 s each) and about ten queries (ADM-1), so a hidden tab reads nothing
 * and reads at once when shown again, if its data is this old.
 */
const REFRESH_MS = 30_000

type View =
  | { kind: 'loading' }
  | { kind: 'denied'; permission: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: OperationsView }

function SourceDown({ state, what }: { state: SourceState; what: string }) {
  const { t } = useI18n()
  if (state.ok) return null
  return (
    <p className={styles.sourceDown} role="status">
      {what}: {({ agent_unreachable: t('admin.agentNoAnswer'), agent_timeout: t('admin.agentTimeout'), agent_not_ready: t('admin.agentNotReady'), agent_refused: t('admin.agentRefused'), agent_route_missing: t('admin.agentRouteMissing'), agent_error: t('admin.agentError'), orchestrator_unreachable: t('admin.orchestratorNoAnswer'), orchestrator_timeout: t('admin.orchestratorTimeout'), orchestrator_error: t('admin.orchestratorError') } as Record<string, string>)[state.code] ?? t('admin.serviceNoAnswer')} (<code>{state.code}</code>).
    </p>
  )
}

function Person({ person, linkUsers, fallback }: { person: OpsPerson | null; linkUsers: boolean; fallback?: string }) {
  const { t } = useI18n()
  if (!person) return <span className={overviewStyles.muted}>{fallback ?? t('admin.dash')}</span>
  const label = person.name || `${t('admin.account')} ${person.id}`
  return linkUsers
    ? <Link href={`/admin/users/${encodeURIComponent(person.id)}`} className={overviewStyles.nameLink}>{label}</Link>
    : <span>{label}</span>
}

function projectName(project: OpsProject | null, noProject: string, deletedProject: string): string {
  if (!project) return noProject
  return project.name ?? `${deletedProject} (${project.id})`
}

function ProjectCells({ project, linkUsers }: { project: OpsProject | null; linkUsers: boolean }) {
  const { t } = useI18n()
  return (
    <>
      <td className={pageStyles.td}>{project?.name ?? <span className={overviewStyles.muted}>{projectName(project, t('admin.noProjectKnown'), t('admin.deletedProject'))}</span>}</td>
      <td className={pageStyles.td}><Person person={project?.owner ?? null} linkUsers={linkUsers} /></td>
    </>
  )
}

/** The person a row acts as, and the administrator behind it when one acted as them. */
function ActorCell({ actor, realActor, linkUsers, fallback }: {
  actor: OpsPerson | null; realActor?: OpsPerson | null; linkUsers: boolean; fallback?: string
}) {
  const { t } = useI18n()
  return (
    <td className={pageStyles.td}>
      <span className={pageStyles.cellStack}>
        <Person person={actor} linkUsers={linkUsers} fallback={fallback} />
        {realActor && <span className={pageStyles.email}>{t('admin.startedBy')} <Person person={realActor} linkUsers={linkUsers} /> {t('admin.actingAsThem')}</span>}
      </span>
    </td>
  )
}

function When({ iso }: { iso: string | null }) {
  return iso ? <time dateTime={iso}>{whenLabel(iso, '-')}</time> : <span className={overviewStyles.muted}>-</span>
}

function Section({ id, title, count, children }: { id: string; title: string; count?: number; children: ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}{count !== undefined && <span className={styles.count}> ({count})</span>}
      </h2>
      <div className={styles.sectionBody}>{children}</div>
    </section>
  )
}

function Table({ label, head, children }: { label: string; head: string[]; children: ReactNode }) {
  return (
    <div className={overviewStyles.tableWrap}>
      <table className={pageStyles.table} aria-label={label}>
        <thead>
          <tr>{head.map((h) => <th key={h} scope="col" className={pageStyles.th}>{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function scanKind(s: OpsScan): string {
  return s.detail ? `${scanKindText(s.kind)} · ${s.detail}` : scanKindText(s.kind)
}

function personLabel(person: OpsPerson, accountLabel: string): string {
  return person.name || `${accountLabel} ${person.id}`
}

/**
 * The admin console's Operations section (step 6.5; GV-06, GV-18): the agent runs, scans, queued scans,
 * triage runs and shell sessions of every user, each with its project's owner and its actor, read again
 * every 30 seconds while the tab is visible. Whoever may stop runs (platform:emergency_stop, the server's `actions.stopRuns`)
 * gets the global emergency stop and a stop per running agent run, each behind the app's danger
 * confirmation; their routes decide again. A source that does not answer is named and the rest still
 * show; a failed refresh keeps the last data with a notice. The console shows the denied state to
 * anyone without platform:operations before this page renders. The running Kali sandboxes (group 1)
 * are listed with a Stop per person for the same holders; shells name the sandbox they run in.
 */
export default function AdminOperationsPage() {
  const { t } = useI18n()
  const sandboxStates: Record<OpsSandbox['state'], string> = { starting: t('admin.starting'), running: t('admin.running'), draining: t('admin.draining'), stopping: t('admin.stopping') }
  const sandboxViews: Record<OpsSandbox['view'], string> = { own: t('admin.ownWork'), act_as: t('admin.adminActingAsThem') }
  const alerts = useAlertModal()
  const sections = useConsoleSections()
  const linkUsers = sections.some((s) => s.id === 'users')
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [refreshError, setRefreshError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState('')
  const [stopping, setStopping] = useState<string | null>(null)
  const inFlight = useRef(false)
  const hasData = useRef(false)
  const lastReadAt = useRef(0)

  const load = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    lastReadAt.current = Date.now()
    setRefreshing(true)
    try {
      const data = await fetchJson<OperationsView>('/api/admin/operations', { cache: 'no-store' }, t('admin.loadOperationsFailed'))
      hasData.current = true
      setView({ kind: 'ready', data })
      setRefreshError('')
    } catch (err) {
      const error = toApiError(err, t('admin.loadOperationsFailed'))
      const permission = forbiddenPermission(error)
      if (permission) {
        hasData.current = false
        setView({ kind: 'denied', permission })
      } else if (hasData.current) {
        setRefreshError(error.message)
      } else {
        setView({ kind: 'error', message: error.message })
      }
    } finally {
      inFlight.current = false
      setRefreshing(false)
    }
  }, [t])

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null
    const stop = () => {
      if (timer !== null) clearInterval(timer)
      timer = null
    }
    const start = () => {
      if (timer === null) timer = setInterval(() => { void load() }, REFRESH_MS)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        stop()
        return
      }
      if (Date.now() - lastReadAt.current >= REFRESH_MS) void load()
      start()
    }
    // The first read happens even in a background tab: the page has nothing to show without it.
    void load()
    if (document.visibilityState !== 'hidden') start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [load])

  async function stopAll() {
    const confirmed = await alerts.dangerConfirm(
      t('admin.stopAllConfirm'),
      t('admin.stopAllAgentRuns'),
      { confirmLabel: t('admin.stopEveryRun') },
    )
    if (!confirmed) return
    setStopping('all')
    try {
      const answer = await fetchJson<{ scope: 'all' | 'own'; stopped: number; sandboxes?: unknown }>(
        '/api/agent/emergency-stop-all', { method: 'POST' }, t('admin.emergencyStopFailed'))
      const { scope, stopped } = answer
      const runs = `${stopped} agent run${stopped === 1 ? '' : 's'}`
      const sandboxes = sandboxStopSummary(answer, scope)
      setNotice([scope === 'all'
        ? `${t('admin.emergencyStop')}: ${t('admin.stopped')} ${runs}.`
        : `${t('admin.cannotStopOthers')}: ${t('admin.stopped')} ${runs} ${t('admin.ofYourOwn')}.`,
      sandboxes?.ok ? sandboxes.text : null].filter(Boolean).join(' '))
      if (sandboxes && !sandboxes.ok) await alerts.alertError(`${sandboxes.text} ${t('admin.pressStopEveryRunAgain')}`, t('admin.kaliSandboxesNotStopped'))
    } catch (err) {
      const error = toApiError(err, t('admin.emergencyStopFailed'))
      // A failed agent call still names what happened to the sandboxes.
      const sandboxes = sandboxStopSummary(error.body, undefined)
      await alerts.alertError([error.message, sandboxes?.text].filter(Boolean).join(' '), t('admin.emergencyStopFailed'))
    } finally {
      setStopping(null)
      void load()
    }
  }

  async function stopSandbox(box: OpsSandbox) {
    const who = personLabel(box.person, t('admin.account'))
    const confirmed = await alerts.dangerConfirm(
      `${who}'s Kali sandbox stops now, both its own and any acting-as one: its shells, sessions and tunnels end, and files outside its project folders are lost.`,
      t('admin.stopKaliSandbox'),
      { confirmLabel: t('admin.stopSandbox') },
    )
    if (!confirmed) return
    setStopping(`sandbox:${box.key}`)
    try {
      const { stopped } = await fetchJson<{ stopped: number }>('/api/admin/operations/sandboxes/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: box.person.id }),
      }, t('admin.stopSandboxFailed'))
      setNotice((stopped > 0 ? t('admin.stoppedSandboxFor') : t('admin.sandboxAlreadyStoppedFor')).replace('{who}', who))
    } catch (err) {
      await alerts.alertError(toApiError(err, t('admin.stopSandboxFailed')).message, t('admin.stopSandboxFailed'))
    } finally {
      setStopping(null)
      void load()
    }
  }

  async function stopRun(run: OpsAgentRun) {
    const who = run.actor.name || `account ${run.actor.id}`
    const where = projectName(run.project, t('admin.noProjectKnown'), t('admin.deletedProject'))
    const confirmed = await alerts.dangerConfirm(
      `${who}'s agent run in ${where} stops now, with the tool calls it has in flight. The conversation is kept.`,
      t('admin.stopAgentRun'),
      { confirmLabel: t('admin.stopRun') },
    )
    if (!confirmed) return
    setStopping(run.key)
    try {
      const { stopped } = await fetchJson<{ stopped: boolean }>('/api/admin/operations/agent-runs/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: run.actor.id, projectId: run.project.id, sessionId: run.sessionId }),
      }, t('admin.stopAgentRunFailed'))
      setNotice((stopped ? t('admin.stoppedAgentRunFor') : t('admin.runAlreadyEnded')).replace('{who}', who).replace('{where}', where))
    } catch (err) {
      await alerts.alertError(toApiError(err, t('admin.stopAgentRunFailed')).message, t('admin.stopRunFailed'))
    } finally {
      setStopping(null)
      void load()
    }
  }

  const data = view.kind === 'ready' ? view.data : null

  return (
    <div className={consoleStyles.page}>
      <ConsoleHeader
        icon={SECTION_ICONS.operations}
        title={t('admin.operationsTitle')}
        lead={t('admin.operationsLead')}
        actions={
          <>
            {data && (
              <p className={styles.updated} aria-live="polite">{t('admin.updated')} <time dateTime={data.generatedAt}>{whenLabel(data.generatedAt, '')}</time></p>
            )}
            {data?.actions.stopRuns && (
              <button
                type="button"
                className={`${pageStyles.actionButton} ${pageStyles.deleteButton}`}
                onClick={() => void stopAll()}
                disabled={stopping !== null}
              >
                {stopping === 'all' ? t('admin.stopping') : t('admin.stopAllAgentRuns')}
              </button>
            )}
            <button type="button" className={pageStyles.actionButton} onClick={() => void load()} disabled={refreshing}>
              {refreshing ? t('admin.refreshing') : t('admin.refreshNow')}
            </button>
          </>
        }
      />
      {refreshError && (
        <p className={styles.refreshError} role="alert">{t('admin.refreshFailed')}: {refreshError}。{t('admin.lastSuccessfulRead') }</p>
      )}
      {notice && <p className={overviewStyles.notice} role="status">{notice}</p>}

      {view.kind === 'loading' && <p className={consoleStyles.state} role="status">{t('admin.loadingOperations')}</p>}
      {view.kind === 'denied' && <ForbiddenNotice permission={view.permission} />}
      {view.kind === 'error' && (
        <div className={pageStyles.errorState}>
          <div className={pageStyles.error} role="alert">{view.message}</div>
          <button type="button" className={pageStyles.actionButton} onClick={() => void load()}>{t('admin.retry')}</button>
        </div>
      )}

      {data && (
        <>
          <Section id="ops-agent-runs" title={t('admin.agentRuns')} count={data.agentRuns.runs.filter((r) => r.running).length}>
            <SourceDown state={data.agentRuns.state} what={t('admin.agentRunsUnavailable')} />
            {data.agentRuns.state.ok && (data.agentRuns.runs.length === 0 ? (
              <p className={consoleStyles.state}>{t('admin.noAgentRuns')}</p>
            ) : (
              <Table label={t('admin.agentRuns')} head={[t('admin.project'), t('admin.owner'), t('admin.runBy'), t('admin.state'), t('admin.actions')]}>
                {data.agentRuns.runs.map((run) => (
                  <tr key={run.key} className={pageStyles.tr}>
                    <ProjectCells project={run.project} linkUsers={linkUsers} />
                    <ActorCell actor={run.actor} realActor={run.realActor} linkUsers={linkUsers} />
                    <td className={pageStyles.td}>
                      <span className={pageStyles.cellStack}>
                        <span>{run.running ? t('admin.running') : t('admin.idle')}</span>
                        <span className={pageStyles.email}>{run.connected ? t('admin.tabOpen') : t('admin.noTabOpen')}</span>
                      </span>
                    </td>
                    <td className={pageStyles.td}>
                      {data.actions.stopRuns && run.running && (
                        <button
                          type="button"
                          className={`${pageStyles.actionButton} ${pageStyles.deleteButton}`}
                          aria-label={`Stop ${run.actor.name || run.actor.id}'s agent run in ${projectName(run.project, t('admin.noProjectKnown'), t('admin.deletedProject'))}`}
                          onClick={() => void stopRun(run)}
                          disabled={stopping !== null}
                        >
                          {stopping === run.key ? t('admin.stopping') : t('admin.stop')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            ))}
          </Section>

          <Section id="ops-scans" title={t('admin.scansRunning')} count={data.scans.running.length}>
            <SourceDown state={data.scans.orchestrator} what={t('admin.databaseScansOnly')} />
            {data.scans.running.length === 0 ? (
              <p className={consoleStyles.state}>{t('admin.noScansRunning')}</p>
            ) : (
              <Table label={t('admin.scansRunning')} head={[t('admin.scan'), t('admin.project'), t('admin.owner'), t('admin.runAs'), t('admin.status'), t('admin.started')]}>
                {data.scans.running.map((s) => (
                  <tr key={s.key} className={pageStyles.tr}>
                    <td className={pageStyles.td}>{scanKind(s)}</td>
                    <ProjectCells project={s.project} linkUsers={linkUsers} />
                    <ActorCell actor={s.actor} linkUsers={linkUsers} fallback={t('admin.noPersonScheduleSystem')} />
                    <td className={pageStyles.td}>{s.status}</td>
                    <td className={pageStyles.td}><When iso={s.startedAt} /></td>
                  </tr>
                ))}
              </Table>
            )}
          </Section>

          <Section id="ops-queued" title={t('admin.queuedScans')} count={data.scans.queuedTotal}>
            {data.scans.queued.length === 0 ? (
              <p className={consoleStyles.state}>{t('admin.noScansQueued')}</p>
            ) : (
              <>
                {data.scans.queuedTotal > data.scans.queued.length && (
                  <p className={overviewStyles.count}>{t('admin.showingQueuedScans').replace('{shown}', String(data.scans.queued.length)).replace('{total}', String(data.scans.queuedTotal))}</p>
                )}
                <Table label={t('admin.queuedScans')} head={[t('admin.scan'), t('admin.project'), t('admin.owner'), t('admin.runAs'), t('admin.status'), t('admin.queued')]}>
                  {data.scans.queued.map((s) => (
                    <tr key={s.key} className={pageStyles.tr}>
                      <td className={pageStyles.td}>{scanKind(s)}</td>
                      <ProjectCells project={s.project} linkUsers={linkUsers} />
                      <ActorCell actor={s.actor} linkUsers={linkUsers} fallback={t('admin.noPersonScheduleSystem')} />
                      <td className={pageStyles.td}>
                        <span className={pageStyles.cellStack}>
                          <span>{s.status === 'needs_review' ? t('admin.needsReview') : t('admin.queued')}</span>
                          {s.blockedReason && <span className={pageStyles.email}>{s.blockedReason}</span>}
                        </span>
                      </td>
                      <td className={pageStyles.td}><When iso={s.enqueuedAt} /></td>
                    </tr>
                  ))}
                </Table>
              </>
            )}
          </Section>

          <Section id="ops-triage" title={t('admin.triageRuns')} count={data.triageRuns.length}>
            {data.triageRuns.length === 0 ? (
              <p className={consoleStyles.state}>{t('admin.noTriageRuns')}</p>
            ) : (
              <Table label={t('admin.triageRuns')} head={[t('admin.project'), t('admin.owner'), t('admin.runBy'), t('admin.startedFrom'), t('admin.progress'), t('admin.started')]}>
                {data.triageRuns.map((r: OpsTriageRun) => (
                  <tr key={r.id} className={pageStyles.tr}>
                    <ProjectCells project={r.project} linkUsers={linkUsers} />
                    <ActorCell actor={r.actor} realActor={r.realActor} linkUsers={linkUsers} />
                    <td className={pageStyles.td}>{r.trigger === 'mcp' ? t('admin.mcpClient') : t('admin.app')}</td>
                    <td className={pageStyles.td}>{r.status === 'publishing' ? t('admin.publishing') : `${r.phase || t('admin.running')} · ${r.progress}%`}</td>
                    <td className={pageStyles.td}><When iso={r.startedAt} /></td>
                  </tr>
                ))}
              </Table>
            )}
          </Section>

          <Section id="ops-shells" title={t('admin.shellSessions')} count={data.shells.sessions.length}>
            <SourceDown state={data.shells.state} what={t('admin.shellSessionsUnavailable')} />
            {data.shells.state.ok && data.shells.unavailable > 0 && (
              <p className={styles.sourceDown} role="status">{partialAnswerLine(data.shells.unavailable)}</p>
            )}
            {data.shells.state.ok && (data.shells.sessions.length === 0 ? (
              <p className={consoleStyles.state}>{t('admin.noShellSessions')}</p>
            ) : (
              <Table label={t('admin.shellSessions')} head={[t('admin.session'), t('admin.project'), t('admin.owner'), t('admin.person')]}>
                {data.shells.sessions.map((s: OpsShell) => (
                  <tr key={s.key} className={pageStyles.tr}>
                    <td className={pageStyles.td}>{s.kind === 'listener' ? t('admin.listener') : t('admin.session')} {s.id} · {s.type}{s.sandbox && ` · ${t('admin.sandbox')} ${s.sandbox}`}</td>
                    <ProjectCells project={s.project} linkUsers={linkUsers} />
                    <td className={pageStyles.td}><Person person={s.person} linkUsers={linkUsers} /></td>
                  </tr>
                ))}
              </Table>
            ))}
            {data.shells.state.ok && data.shells.jobs > 0 && (
              <p className={overviewStyles.count}>{data.shells.jobs} background job{data.shells.jobs === 1 ? '' : 's'} (handlers) running in the Kali sandboxes&apos; Metasploit consoles.</p>
            )}
          </Section>

          <Section id="ops-sandboxes" title={t('admin.kaliSandboxes')} count={data.sandboxes.list.length}>
            <SourceDown state={data.sandboxes.state} what={t('admin.kaliSandboxesUnavailable')} />
            {data.sandboxes.state.ok && (data.sandboxes.list.length === 0 ? (
              <p className={consoleStyles.state}>{t('admin.noKaliSandboxes')}</p>
            ) : (
              <Table label={t('admin.kaliSandboxes')} head={[t('admin.person'), t('admin.worksAs'), t('admin.state'), t('admin.reversePort'), t('admin.started'), t('admin.lastUsed'), t('admin.stops'), t('admin.actions')]}>
                {data.sandboxes.list.map((box) => (
                  <tr key={box.key} className={pageStyles.tr}>
                    <td className={pageStyles.td}><Person person={box.person} linkUsers={linkUsers} /></td>
                    <td className={pageStyles.td}>{sandboxViews[box.view] ?? box.view}</td>
                    <td className={pageStyles.td}>{sandboxStates[box.state] ?? box.state}</td>
                    <td className={pageStyles.td} data-testid="ops-sandbox-port">{reversePortCell(box.reversePort) ?? <span className={overviewStyles.muted}>-</span>}</td>
                    <td className={pageStyles.td}><When iso={box.createdAt} /></td>
                    <td className={pageStyles.td}><When iso={box.lastUsed} /></td>
                    <td className={pageStyles.td}><When iso={box.stopAt} /></td>
                    <td className={pageStyles.td}>
                      {data.actions.stopRuns && (
                        <button
                          type="button"
                          className={`${pageStyles.actionButton} ${pageStyles.deleteButton}`}
                          aria-label={`Stop ${personLabel(box.person, t('admin.account'))}'s Kali sandbox`}
                          onClick={() => void stopSandbox(box)}
                          disabled={stopping !== null}
                        >
                          {stopping === `sandbox:${box.key}` ? t('admin.stopping') : t('admin.stop')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            ))}
          </Section>
        </>
      )}
    </div>
  )
}
