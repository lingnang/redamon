'use client'

/**
 * Agent Onboarding: generate the instructions an EXTERNAL agent loads.
 *
 * "Agent Skills teach RedAmon's agent. Agent Onboarding teaches yours." That
 * distinction is stated in the modal because it will otherwise be asked about
 * forever: RedAmon already has built-in Agent Skills, Chat Skills and Community
 * Agent Skills, and all three are INBOUND. This one is outbound.
 *
 * This modal GENERATES A DOCUMENT. It never changes the token. The profile and
 * permissions here are editable so an operator can preview what a different
 * shape would produce, and the panel says so explicitly, because otherwise
 * ticking a box here reads as having widened a credential.
 */
import type { MessageKey } from '@/i18n/messages'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Copy, Check, Download, Loader2, GraduationCap, AlertTriangle, FileText,
} from 'lucide-react'
import { Modal, useAlertModal } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { MCP_SCOPES, type McpScope } from '@/lib/mcpAuth'
import { copyText } from '@/lib/copyText'
import { readApiError, toApiError } from '@/lib/apiError'
import {
  PROFILE_LIST,
  profileOrDefault,
  scopesForProfile,
  type ProfileId,
} from '@/lib/mcp/profiles'
import ScopeChecklist from './ScopeChecklist'
import styles from './McpTokensTab.module.css'
import { MAX_REVIEW_BUDGET, MCP_RUNS_PER_DAY } from '@/lib/triage/limits'
import { LOOP_PROFILE_ID, profileOffered } from '@/lib/agentInTheLoop'
import type { LoopClient } from '@/lib/mcp/loopSkill'
import { loopTokenProblem, loopTokenWarning } from '@/lib/mcp/loopScopes'

interface GeneratedFile {
  path: string
  content: string
}

interface Props {
  userId: string
  isOpen: boolean
  onClose: () => void
  /** Pre-fills the picker. Null means the token has no profile. */
  initialProfile: ProfileId | null
  /** Pre-fills the checklist from the token's ACTUAL scopes. */
  initialScopes: McpScope[]
  /** Shown in the header so it is obvious which token this describes. */
  tokenName?: string
  /** Agent in the Loop is on for this deployment (its scope and profile are offered). */
  loopOn?: boolean
  /** The scopes the account cannot grant and why (ScopeChecklist `limits`; permissions switch on). */
  limits?: Partial<Record<McpScope, readonly string[]>>
}

/**
 * Warnings about a scope SHAPE that produces a confusing pack, checked here
 * rather than server-side because they are advice, not validation: an operator
 * may deliberately want any of these.
 */
function shapeWarnings(scopes: McpScope[], t: (key: MessageKey) => string): string[] {
  const has = (s: McpScope) => scopes.includes(s)
  const out: string[] = []
  if (!has('recon:read')) {
    out.push(t('settings.mcpTokens.warningNoRead'))
  }
  if (has('recon:overwrite') && !has('recon:scan')) {
    out.push(t('settings.mcpTokens.warningOverwriteWithoutScan'))
  }
  if (has('triage:write') && !has('triage:read')) {
    out.push(t('settings.mcpTokens.warningWriteWithoutRead'))
  }
  if (has('triage:mute') && !has('triage:read')) {
    out.push(t('settings.mcpTokens.warningMuteWithoutRead'))
  }
  if (has('triage:review') && !has('triage:read')) {
    out.push(t('settings.mcpTokens.warningReviewWithoutRead'))
  }
  if (has('triage:run') && !has('triage:read')) {
    out.push(t('settings.mcpTokens.warningRunWithoutRead'))
  }
  if (has('triage:run') && has('recon:settings')) {
    out.push(t('settings.mcpTokens.warningRunWithSettings').replace('{budget}', String(MAX_REVIEW_BUDGET)).replace('{daily}', String(MCP_RUNS_PER_DAY)))
  }
  if (has('recon:queue')) {
    out.push(t('settings.mcpTokens.warningQueuedWork'))
  }
  if (has('kali:exec')) {
    out.push(t('settings.mcpTokens.warningKaliExec'))
  }
  const loopWarning = loopTokenWarning(scopes)
  if (loopWarning) out.push(t('settings.mcpTokens.loopTokenWarning').replace('{scopes}', loopTokenProblem(scopes).join(', ')))
  return out
}

export default function AgentOnboardingModal({
  userId, isOpen, onClose, initialProfile, initialScopes, tokenName, loopOn = false, limits,
}: Props) {
  const { t } = useI18n()
  const profileLabel = (id: ProfileId) => t(`settings.mcpTokens.profile.${id}.label` as MessageKey)
  const profileBlurb = (id: ProfileId) => t(`settings.mcpTokens.profile.${id}.blurb` as MessageKey)
  const { alertError } = useAlertModal()

  const [profile, setProfile] = useState<ProfileId>(profileOrDefault(initialProfile))
  const [scopes, setScopes] = useState<McpScope[]>(initialScopes)
  const [serverUrl, setServerUrl] = useState('')
  const [style, setStyle] = useState<'mcp' | 'http'>('mcp')
  const [layout, setLayout] = useState<'folder' | 'single'>('folder')
  const [client, setClient] = useState<LoopClient>('claude-code')

  const [files, setFiles] = useState<GeneratedFile[] | null>(null)
  const [active, setActive] = useState(0)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [zipping, setZipping] = useState(false)

  // Re-seeded whenever the modal is opened against a different token, so it
  // never shows the previous token's shape.
  useEffect(() => {
    if (!isOpen) return
    setProfile(profileOrDefault(initialProfile))
    setScopes(initialScopes)
    setServerUrl(typeof window !== 'undefined' ? window.location.origin : '')
    setFiles(null)
    setActive(0)
    setError(null)
  }, [isOpen, initialProfile, initialScopes])

  const warnings = useMemo(() => shapeWarnings(scopes, t), [scopes, t])

  const generate = useCallback(async () => {
    setGenerating(true)
    setError(null)
    try {
      const r = await fetch(`/api/users/${userId}/agent-onboarding`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile, scopes, serverUrl, style, layout, client }),
      })
      if (!r.ok) {
        setError((await readApiError(r, t('settings.mcpTokens.generateFailed'))).message)
        return
      }
      const data = await r.json()
      setFiles(data.files)
      setActive(0)
    } catch (e) {
      setError(toApiError(e, t('settings.mcpTokens.generateFailed')).message)
    } finally {
      setGenerating(false)
    }
  }, [userId, profile, scopes, serverUrl, style, layout, client, t])

  const skillDir = profile === 'custom' ? 'redamon-mcp' : `redamon-${profile.replace(/_/g, '-')}`

  const copy = async () => {
    if (!files) return
    try {
      await copyText(files[active].content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      await alertError(t('settings.mcpTokens.copyFailed'), t('settings.mcpTokens.copyTitle'))
    }
  }

  /**
   * Hand a blob to the browser as a download.
   *
   * The object URL is revoked on a LATER task, never synchronously after
   * `click()`. Revoking immediately races the browser's read of the blob and
   * the download silently produces nothing - which is most of why the old
   * multi-file version appeared to save only the first file.
   */
  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }

  const download = (file: GeneratedFile) => {
    // A single file keeps its basename; the folder it belongs in comes from the
    // zip, not from a flattened name.
    saveBlob(
      new Blob([file.content], { type: 'text/markdown;charset=utf-8' }),
      file.path.split('/').pop() || 'SKILL.md'
    )
  }

  /**
   * The whole pack as ONE zip, with its directory structure intact.
   *
   * It used to loop `download` over every file. That failed twice over: a
   * browser refuses a burst of programmatic downloads from one gesture (Chrome
   * prompts once and then drops the rest), and flattening `references/x.md` to
   * `references-x.md` destroyed exactly the layout the install hint below tells
   * the operator to create. One archive fixes both, and `jszip` is already a
   * dependency - imported dynamically so it costs nothing until it is used.
   */
  const downloadAll = async () => {
    if (!files) return
    setZipping(true)
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const root = zip.folder(skillDir) ?? zip
      for (const f of files) root.file(f.path, f.content)
      saveBlob(await zip.generateAsync({ type: 'blob' }), `${skillDir}.zip`)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('settings.mcpTokens.archiveFailed'))
    } finally {
      setZipping(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="large"
      className={styles.onboardModal}
      title={tokenName ? t('settings.mcpTokens.onboardingTitle').replace('{name}', tokenName) : t('settings.mcpTokens.agentOnboarding')}
    >
      <div className={styles.onboardBody}>
        <p className={styles.onboardLede}>
          {t('settings.mcpTokens.onboardingLede')}<br /><em>{t('settings.mcpTokens.onboardingDistinction')}</em>
        </p>

        <div className={styles.onboardNotice}>
          <AlertTriangle size={14} />
          <span>
            {t('settings.mcpTokens.onboardingPreviewNotice')}
          </span>
        </div>

        <div className={`formGroup ${styles.field}`}>
          <label className="formLabel" htmlFor="onboardProfile">{t('settings.mcpTokens.agentProfile')}</label>
          <select
            id="onboardProfile"
            className={`select ${styles.control}`}
            value={profile}
            onChange={e => {
              const next = e.target.value as ProfileId
              setProfile(next)
              // The modal is a preview, so following the profile is the useful
              // default here; nothing is persisted either way.
              setScopes(scopesForProfile(next))
              setFiles(null)
            }}
          >
            {PROFILE_LIST.filter(p => profileOffered(p.id, loopOn)).map(p => (
              <option key={p.id} value={p.id}>{profileLabel(p.id)}</option>
            ))}
          </select>
          <span className="formHint">{profileBlurb(profile)}</span>
        </div>

        <ScopeChecklist
          selected={scopes}
          profile={profile}
          loopOff={!loopOn}
          limits={limits}
          onToggle={s => {
            setScopes(prev => (prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]))
            setFiles(null)
          }}
        />

        {warnings.length > 0 && (
          <ul className={styles.onboardWarnings}>
            {warnings.map(w => <li key={w}>{w}</li>)}
          </ul>
        )}

        <div className={styles.onboardRow}>
          <div className={`formGroup ${styles.field}`}>
            <label className="formLabel" htmlFor="onboardUrl">{t('settings.mcpTokens.serverUrl')}</label>
            <input
              id="onboardUrl"
              className={`textInput ${styles.control}`}
              value={serverUrl}
              placeholder={t('settings.mcpTokens.serverUrlPlaceholder')}
              onChange={e => { setServerUrl(e.target.value); setFiles(null) }}
            />
            <span className="formHint">{t('settings.mcpTokens.serverUrlHint')}</span>
          </div>

          <div className={`formGroup ${styles.field}`}>
            <label className="formLabel" htmlFor="onboardStyle">{t('settings.mcpTokens.connectionStyle')}</label>
            <select
              id="onboardStyle"
              className={`select ${styles.control}`}
              value={style}
              onChange={e => { setStyle(e.target.value as 'mcp' | 'http'); setFiles(null) }}
            >
              <option value="mcp">{t('settings.mcpTokens.mcpClient')}</option>
              <option value="http">{t('settings.mcpTokens.rawHttp')}</option>
            </select>
          </div>

          <div className={`formGroup ${styles.field}`}>
            <label className="formLabel" htmlFor="onboardClient">{t('settings.mcpTokens.client')}</label>
            <select
              id="onboardClient"
              className={`select ${styles.control}`}
              value={client}
              onChange={e => { setClient(e.target.value as LoopClient); setFiles(null) }}
            >
              <option value="claude-code">Claude Code</option>
              <option value="codex">Codex</option>
              <option value="other">{t('settings.mcpTokens.otherMcpClient')}</option>
            </select>
          </div>

          <div className={`formGroup ${styles.field}`}>
            <label className="formLabel" htmlFor="onboardLayout">{t('settings.mcpTokens.output')}</label>
            <select
              id="onboardLayout"
              className={`select ${styles.control}`}
              value={layout}
              onChange={e => { setLayout(e.target.value as 'folder' | 'single'); setFiles(null) }}
            >
              <option value="folder">{t('settings.mcpTokens.skillFolderOutput')}</option>
              <option value="single">{t('settings.mcpTokens.singleFileOutput')}</option>
            </select>
          </div>
        </div>

        {error && <div className={styles.errorBanner}>{error}</div>}

        <div className={styles.formActions}>
          <button className={styles.primaryBtn} onClick={() => void generate()} disabled={generating}>
            {generating ? <Loader2 className={styles.spin} size={14} /> : <GraduationCap size={14} />}
            {files ? t('settings.mcpTokens.regenerate') : t('settings.mcpTokens.generate')}
          </button>
        </div>

        {files && (
          <div className={styles.onboardResult}>
            <div className={styles.onboardTabs}>
              {files.map((f, i) => (
                <button
                  key={f.path}
                  className={`${styles.onboardTab} ${i === active ? styles.onboardTabActive : ''}`}
                  onClick={() => setActive(i)}
                >
                  <FileText size={12} /> {f.path}
                </button>
              ))}
            </div>

            <pre className={styles.onboardPreview}>{files[active].content}</pre>

            <div className={styles.onboardActions}>
              <button className={styles.secondaryBtn} onClick={() => void copy()}>
                {copied ? <Check size={14} /> : <Copy size={14} />} Copy this file
              </button>
              <button className={styles.secondaryBtn} onClick={() => download(files[active])}>
                <Download size={14} /> {t('settings.mcpTokens.downloadThisFile')}
              </button>
              <button
                className={styles.secondaryBtn}
                onClick={() => void downloadAll()}
                disabled={zipping}
              >
                {zipping ? <Loader2 className={styles.spin} size={14} /> : <Download size={14} />}
                {t('settings.mcpTokens.downloadAllZip').replace('{count}', String(files.length))}
              </button>
            </div>

            <div className={styles.onboardHint}>
              <p>
                <strong>{t('settings.mcpTokens.whereItGoes')}</strong>{' '}
                {t('settings.mcpTokens.archiveContains').replace('{dir}', skillDir)}{' '}
                {t(client === 'codex' ? 'settings.mcpTokens.installCodex' : client === 'other' ? 'settings.mcpTokens.installOther' : profile === LOOP_PROFILE_ID ? 'settings.mcpTokens.installLoopClaude' : 'settings.mcpTokens.installClaude')}
              </p>
              <p>
                <strong>{t('settings.mcpTokens.secondInstallTitle')}</strong> {t('settings.mcpTokens.secondInstallBody')}
              </p>
              <p>
                <strong>{t('settings.mcpTokens.clientPackSupportTitle')}</strong> {t('settings.mcpTokens.clientPackSupportBody')}
              </p>
              <p>
                <strong>{t('settings.mcpTokens.reExportTitle')}</strong> {t('settings.mcpTokens.reExportBody')}
              </p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

/** Only scopes this build still knows, so a stale row cannot break the checklist. */
export function knownScopes(raw: readonly string[]): McpScope[] {
  return MCP_SCOPES.filter(s => raw.includes(s))
}
