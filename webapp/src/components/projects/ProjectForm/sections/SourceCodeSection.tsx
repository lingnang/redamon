'use client'

/**
 * Project Settings > AI Agent > Source Code: the code white-box conversations read.
 *
 * Its own save path, not the form's Save button: attaching starts a job on the agent (copy or
 * download, index, brief) whose progress this panel polls. The code never reaches the browser; the
 * brief, written from the code, is shown on demand (it needs Raw data & files).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AlertTriangle, Check, ChevronDown, Code2, FileText, FolderOpen, Github, Info, Loader2, Paperclip, RefreshCw, Sparkles, Trash2,
} from 'lucide-react'
import type { Project } from '@prisma/client'
import { useAlertModal, WikiInfoButton } from '@/components/ui'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import { fetchJson, readApiError } from '@/lib/apiError'
import styles from '../ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

export interface SnapshotView {
  id: string
  status: string
  briefStatus: string
  commitSha: string
  manifestSha256: string
  label: string
  kind: string
  stats: { files?: number; routes?: number; leads?: number; deps?: number; frameworks?: string[]; truncated?: boolean } | null
  error: string
  briefModel: string
  createdAt: string
  pinnedBy: number
}

export interface SourceCodeStatus {
  enabled: boolean
  source: { kind: 'workspace' | 'github'; sourceRef: Record<string, string>; excludes: string[]; label: string } | null
  current: SnapshotView | null
  latest: SnapshotView | null
  older: SnapshotView[]
}

const IN_PROGRESS = new Set(['pending', 'materializing', 'indexing'])

/** The GitHub failures the person's own token can fix, by the code the agent's error carries
 *  (`GitHub: auth_failed`, `GitHub download: rate_limited`; agentic/code_intel/materialize.py). */
const GITHUB_TOKEN_FIXES: Record<string, string> = {
  auth_failed: 'GitHub refused your GitHub Access Token: it is expired, revoked, or cannot read this repository.',
  not_found: 'GitHub found no such repository. If the name is right, it is private and needs a GitHub Access Token that can read it.',
  rate_limited: "GitHub's hourly limit for requests without a token is used up. A GitHub Access Token lifts it.",
}

const GITHUB_TOKEN_FIX_KEYS: Record<string, MessageKey> = {
  auth_failed: 'projects.sourceCode.githubAuthFailed',
  not_found: 'projects.sourceCode.githubNotFound',
  rate_limited: 'projects.sourceCode.githubRateLimited',
}

export function githubTokenFix(error: string, translate?: (key: MessageKey) => string): string | null {
  const code = /^GitHub(?: download| archive)?: ([a-z_]+)/.exec((error ?? '').trim())?.[1]
  if (!code) return null
  const key = GITHUB_TOKEN_FIX_KEYS[code]
  return (translate && key ? translate(key) : GITHUB_TOKEN_FIXES[code]) || null
}

type Tone = 'success' | 'danger' | 'info' | 'muted'
const STATUS_TONE: Record<string, Tone> = {
  pending: 'info', materializing: 'info', indexing: 'info', ready: 'success', failed: 'danger',
}
const BRIEF_TONE: Record<string, Tone> = {
  none: 'muted', building: 'info', ready: 'success', failed: 'danger', loop_deferred: 'muted',
}

function snapshotStats(s: SnapshotView, t: (key: MessageKey) => string): string {
  const st = s.stats ?? {}
  const parts: string[] = []
  if (typeof st.files === 'number') parts.push(t('projects.sourceCode.filesCount').replace('{count}', String(st.files)))
  if (st.frameworks?.length) parts.push(st.frameworks.slice(0, 4).join(', '))
  if (typeof st.routes === 'number') parts.push(t('projects.sourceCode.routesCount').replace('{count}', String(st.routes)))
  return parts.join(' · ')
}

export const sha7 = (s: SnapshotView) => (s.commitSha || s.manifestSha256 || '').slice(0, 7)

const isWorking = (s: SnapshotView) => IN_PROGRESS.has(s.status) || s.briefStatus === 'building'

export function busy(status: SourceCodeStatus | null): boolean {
  return activeSnapshot(status) !== null
}

/** The snapshot a job is still working on, newest first. */
export function activeSnapshot(status: SourceCodeStatus | null): SnapshotView | null {
  if (!status) return null
  return [status.latest, status.current, ...status.older].find((s): s is SnapshotView => Boolean(s) && isWorking(s!)) ?? null
}

const STEPS: MessageKey[] = ['projects.sourceCode.stepQueued', 'projects.sourceCode.stepCopying', 'projects.sourceCode.stepIndexing', 'projects.sourceCode.stepBrief']
const STEP_TITLE: MessageKey[] = ['projects.sourceCode.titleQueued', 'projects.sourceCode.titleCopying', 'projects.sourceCode.titleIndexing', 'projects.sourceCode.titleBrief']
const STEP_DETAIL: MessageKey[] = ['projects.sourceCode.detailQueued', 'projects.sourceCode.detailCopying', 'projects.sourceCode.detailIndexing', 'projects.sourceCode.detailBrief']

function stepOf(s: SnapshotView): number {
  const i = ['pending', 'materializing', 'indexing'].indexOf(s.status)
  return i === -1 ? 3 : i
}

function elapsedSince(iso: string, now: number): string {
  const secs = Math.floor((now - Date.parse(iso)) / 1000)
  if (!Number.isFinite(secs) || secs < 0) return ''
  return secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`
}

/**
 * Drawn from the server's snapshot state, not from this component's own, so leaving the tab and
 * coming back shows the same job at the step it reached.
 */
function BuildProgress({ snap }: { snap: SnapshotView }) {
  const { t } = useI18n()
  const step = stepOf(snap)
  // A rebuilt brief runs on an old snapshot, whose createdAt says nothing about the brief.
  const timed = step < 3
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!timed) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [timed])
  const since = timed ? elapsedSince(snap.createdAt, now) : ''

  return (
    <div className={styles.buildProgress} role="status" aria-live="polite" data-testid="sc-progress">
      <div className={styles.buildProgressHead}>
        <Loader2 size={14} className={styles.spinner} />
        <span className={styles.buildProgressTitle}>{t(STEP_TITLE[step])}</span>
        <span className={styles.snapshotName}>{snap.label}@{sha7(snap) || '…'}</span>
        {since && <span className={styles.buildProgressTime}>{since}</span>}
      </div>
      <div className={styles.buildProgressBar} aria-hidden="true"><span /></div>
      <ol className={styles.buildSteps}>
        {STEPS.map((label, i) => (
          <li key={label} className={styles.buildStep} data-state={i < step ? 'done' : i === step ? 'active' : 'todo'}>
            <span className={styles.buildStepDot}>{i < step && <Check size={9} strokeWidth={3.5} />}</span>
            <span className={styles.buildStepLabel}>{t(label)}</span>
          </li>
        ))}
      </ol>
      <span className={styles.snapshotMeta}>{t(STEP_DETAIL[step])} {t('projects.sourceCode.keepsRunning')}</span>
    </div>
  )
}

function SnapshotCard({ heading, snap, showBrief = false, testId, children }: {
  heading: string
  snap: SnapshotView
  showBrief?: boolean
  testId: string
  children?: ReactNode
}) {
  const { t } = useI18n()
  const stats = snapshotStats(snap, t)
  return (
    <div className={styles.snapshotCard} data-testid={testId}>
      <div className={styles.snapshotHead}>
        <span className={styles.snapshotHeading}>{heading}</span>
        <span className={styles.snapshotName}>{snap.label}@{sha7(snap) || '…'}</span>
        <span className={styles.snapshotBadge} data-tone={STATUS_TONE[snap.status] ?? 'muted'}>
          {IN_PROGRESS.has(snap.status) && <Loader2 size={10} className={styles.spinner} />}
          {t((({ pending: 'projects.sourceCode.statusQueued', materializing: 'projects.sourceCode.statusCopying', indexing: 'projects.sourceCode.statusIndexing', ready: 'projects.sourceCode.statusReady', failed: 'projects.sourceCode.statusFailed' } as Record<string, MessageKey>)[snap.status] ?? 'projects.sourceCode.statusUnknown'))}
        </span>
        {showBrief && (
          <span className={styles.snapshotBadge} data-tone={BRIEF_TONE[snap.briefStatus] ?? 'muted'}>
            {snap.briefStatus === 'building' && <Loader2 size={10} className={styles.spinner} />}
            {t((({ none: 'projects.sourceCode.briefNone', building: 'projects.sourceCode.briefBuilding', ready: 'projects.sourceCode.briefReady', failed: 'projects.sourceCode.briefFailed', loop_deferred: 'projects.sourceCode.briefDeferred' } as Record<string, MessageKey>)[snap.briefStatus] ?? 'projects.sourceCode.statusUnknown'))}
          </span>
        )}
      </div>
      {stats && <span className={styles.snapshotMeta}>{stats}</span>}
      {children}
    </div>
  )
}

interface Props {
  data: FormData
  projectId: string | null
  readOnly?: boolean
}

export function SourceCodeSection({ data, projectId, readOnly = false }: Props) {
  const { t: tr } = useI18n()
  const { confirm, dangerConfirm, alertError } = useAlertModal()
  const keys = useCredentialKeys()
  const [isOpen, setIsOpen] = useState(true)
  const [status, setStatus] = useState<SourceCodeStatus | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [kind, setKind] = useState<'workspace' | 'github'>('workspace')
  const [path, setPath] = useState('')
  const [repo, setRepo] = useState('')
  const [ref, setRef] = useState('')
  const [subpath, setSubpath] = useState('')
  const [excludes, setExcludes] = useState('')
  const [folders, setFolders] = useState<string[]>([])
  const [working, setWorking] = useState(false)
  const [brief, setBrief] = useState<string | null>(null)
  const loadedSource = useRef(false)

  const base = projectId ? `/api/projects/${encodeURIComponent(projectId)}/source-code` : null

  const load = useCallback(async () => {
    if (!base) return
    try {
      const s = await fetchJson<SourceCodeStatus>(base, { cache: 'no-store' }, "Couldn't read the project's source code")
      setStatus(s)
      setLoadError(null)
      if (s.source && !loadedSource.current) {
        loadedSource.current = true
        setKind(s.source.kind)
        if (s.source.kind === 'workspace') setPath(s.source.sourceRef.path ?? '')
        else {
          setRepo(`${s.source.sourceRef.owner}/${s.source.sourceRef.repo}`)
          setRef(s.source.sourceRef.ref ?? '')
          setSubpath(s.source.sourceRef.subpath ?? '')
        }
        setExcludes((s.source.excludes ?? []).join('\n'))
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
    }
  }, [base])

  useEffect(() => { void load() }, [load])

  // The job reports a snapshot ready before it marks its brief building, and a started rebuild
  // answers before the agent marks it: a poll landing in either gap sees nothing running. Polling
  // on for a few seconds past the last busy answer, or past an action, catches the next step.
  const settleUntil = useRef(0)
  useEffect(() => {
    const isBusy = busy(status)
    if (isBusy) settleUntil.current = Date.now() + 8000
    else if (Date.now() >= settleUntil.current) return
    const t = setInterval(() => { void load() }, isBusy ? 2500 : 1000)
    return () => clearInterval(t)
  }, [status, load])

  useEffect(() => {
    if (!projectId) return
    fetch(`/api/agent/workspace/list?projectId=${encodeURIComponent(projectId)}&path=.`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        const entries = (body?.entries ?? body?.items ?? []) as Array<{ name: string; type?: string; isDir?: boolean; is_dir?: boolean }>
        setFolders(entries.filter((e) => e.type === 'dir' || e.type === 'directory' || e.isDir || e.is_dir).map((e) => e.name)
          .filter((n) => !['notes', 'tool-outputs', 'jobs', 'uploads', 'wordlists'].includes(n)))
      })
      .catch(() => setFolders([]))
  }, [projectId])

  const cypherfixRepo = (data.cypherfixDefaultRepo ?? '').trim()
  const model = data.agentOpenaiModel ?? ''
  const excludeList = useMemo(() => excludes.split(/[\n,]/).map((s) => s.trim()).filter(Boolean), [excludes])

  async function call(url: string, init: RequestInit, fallback: string): Promise<boolean> {
    setWorking(true)
    try {
      const res = await fetch(url, init)
      if (!res.ok) {
        const err = await readApiError(res, fallback)
        await alertError(err.message, fallback)
        return false
      }
      settleUntil.current = Date.now() + 8000
      return true
    } finally {
      setWorking(false)
      void load()
    }
  }

  async function attach() {
    if (!base) return
    const body = kind === 'workspace'
      ? { kind, path, excludes: excludeList }
      : { kind, owner: repo, ref, subpath, excludes: excludeList }
    const ok = await confirm(
      <span>
        The code is copied into a snapshot outside the project folder, indexed, and summarised once by the project&apos;s
        agent model <b>{model || tr('projects.sourceCode.noneSet')}</b>. White-box conversations send it to that model while they read it.
      </span>,
      status?.source ? tr('projects.sourceCode.replaceTitle') : tr('projects.sourceCode.attachTitle'),
      { confirmLabel: status?.source ? tr('projects.sourceCode.replaceSnapshot') : tr('projects.sourceCode.attachSnapshot') },
    )
    if (!ok) return
    await call(base, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      tr('projects.sourceCode.attachFailed'))
  }

  async function refresh() {
    if (!base) return
    await call(`${base}/refresh`, { method: 'POST' }, tr('projects.sourceCode.refreshFailed'))
  }

  async function rebuild() {
    if (!base) return
    const ok = await confirm(tr('projects.sourceCode.rebuildConfirmBody').replace('{model}', model || tr('projects.sourceCode.projectModel')), tr('projects.sourceCode.rebuildConfirmTitle'))
    if (ok) await call(`${base}/brief`, { method: 'POST' }, tr('projects.sourceCode.rebuildFailed'))
  }

  async function remove() {
    if (!base) return
    const pinned = (status?.current?.pinnedBy ?? 0) + (status?.older ?? []).reduce((n, s) => n + s.pinnedBy, 0)
    const ok = await dangerConfirm(
      tr('projects.sourceCode.removeConfirmBody').replace('{count}', String(pinned)),
      tr('projects.sourceCode.removeConfirmTitle'), { confirmLabel: tr('projects.sourceCode.remove') })
    if (ok) {
      loadedSource.current = false
      await call(base, { method: 'DELETE' }, tr('projects.sourceCode.removeFailed'))
    }
  }

  async function viewBrief() {
    if (!base) return
    if (brief !== null) { setBrief(null); return }
    try {
      const b = await fetchJson<{ markdown: string; index: { routes: Array<{ id: string; file: string; line: number; auth: string }> } }>(
        `${base}/brief`, { cache: 'no-store' }, tr('projects.sourceCode.readBriefFailed'))
      const routes = (b.index?.routes ?? []).slice(0, 60).map((r) => `- ${r.id} -> ${r.file}:${r.line} [${r.auth}]`).join('\n')
      setBrief(b.markdown || `(${tr('projects.sourceCode.briefNotBuilt')})\n\n## ${tr('projects.sourceCode.routesFromIndex')}\n${routes}`)
    } catch (e) {
      await alertError(e instanceof Error ? e.message : String(e), "Couldn't read the brief")
    }
  }

  const current = status?.current ?? null
  const latest = status?.latest ?? null
  const older = status?.older ?? []
  const active = activeSnapshot(status)
  // A failed download the token can fix carries the token field itself; the Source panel then
  // leaves its own out, so the page never shows two boxes for one key.
  const tokenFix = latest && latest !== active ? githubTokenFix(latest.error, tr) : null
  const canAttach = kind === 'workspace' ? Boolean(path.trim()) : Boolean(repo.trim())

  return (
    <div className={`${styles.section} ${styles.formSkin}`} data-testid="source-code-section">
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Code2 size={16} />
          {tr('projects.sourceCode.title')}
          <WikiInfoButton target="SourceCode" />
          {active && (
            <span className={styles.headerBusy} data-testid="sc-header-busy">
              <span className={styles.headerBusyDot} />
              {tr(STEP_TITLE[stepOf(active)])}
            </span>
          )}
        </h2>
        <ChevronDown size={16} className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`} />
      </div>
      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            Attach the target application&apos;s source code once for this project. In the agent chat, a conversation can then
            be switched to <strong>White-box</strong>: the agent reads this code with its code tools while it tests the live
            target. Black-box conversations never see it.
          </p>
          {!projectId && <p className={styles.sectionRequirement}>{tr('projects.sourceCode.saveFirst')}</p>}
          {status && !status.enabled && (
            <div className={`${styles.callout} ${styles.calloutWarning}`} role="alert">
              <AlertTriangle size={14} />
              <span>{tr('projects.sourceCode.disabledNoticePrefix')} <code>WHITE_BOX_ENABLED</code>{tr('projects.sourceCode.disabledNoticeSuffix')}</span>
            </div>
          )}
          {loadError && (
            <div className={`${styles.callout} ${styles.calloutDanger}`} role="alert">
              <AlertTriangle size={14} />
              <span>{loadError}</span>
            </div>
          )}

          {/* Switch off: the notice above only; every write route answers 404. */}
          {projectId && status?.enabled !== false && (
            <>
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{tr('projects.sourceCode.source')}</h3>
                <div className={styles.inputSourceToggle} role="radiogroup" aria-label={tr('projects.sourceCode.sourceAria')}>
                  <button type="button" role="radio" aria-checked={kind === 'workspace'} disabled={readOnly}
                          className={`${styles.inputSourceOption} ${kind === 'workspace' ? styles.inputSourceOptionActive : ''}`}
                          onClick={() => setKind('workspace')} data-testid="sc-kind-workspace">
                    <FolderOpen size={13} />
                    <span>{tr('projects.sourceCode.workspaceFolder')}</span>
                  </button>
                  <button type="button" role="radio" aria-checked={kind === 'github'} disabled={readOnly}
                          className={`${styles.inputSourceOption} ${kind === 'github' ? styles.inputSourceOptionActive : ''}`}
                          onClick={() => setKind('github')} data-testid="sc-kind-github">
                    <Github size={13} />
                    <span>{tr('projects.sourceCode.githubRepo')}</span>
                  </button>
                </div>

                {kind === 'workspace' ? (
                  <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel} htmlFor="sc-path">{tr('projects.sourceCode.workspacePath')}</label>
                      <input id="sc-path" className="textInput" list="sc-folders" value={path} disabled={readOnly}
                             placeholder={tr('projects.sourceCode.workspacePlaceholder')} onChange={(e) => setPath(e.target.value)} data-testid="sc-path" />
                      <span className={styles.fieldHint}>{tr('projects.sourceCode.workspaceHint')}</span>
                      {folders.length > 0 && !readOnly && (
                        <div className={styles.chipGroup} aria-label={tr('projects.sourceCode.foldersAria')}>
                          {folders.map((f) => (
                            <button key={f} type="button" className={`${styles.chip} ${path === f ? styles.chipOn : ''}`}
                                    onClick={() => setPath(f)}>
                              {f}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <datalist id="sc-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
                  </div>
                ) : (
                  <>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel} htmlFor="sc-repo">{tr('projects.sourceCode.repository')}</label>
                        <input id="sc-repo" className="textInput" value={repo} disabled={readOnly} placeholder={tr('projects.sourceCode.repoPlaceholder')}
                               onChange={(e) => setRepo(e.target.value)} data-testid="sc-repo" />
                        {cypherfixRepo && !readOnly && repo !== cypherfixRepo && (
                          <div className={styles.suggestionRow}>
                            <span>{tr('projects.sourceCode.cypherfixRepository')}</span>
                            <button type="button" className={styles.suggestionButton}
                                    onClick={() => { setRepo(cypherfixRepo); setRef(data.cypherfixDefaultBranch ?? '') }}>
                              {tr('projects.sourceCode.useCypherfixRepo').replace('{repo}', cypherfixRepo)}
                            </button>
                          </div>
                        )}
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel} htmlFor="sc-ref">{tr('projects.sourceCode.branchTagCommit')}</label>
                        <input id="sc-ref" className="textInput" value={ref} disabled={readOnly} placeholder={tr('projects.sourceCode.branchPlaceholder')}
                               onChange={(e) => setRef(e.target.value)} />
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel} htmlFor="sc-subpath">{tr('projects.sourceCode.subfolder')}</label>
                        <input id="sc-subpath" className="textInput" value={subpath} disabled={readOnly} placeholder={tr('projects.sourceCode.subfolderPlaceholder')}
                               onChange={(e) => setSubpath(e.target.value)} />
                      </div>
                    </div>
                    {!tokenFix && (
                      <div className={styles.fieldGroup} data-testid="sc-token">
                        <CredentialShortcut settingsKey="githubAccessToken" keys={keys} optional compact />
                        <span className={styles.fieldHint}>
                          {tr('projects.sourceCode.githubTokenHint')}
                        </span>
                      </div>
                    )}
                  </>
                )}

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="sc-excludes">{tr('projects.sourceCode.exclude')}</label>
                  <textarea id="sc-excludes" className="textarea" rows={3} value={excludes} disabled={readOnly}
                            placeholder={'tests/**\ndocs/**'} onChange={(e) => setExcludes(e.target.value)} />
                  <span className={styles.fieldHint}>{tr('projects.sourceCode.excludeHint')}</span>
                </div>

                <div className={`${styles.callout} ${styles.calloutInfo}`} data-testid="sc-consent">
                  <Info size={14} />
                  <span>
                    {tr('projects.sourceCode.modelDisclosure')} <strong>{model || '(none set)'}</strong>.
                  </span>
                </div>
                {!readOnly && (
                  <button type="button" className={`${styles.actionButton} ${styles.actionButtonSuccess}`}
                          disabled={working || !canAttach || active !== null} onClick={() => void attach()} data-testid="sc-attach">
                    {working ? <Loader2 size={14} className={styles.spinner} /> : <Paperclip size={14} />}
                    {status?.source ? tr('projects.sourceCode.replaceSnapshot') : tr('projects.sourceCode.attach')}
                  </button>
                )}
              </div>

              {(current || latest) && (
                <div className={styles.subSection}>
                  <h3 className={styles.subSectionTitle}>{tr('projects.sourceCode.snapshots')}</h3>
                  {active && <BuildProgress snap={active} />}
                  {current && (
                    <SnapshotCard heading={tr('projects.sourceCode.current')} snap={current} showBrief testId="sc-current">
                      {(current.briefModel || current.pinnedBy > 0) && (
                        <span className={styles.snapshotMeta}>
                          {[
                            current.briefModel && tr('projects.sourceCode.briefBuiltWith').replace('{model}', current.briefModel),
                            current.pinnedBy > 0 && tr('projects.sourceCode.inUseBy').replace('{count}', String(current.pinnedBy)),
                          ].filter(Boolean).join(' · ')}
                        </span>
                      )}
                      {current.briefStatus === 'loop_deferred' && (
                        <span className={styles.snapshotMeta}>
                          {tr('projects.sourceCode.briefWaitsForModel')}
                        </span>
                      )}
                      {current.error && current.briefStatus === 'failed' && (
                        <span className={styles.inlineError}>{current.error}</span>
                      )}
                    </SnapshotCard>
                  )}
                  {latest && latest !== active && (
                    <SnapshotCard heading={tr('projects.sourceCode.latest')} snap={latest} testId="sc-latest">
                      {latest.error && <span className={styles.inlineError}>{latest.error}</span>}
                      {tokenFix && (
                        <div className={styles.tokenFix} data-testid="sc-token-fix">
                          <div className={`${styles.callout} ${styles.calloutDanger}`}>
                            <AlertTriangle size={14} />
                            <span>
                              {tokenFix}{' '}
                              {keys.readOnly
                                ? tr('projects.sourceCode.onlyOwnerCanReplace')
                                : <>{tr('projects.sourceCode.saveReadableToken')} <strong>{tr('projects.sourceCode.refresh')}</strong>.</>}
                            </span>
                          </div>
                          <CredentialShortcut settingsKey="githubAccessToken" keys={keys} optional compact />
                          {!readOnly && status?.source && (
                            <button type="button" className={styles.actionButton} disabled={working || busy(status)}
                                    onClick={() => void refresh()} data-testid="sc-token-fix-refresh">
                              <RefreshCw size={14} /> {tr('projects.sourceCode.refreshSavedToken')}
                            </button>
                          )}
                        </div>
                      )}
                    </SnapshotCard>
                  )}
                  {older.length > 0 && (
                    <div className={styles.snapshotOlder}>
                      <span className={styles.snapshotHeading}>{tr('projects.sourceCode.older')}</span>
                      {older.map((s) => (
                        <span key={s.id} className={styles.metaBadge}>
                          {sha7(s) || s.id.slice(0, 7)}{s.pinnedBy ? ` · ${tr('projects.sourceCode.inUseBy').replace('{count}', String(s.pinnedBy))}` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className={styles.controlRow}>
                    {!readOnly && status?.source && (
                      <button type="button" className={styles.actionButton} disabled={working || busy(status)}
                              onClick={() => void refresh()} data-testid="sc-refresh">
                        <RefreshCw size={14} /> {tr('projects.sourceCode.refresh')}
                      </button>
                    )}
                    {current && (
                      <button type="button" className={styles.actionButton} onClick={() => void viewBrief()} data-testid="sc-view-brief">
                        <FileText size={14} /> {brief !== null ? tr('projects.sourceCode.hideBrief') : tr('projects.sourceCode.viewBrief')}
                      </button>
                    )}
                    {!readOnly && current && (
                      <button type="button" className={styles.actionButton} disabled={working || busy(status)}
                              onClick={() => void rebuild()} data-testid="sc-rebuild">
                        <Sparkles size={14} /> {tr('projects.sourceCode.rebuildBrief')}
                      </button>
                    )}
                    {!readOnly && status?.source && (
                      <button type="button" className={`${styles.actionButton} ${styles.actionButtonDanger} ${styles.controlRowEnd}`}
                              disabled={working} onClick={() => void remove()} data-testid="sc-remove">
                        <Trash2 size={14} /> {tr('projects.sourceCode.remove')}
                      </button>
                    )}
                  </div>
                  {brief !== null && <pre className={styles.briefView} data-testid="sc-brief">{brief}</pre>}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
