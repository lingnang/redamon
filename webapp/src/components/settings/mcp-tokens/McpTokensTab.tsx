'use client'

/**
 * MCP Server - access tokens for the INBOUND direction.
 *
 * The sibling "MCP Tool Plugins" tab is OUTBOUND (RedAmon connecting out to
 * servers the operator registers). This one mints credentials that let other
 * agents connect IN. Two tabs, opposite directions, so the subtitle says so
 * explicitly rather than relying on the reader to infer it from the name.
 */
import type { MessageKey } from '@/i18n/messages'
import { useState, useEffect, useCallback } from 'react'
import {
  KeyRound, Plus, Loader2, Copy, Check, Trash2, Pencil,
  AlertTriangle, RefreshCw, ShieldAlert, Braces, GraduationCap, MoreVertical,
} from 'lucide-react'
import { Menu, MenuItem, Tooltip, useAlertModal, WikiInfoButton } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { useDirtyState } from '@/hooks/useDirtyState'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { copyText } from '@/lib/copyText'
import { readApiError, toApiError } from '@/lib/apiError'
import {
  MCP_SCOPES,
  MCP_DEFAULT_EXPIRY_DAYS,
  DEFAULT_MCP_SCOPES,
  isTokenWidening,
  type McpScope,
} from '@/lib/mcpAuth'
import {
  DEFAULT_PROFILE,
  PROFILE_LIST,
  profileOrDefault,
  profileScopeDiff,
  scopesForProfile,
  type ProfileId,
} from '@/lib/mcp/profiles'
import ScopeChecklist from './ScopeChecklist'
import SharedProjectsField from './SharedProjectsField'
import AgentOnboardingModal from './AgentOnboardingModal'
import styles from './McpTokensTab.module.css'
import { profileOffered } from '@/lib/agentInTheLoop'

interface Props {
  userId: string
  onDirtyChange?: (dirty: boolean) => void
}

interface TokenRow {
  id: string
  name: string
  tokenPrefix: string
  scopes: string[]
  profile: string | null
  lastUsedAt: string | null
  expiresAt: string | null
  revokedAt: string | null
  createdAt: string
  /** Present with the sharing switch on (step 4.10). */
  includeSharedProjects?: boolean
  projectAllowlist?: string[]
}

/**
 * Ending a token does not undo what it muted, and after a delete its prefix is
 * the only thing left that says which token did it. Said where it is ended.
 */
export function muteReviewLine(token: Pick<TokenRow, 'scopes' | 'tokenPrefix'>, translate?: (key: MessageKey) => string): string | null {
  if (!token.scopes.includes('triage:mute')) return null
  return translate
    ? translate('settings.mcpTokens.muteReview').replace('{prefix}', token.tokenPrefix)
    : 'Findings this token muted stay muted. Review them in Muted Nodes with the Token filter ' +
      `${token.tokenPrefix}; after a delete the prefix is the only record of which token did it.`
}

const EXPIRY_OPTIONS: { value: number | 'never'; label: string }[] = [
  { value: 30, label: '30 days' },
  { value: 60, label: '60 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '1 year' },
  { value: 'never', label: 'No expiry' },
]

/**
 * Expiry choices when EDITING. Presets count from today, not from when the
 * token was minted, because "30 days" is read as "30 more days".
 */
type EditExpiry = 'keep' | 'now' | '30' | '60' | '90' | '365' | 'never' | 'date'

const EDIT_EXPIRY_PRESETS: { value: EditExpiry; label: string }[] = [
  { value: 'now', label: 'Expire now' },
  { value: '30', label: '30 days from today' },
  { value: '60', label: '60 days from today' },
  { value: '90', label: '90 days from today' },
  { value: '365', label: '1 year from today' },
  { value: 'never', label: 'No expiry' },
  { value: 'date', label: 'Pick a date…' },
]

const DAY_MS = 86_400_000

/** The account's token quotas as the list answers them (step 6.8); absent when neither applies. */
interface TokenQuota { maxMcpTokens: number | null; maxMcpTokenExpiryDays: number | null; active: number }

/** The mint's expiry choices a maxMcpTokenExpiryDays allows: no longer preset and no "No expiry". */
export function mintExpiryOptions(maxDays: number | null): typeof EXPIRY_OPTIONS {
  return maxDays === null ? EXPIRY_OPTIONS : EXPIRY_OPTIONS.filter(o => o.value !== 'never' && o.value <= maxDays)
}

/** The edit's expiry choices it allows: the longer presets and "No expiry" go; "Expire now" and a date stay. */
export function editExpiryPresets(maxDays: number | null): typeof EDIT_EXPIRY_PRESETS {
  return maxDays === null ? EDIT_EXPIRY_PRESETS : EDIT_EXPIRY_PRESETS.filter(o => o.value !== 'never' && !(Number(o.value) > maxDays))
}

/** The mint's starting expiry: the usual default when allowed, else the longest allowed preset. */
export function defaultMintExpiry(maxDays: number | null): number | 'never' {
  const allowed = mintExpiryOptions(maxDays)
  if (allowed.some(o => o.value === MCP_DEFAULT_EXPIRY_DAYS)) return MCP_DEFAULT_EXPIRY_DAYS
  return allowed.length ? allowed[allowed.length - 1].value : MCP_DEFAULT_EXPIRY_DAYS
}

/** What the chosen expiry would be, so the UI can tell widening before the server does. */
function prospectiveExpiry(choice: EditExpiry, date: string, current: string | null): Date | null {
  switch (choice) {
    case 'keep': return current ? new Date(current) : null
    case 'now': return new Date()
    case 'never': return null
    case 'date': return date ? new Date(`${date}T23:59:59.999Z`) : (current ? new Date(current) : null)
    default: return new Date(Date.now() + Number(choice) * DAY_MS)
  }
}

/** The PATCH `expiry` value, or undefined to leave it unchanged. */
function expiryPayload(choice: EditExpiry, date: string): string | number | undefined {
  if (choice === 'keep') return undefined
  if (choice === 'date') return date
  if (choice === 'now' || choice === 'never') return choice
  return Number(choice)
}

const todayIso = () => new Date().toISOString().slice(0, 10)

const fmtDate = (iso: string | null, locale: 'en' | 'zh-CN') =>
  iso ? new Date(iso).toLocaleDateString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : null

function tokenState(t: TokenRow): 'active' | 'revoked' | 'expired' {
  if (t.revokedAt) return 'revoked'
  if (t.expiresAt && new Date(t.expiresAt).getTime() <= Date.now()) return 'expired'
  return 'active'
}

function clientSnippet(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://<redamon-host>'
  return JSON.stringify(
    { mcpServers: { redamon: { url: `${origin}/api/mcp-server`, headers: { Authorization: `Bearer ${token}` } } } },
    null,
    2
  )
}

export default function McpTokensTab({ userId, onDirtyChange }: Props) {
  const { t: tr, locale } = useI18n()
  const profileLabel = (id: ProfileId) => tr(`settings.mcpTokens.profile.${id}.label` as MessageKey)
  const profileBlurb = (id: ProfileId) => tr(`settings.mcpTokens.profile.${id}.blurb` as MessageKey)
  const { dangerConfirm, confirm, alertError } = useAlertModal()

  const [tokens, setTokens] = useState<TokenRow[]>([])
  // Agent in the Loop on this deployment (from the list answer): off, its scope
  // and its profile are not offered.
  const [loopOn, setLoopOn] = useState(false)
  const profileList = PROFILE_LIST.filter(p => profileOffered(p.id, loopOn)).map(p => ({ ...p, label: profileLabel(p.id) }))
  // The scopes this account cannot grant and why (permissions switch on; absent off). A profile
  // or the defaults never tick one, and the checklist shows it disabled with the reason.
  const [scopeLimits, setScopeLimits] = useState<Partial<Record<McpScope, readonly string[]>> | undefined>(undefined)
  const grantable = useCallback(
    (list: McpScope[]) => (scopeLimits ? list.filter(s => scopeLimits[s] === undefined) : list),
    [scopeLimits],
  )
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // The real session user. Minting is self-only on the REAL identity, so when
  // an admin is viewing someone else's settings the form is disabled WITH A
  // REASON rather than being a button that 403s on click.
  const [sessionUserId, setSessionUserId] = useState<string | null>(null)
  // Sharing in force (/api/auth/me): only then can a token opt in to shared projects.
  const [sharingOn, setSharingOn] = useState(false)
  const [includeShared, setIncludeShared] = useState(false)
  const [allowlist, setAllowlist] = useState<string[]>([])
  const [editIncludeShared, setEditIncludeShared] = useState(false)
  const [editAllowlist, setEditAllowlist] = useState<string[]>([])

  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [profile, setProfile] = useState<ProfileId>(DEFAULT_PROFILE)
  const [scopes, setScopes] = useState<McpScope[]>([...DEFAULT_MCP_SCOPES])
  const [expiresInDays, setExpiresInDays] = useState<number | 'never'>(MCP_DEFAULT_EXPIRY_DAYS)
  const [password, setPassword] = useState('')
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [minted, setMinted] = useState<string | null>(null)
  // The shape the token was minted WITH, kept because resetForm has already run
  // by the time the reveal panel is on screen.
  const [mintedShape, setMintedShape] = useState<
    { profile: ProfileId; scopes: McpScope[]; name: string } | null
  >(null)
  const [copied, setCopied] = useState<'token' | 'snippet' | null>(null)

  const [tokenQuota, setTokenQuota] = useState<TokenQuota | null>(null)
  const maxExpiryDays = tokenQuota?.maxMcpTokenExpiryDays ?? null
  const expiryLabel = (label: string) => ({ '30 days': tr('settings.mcpTokens.expiry30Days'), '60 days': tr('settings.mcpTokens.expiry60Days'), '90 days': tr('settings.mcpTokens.expiry90Days'), '1 year': tr('settings.mcpTokens.expiryOneYear'), 'No expiry': tr('settings.mcpTokens.noExpiry'), 'Expire now': tr('settings.mcpTokens.expireNow'), '30 days from today': tr('settings.mcpTokens.expiry30DaysFromToday'), '60 days from today': tr('settings.mcpTokens.expiry60DaysFromToday'), '90 days from today': tr('settings.mcpTokens.expiry90DaysFromToday'), '1 year from today': tr('settings.mcpTokens.expiryOneYearFromToday'), 'Pick a date…': tr('settings.mcpTokens.pickDate') } as Record<string, string>)[label] ?? label
  const mintOptions = mintExpiryOptions(maxExpiryDays).map(o => ({ ...o, label: expiryLabel(o.label) }))
  const mintDefault = defaultMintExpiry(maxExpiryDays)

  const [editing, setEditing] = useState<TokenRow | null>(null)
  const [editName, setEditName] = useState('')
  const [editProfile, setEditProfile] = useState<ProfileId>(DEFAULT_PROFILE)
  const [editScopes, setEditScopes] = useState<McpScope[]>([])
  const [editExpiry, setEditExpiry] = useState<EditExpiry>('keep')
  const [editDate, setEditDate] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // Set when the server says a step-up is needed that the client did not
  // predict (a preset computed a moment later lands past the current expiry).
  const [serverWantsPassword, setServerWantsPassword] = useState(false)

  const [onboarding, setOnboarding] = useState<
    { profile: ProfileId | null; scopes: McpScope[]; name?: string } | null
  >(null)
  // A pack downloaded before this edit now describes the wrong token, so the
  // offer to re-export is made at the moment that becomes true.
  const [reExport, setReExport] = useState<
    { profile: ProfileId; scopes: McpScope[]; name: string } | null
  >(null)

  const draft = { name, profile, scopes, expiresInDays, password, includeShared, allowlist }
  const { isDirty, setBaseline } = useDirtyState(draft)

  const editScopesChanged = editing !== null && (
    editScopes.length !== editing.scopes.length || editScopes.some(s => !editing.scopes.includes(s))
  )
  const editProfileChanged = editing !== null && editProfile !== profileOrDefault(editing.profile)
  const editSharedChanged = editing !== null && sharingOn && (
    editIncludeShared !== (editing.includeSharedProjects === true)
    || editAllowlist.length !== (editing.projectAllowlist ?? []).length
    || editAllowlist.some(id => !(editing.projectAllowlist ?? []).includes(id))
  )
  const editDirty = editing !== null && (
    editName.trim() !== editing.name || editScopesChanged || editProfileChanged || editExpiry !== 'keep' || editSharedChanged
  )
  const editWidens = editing !== null && isTokenWidening(
    {
      scopes: editing.scopes, expiresAt: editing.expiresAt ? new Date(editing.expiresAt) : null,
      includeSharedProjects: editing.includeSharedProjects === true, projectAllowlist: editing.projectAllowlist ?? [],
    },
    {
      scopes: editScopes, expiresAt: prospectiveExpiry(editExpiry, editDate, editing.expiresAt),
      ...(editSharedChanged ? { includeSharedProjects: editIncludeShared, projectAllowlist: editAllowlist } : {}),
    },
  )
  const editNeedsPassword = editWidens || serverWantsPassword

  const dirty = (showForm && isDirty) || editDirty
  useUnsavedChangesGuard(dirty, { trackGlobal: false })
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  const canMint = sessionUserId !== null && sessionUserId === userId
  // Distinct from !canMint: an unresolved session also blocks minting, but
  // must not claim the operator is looking at someone else's account.
  const viewingOtherUser = sessionUserId !== null && !canMint

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const r = await fetch(`/api/users/${userId}/mcp-tokens`)
      if (!r.ok) throw await readApiError(r, tr('settings.mcpTokens.loadFailed'))
      const data = await r.json()
      setTokens(Array.isArray(data.tokens) ? data.tokens : [])
      setLoopOn(data.features?.agentInTheLoop === true)
      setScopeLimits(data.ungrantableScopes && typeof data.ungrantableScopes === 'object' ? data.ungrantableScopes : undefined)
      setTokenQuota(data.tokenQuota && typeof data.tokenQuota === 'object' ? data.tokenQuota : null)
    } catch (e) {
      // Never a silent empty list: that reads as "you have no tokens" and
      // prompts a duplicate mint.
      setLoadError(toApiError(e, tr('settings.mcpTokens.loadFailed')).message)
    } finally {
      setLoading(false)
    }
  }, [userId, tr])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        // /api/auth/me resolves getSession(), i.e. the REAL login identity, not
        // the act-as target. That is exactly the identity minting is judged on.
        const r = await fetch('/api/auth/me')
        if (!r.ok) return
        const data = await r.json()
        if (!cancelled) {
          setSessionUserId(typeof data?.id === 'string' ? data.id : null)
          setSharingOn(data?.sharing?.enabled === true)
        }
      } catch {
        // Leaving it null keeps the form disabled, which is the safe direction.
      }
    })()
    return () => { cancelled = true }
  }, [])

  const resetForm = useCallback(() => {
    setName('')
    setProfile(DEFAULT_PROFILE)
    setScopes(grantable([...DEFAULT_MCP_SCOPES]))
    setExpiresInDays(mintDefault)
    setPassword('')
    setIncludeShared(false)
    setAllowlist([])
    setFormError(null)
    setBaseline({
      name: '', profile: DEFAULT_PROFILE, scopes: grantable([...DEFAULT_MCP_SCOPES]),
      expiresInDays: mintDefault, password: '', includeShared: false, allowlist: [],
    })
  }, [setBaseline, grantable, mintDefault])

  const toggleScope = (s: McpScope) => {
    setScopes(prev => (prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]))
  }

  /**
   * Picking a profile re-ticks the permissions, which is the whole point of the
   * feature. But it must not silently discard a set the operator hand-tuned, so
   * a divergent selection is confirmed first.
   *
   * The opt-in scopes (`recon:overwrite`, and the engagement writes) are never
   * carried in by this, even for the profiles that recommend them:
   * `scopesForProfile` returns the recommended set only.
   */
  const changeProfile = async (next: ProfileId) => {
    // Measured against what the profile could tick for this account, so the scopes it left out
    // for want of a permission do not read as a hand edit.
    const ticked = grantable(scopesForProfile(profile))
    const diverged = scopeLimits
      ? ticked.length !== scopes.length || scopes.some(s => !ticked.includes(s))
      : profileScopeDiff(profile, scopes).modified
    if (diverged) {
      const ok = await confirm(
        tr('settings.mcpTokens.profileChangeConfirm').replace('{profile}', profileLabel(next)),
        tr('settings.mcpTokens.changeProfileTitle'),
        { confirmLabel: tr('settings.mcpTokens.useProfilePermissions'), cancelLabel: tr('settings.mcpTokens.keepMine') }
      )
      setProfile(next)
      if (!ok) return
    } else {
      setProfile(next)
    }
    setScopes(grantable(scopesForProfile(next)))
  }

  const changeEditProfile = async (next: ProfileId) => {
    if (!editing) return
    // Measured against the profile CURRENTLY SELECTED in the panel, not the one
    // stored on the token. Using the stored one made every switch after the
    // first compare the new profile's scopes against the ORIGINAL profile's
    // recommendation, so a second switch always looked hand-edited and accused
    // the operator of discarding permissions they had never touched.
    const diverged = profileScopeDiff(editProfile, editScopes).modified
    setServerWantsPassword(false)
    if (diverged) {
      const ok = await confirm(
        tr('settings.mcpTokens.profileChangeEditConfirm').replace('{profile}', profileLabel(next)),
        tr('settings.mcpTokens.changeProfileTitle'),
        { confirmLabel: tr('settings.mcpTokens.useProfilePermissions'), cancelLabel: tr('settings.mcpTokens.keepCurrent') }
      )
      setEditProfile(next)
      if (!ok) return
    } else {
      setEditProfile(next)
    }
    // A scope the account cannot grant is ticked only when the token already holds it.
    setEditScopes(scopesForProfile(next).filter(s => scopeLimits?.[s] === undefined || editing.scopes.includes(s)))
  }

  const openEdit = (t: TokenRow) => {
    setShowForm(false)
    setEditing(t)
    setEditName(t.name)
    setEditProfile(profileOrDefault(t.profile))
    setEditScopes(t.scopes.filter((s): s is McpScope => (MCP_SCOPES as readonly string[]).includes(s)))
    setEditExpiry('keep')
    setEditDate('')
    setEditPassword('')
    setEditIncludeShared(t.includeSharedProjects === true)
    setEditAllowlist([...(t.projectAllowlist ?? [])])
    setEditError(null)
    setServerWantsPassword(false)
  }

  const closeEdit = () => {
    setEditing(null)
    setEditPassword('')
    setEditError(null)
  }

  const saveEdit = async () => {
    if (!editing || saving) return
    setSaving(true)
    setEditError(null)
    try {
      const body: Record<string, unknown> = { name: editName }
      if (editScopesChanged) body.scopes = editScopes
      if (editProfileChanged) body.profile = editProfile === 'custom' ? null : editProfile
      const expiry = expiryPayload(editExpiry, editDate)
      if (expiry !== undefined) body.expiry = expiry
      if (editSharedChanged) {
        body.includeSharedProjects = editIncludeShared
        body.projectAllowlist = editAllowlist
      }
      if (editNeedsPassword) body.password = editPassword

      const r = await fetch(`/api/users/${userId}/mcp-tokens/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const err = await readApiError(r, tr('settings.mcpTokens.saveFailed'))
        if (err.body?.passwordRequired) setServerWantsPassword(true)
        // Keep the panel populated so nothing is re-chosen.
        setEditError(err.message)
        return
      }
      const saved = { profile: editProfile, scopes: [...editScopes], name: editName }
      const changedWhatThePackSays = editScopesChanged || editProfileChanged
      closeEdit()
      await load()
      if (changedWhatThePackSays) setReExport(saved)
    } catch (e) {
      setEditError(toApiError(e, tr('settings.mcpTokens.saveFailed')).message)
    } finally {
      setSaving(false)
    }
  }

  const create = async () => {
    if (creating) return // a double-submit must not mint two tokens
    setCreating(true)
    setFormError(null)
    try {
      const r = await fetch(`/api/users/${userId}/mcp-tokens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, scopes, expiresInDays, password,
          // `custom` means "no profile", which is what every pre-existing row
          // already reads as. Storing the literal string would make the absence
          // of a choice indistinguishable from choosing Custom.
          profile: profile === 'custom' ? null : profile,
          // Sent only with sharing in force, so the request is the one before sharing otherwise.
          ...(sharingOn ? { includeSharedProjects: includeShared, projectAllowlist: allowlist } : {}),
        }),
      })
      if (!r.ok) {
        // Keep the form populated so the operator does not retype everything.
        setFormError((await readApiError(r, tr('settings.mcpTokens.createFailed'))).message)
        return
      }
      const data = await r.json()
      setMinted(data.plaintext)
      setMintedShape({ profile, scopes: [...scopes], name })
      setShowForm(false)
      resetForm()
      await load()
    } catch (e) {
      setFormError(toApiError(e, tr('settings.mcpTokens.createFailed')).message)
    } finally {
      setCreating(false)
    }
  }

  const remove = async (t: TokenRow) => {
    const mutes = muteReviewLine(t, tr)
    const confirmed = await dangerConfirm(
      tr('settings.mcpTokens.deleteConfirm').replace('{name}', t.name).replace('{prefix}', t.tokenPrefix).replace('{mutes}', mutes ? `\n\n${mutes}` : ''),
      tr('settings.mcpTokens.deleteTitle'),
    )
    if (!confirmed) return
    try {
      const r = await fetch(`/api/users/${userId}/mcp-tokens/${t.id}`, { method: 'DELETE' })
      if (!r.ok) {
        await alertError((await readApiError(r, tr('settings.mcpTokens.deleteFailed'))).message, tr('settings.mcpTokens.deleteTitle'))
        return
      }
      // The edit panel may be open on the row that just stopped existing.
      if (editing?.id === t.id) closeEdit()
      await load()
    } catch (e) {
      await alertError(toApiError(e, tr('settings.mcpTokens.deleteFailed')).message, tr('settings.mcpTokens.deleteTitle'))
    }
  }

  const copy = async (text: string, which: 'token' | 'snippet') => {
    try {
      await copyText(text)
      setCopied(which)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      await alertError(tr('settings.mcpTokens.copyFailed'), tr('settings.mcpTokens.copyTitle'))
    }
  }

  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <div>
          <h3 className={styles.sectionTitle}>
            <KeyRound size={16} /> {tr('settings.mcpTokens.serverTitle')}
            <WikiInfoButton
              target="https://github.com/samugit83/redamon/wiki/MCP-Server"
              title={tr('settings.mcpTokens.openServerWiki')}
            />
            <WikiInfoButton
              target="https://github.com/samugit83/redamon/wiki/MCP-API-Reference"
              title={tr('settings.mcpTokens.openApiWiki')}
              icon={Braces}
            />
          </h3>
          <p className={styles.sectionDescription}>
            <strong>{tr('settings.mcpTokens.inbound')}</strong> {tr('settings.mcpTokens.inboundDescription')}
            {tr('settings.mcpTokens.outboundSummary')}
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            className={styles.secondaryBtn}
            title={tr('settings.mcpTokens.generateOnboardingTitle')}
            onClick={() => setOnboarding({ profile: null, scopes: [...DEFAULT_MCP_SCOPES] })}
          >
            <GraduationCap size={14} /> {tr('settings.mcpTokens.agentOnboarding')}
          </button>
          <button className={styles.secondaryBtn} onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} /> {tr('settings.mcpTokens.refresh')}
          </button>
          <Tooltip
            content={tr('settings.mcpTokens.createOnlyForSelf')}
            position="bottom"
            maxWidth={280}
            disabled={!viewingOtherUser}
          >
            <button
              className={styles.primaryBtn}
              onClick={() => { closeEdit(); setShowForm(true); resetForm() }}
              disabled={!canMint || showForm}
            >
              <Plus size={14} /> {tr('settings.mcpTokens.newToken')}
            </button>
          </Tooltip>
        </div>
      </div>

      {viewingOtherUser && (
        <div className={styles.noticeBanner}>
          <ShieldAlert size={14} />
          <span>
            {tr('settings.mcpTokens.viewingOtherUser')}
            
          </span>
        </div>
      )}

      {reExport && (
        <div className={styles.noticeBanner}>
          <GraduationCap size={14} />
          <span>
            {tr('settings.mcpTokens.onboardingOutOfDate').replace('{name}', reExport.name)}
          </span>
          <button
            className={styles.linkBtn}
            onClick={() => {
              setOnboarding({
                profile: reExport.profile === 'custom' ? null : reExport.profile,
                scopes: reExport.scopes,
                name: reExport.name,
              })
              setReExport(null)
            }}
          >
            {tr('settings.mcpTokens.reExportOnboarding')}
          </button>
          <button className={styles.linkBtn} onClick={() => setReExport(null)}>{tr('settings.mcpTokens.dismiss')}</button>
        </div>
      )}

      {minted && (
        <div className={styles.revealPanel}>
          <div className={styles.revealHeader}>
            <AlertTriangle size={15} />
            <strong>{tr('settings.mcpTokens.copyTokenNow')}</strong>
          </div>
          <div className={styles.revealRow}>
            <code className={styles.revealToken}>{minted}</code>
            <button className={styles.secondaryBtn} onClick={() => void copy(minted, 'token')}>
              {copied === 'token' ? <Check size={14} /> : <Copy size={14} />} {tr('settings.mcpTokens.copyTitle')}
            </button>
          </div>
          <p className={styles.muted}>{tr('settings.mcpTokens.pasteIntoClient')}</p>
          <div className={styles.revealRow}>
            <pre className={styles.snippet}>{clientSnippet(minted)}</pre>
            <button className={styles.secondaryBtn} onClick={() => void copy(clientSnippet(minted), 'snippet')}>
              {copied === 'snippet' ? <Check size={14} /> : <Copy size={14} />} {tr('settings.mcpTokens.copyTitle')}
            </button>
          </div>
          {mintedShape && (
            <>
              <p className={styles.muted}>
                {tr('settings.mcpTokens.teachAgent')}
              </p>
              <button
                className={styles.secondaryBtn}
                onClick={() => setOnboarding({
                  profile: mintedShape.profile === 'custom' ? null : mintedShape.profile,
                  scopes: mintedShape.scopes,
                  name: mintedShape.name,
                })}
              >
                <GraduationCap size={14} /> {tr('settings.mcpTokens.exportOnboarding')}
              </button>
            </>
          )}
          <button className={styles.linkBtn} onClick={() => setMinted(null)}>{tr('settings.mcpTokens.savedDismiss')}</button>
        </div>
      )}

      {showForm && (
        <div className={styles.formBlock}>
          <div className={`${styles.formHeader} ${styles.stickyFormHeader}`}>
            <div>
              <h4 className={styles.formTitle}>{tr('settings.mcpTokens.newAccessToken')}</h4>
              <p className={styles.formSubtitle}>
                {tr('settings.mcpTokens.nameHint')}
              </p>
            </div>
            <div className={styles.formHeaderActions}>
              <button
                className={styles.secondaryBtn}
                onClick={() => { setShowForm(false); resetForm() }}
                disabled={creating}
              >
                {tr('settings.mcpTokens.cancel')}
              </button>
              <button className={styles.primaryBtn} onClick={() => void create()} disabled={creating}>
                {creating ? <Loader2 className={styles.spin} size={14} /> : <Plus size={14} />} {tr('settings.mcpTokens.createToken')}
              </button>
            </div>
          </div>

          {formError && <div className={styles.errorBanner}>{formError}</div>}

          <div className={styles.formBody}>
            <div className={`formGroup ${styles.field}`}>
              <label className="formLabel" htmlFor="mcpTokenName">{tr('settings.mcpTokens.name')}</label>
              <input
                id="mcpTokenName"
                className={`textInput ${styles.control}`}
                value={name}
                maxLength={64}
                placeholder={tr('settings.mcpTokens.namePlaceholder')}
                onChange={e => setName(e.target.value)}
              />
            </div>

            <div className={`formGroup ${styles.field}`}>
              <label className="formLabel" htmlFor="mcpTokenProfile">{tr('settings.mcpTokens.agentProfile')}</label>
              <select
                id="mcpTokenProfile"
                className={`select ${styles.control}`}
                value={profile}
                onChange={e => void changeProfile(e.target.value as ProfileId)}
              >
                {profileList.map(p => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
              <span className="formHint">
                {profileBlurb(profile)} {tr('settings.mcpTokens.profileHint')}
              </span>
            </div>

            <div className={`formGroup ${styles.field}`}>
              <label className="formLabel" htmlFor="mcpTokenExpiry">{tr('settings.mcpTokens.expires')}</label>
              <select
                id="mcpTokenExpiry"
                className={`select ${styles.control}`}
                value={String(expiresInDays)}
                aria-describedby={tokenQuota ? 'mcpTokenQuotaHint' : undefined}
                onChange={e => setExpiresInDays(e.target.value === 'never' ? 'never' : Number(e.target.value))}
              >
                {mintOptions.map(o => (
                  <option key={String(o.value)} value={String(o.value)}>{o.label}</option>
                ))}
              </select>
              {tokenQuota && (
                <span id="mcpTokenQuotaHint" className="formHint">
                  {maxExpiryDays !== null && (mintOptions.length
                    ? tr('settings.mcpTokens.expiryLimit').replace('{days}', String(maxExpiryDays)) + ' '
                    : tr('settings.mcpTokens.expiryLimitTooShort').replace('{days}', String(maxExpiryDays)) + ' ')}
                  {tokenQuota.maxMcpTokens !== null && tr('settings.mcpTokens.tokensInUse').replace('{active}', String(tokenQuota.active)).replace('{maximum}', String(tokenQuota.maxMcpTokens))}
                </span>
              )}
            </div>

            <ScopeChecklist selected={scopes} onToggle={toggleScope} profile={profile} loopOff={!loopOn} limits={scopeLimits} />

            {sharingOn && (
              <SharedProjectsField
                idPrefix="mcpToken"
                include={includeShared}
                allowlist={allowlist}
                onChange={(include, ids) => { setIncludeShared(include); setAllowlist(ids) }}
              />
            )}

            <div className={`formGroup ${styles.field}`}>
              <label className="formLabel" htmlFor="mcpTokenPassword">{tr('settings.mcpTokens.confirmPassword')}</label>
              <input
                id="mcpTokenPassword"
                type="password"
                className={`textInput ${styles.control}`}
                value={password}
                autoComplete="current-password"
                onChange={e => setPassword(e.target.value)}
              />
              <span className="formHint">
                {tr('settings.mcpTokens.createPasswordHint')}
              </span>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className={styles.formBlock}>
          <div className={`${styles.formHeader} ${styles.stickyFormHeader}`}>
            <div>
              <h4 className={styles.formTitle}>{tr('settings.mcpTokens.editToken')}</h4>
              <p className={styles.formSubtitle}>
                <code className={styles.prefix}>{editing.tokenPrefix}…</code> {tr('settings.mcpTokens.changesApplyNextCall')}
              </p>
            </div>
            <div className={styles.formHeaderActions}>
              <button className={styles.secondaryBtn} onClick={closeEdit} disabled={saving}>
                {tr('settings.mcpTokens.cancel')}
              </button>
              <button
                className={styles.primaryBtn}
                onClick={() => void saveEdit()}
                disabled={
                  saving || !editDirty || !editName.trim() || editScopes.length === 0 ||
                  (editExpiry === 'date' && !editDate) ||
                  (editNeedsPassword && !canMint)
                }
              >
                {saving ? <Loader2 className={styles.spin} size={14} /> : <Check size={14} />} {tr('settings.mcpTokens.saveChanges')}
              </button>
            </div>
          </div>

          {editing.revokedAt && (
            <div className={styles.noticeBanner}>
              <ShieldAlert size={14} />
              <span>{tr('settings.mcpTokens.revokedEditNotice')}</span>
            </div>
          )}

          {editError && <div className={styles.errorBanner}>{editError}</div>}

          <div className={styles.formBody}>
            <div className={`formGroup ${styles.field}`}>
              <label className="formLabel" htmlFor="mcpEditName">{tr('settings.mcpTokens.name')}</label>
              <input
                id="mcpEditName"
                className={`textInput ${styles.control}`}
                value={editName}
                maxLength={64}
                onChange={e => setEditName(e.target.value)}
              />
            </div>

            <div className={`formGroup ${styles.field}`}>
              <label className="formLabel" htmlFor="mcpEditProfile">{tr('settings.mcpTokens.agentProfile')}</label>
              <select
                id="mcpEditProfile"
                className={`select ${styles.control}`}
                value={editProfile}
                disabled={!!editing.revokedAt}
                onChange={e => void changeEditProfile(e.target.value as ProfileId)}
              >
                {profileList.map(p => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
              <span className="formHint">{profileBlurb(editProfile)}</span>
            </div>

            <div className={`formGroup ${styles.field}`}>
              <label className="formLabel" htmlFor="mcpEditExpiry">{tr('settings.mcpTokens.expires')}</label>
              <select
                id="mcpEditExpiry"
                className={`select ${styles.control}`}
                value={editExpiry}
                disabled={!!editing.revokedAt}
                onChange={e => { setEditExpiry(e.target.value as EditExpiry); setServerWantsPassword(false) }}
              >
                <option value="keep">
                  {editing.expiresAt
                    ? tr('settings.mcpTokens.keepCurrentDate').replace('{state}', tokenState(editing) === 'expired' ? tr('settings.mcpTokens.expired') + ' ' : '').replace('{date}', fmtDate(editing.expiresAt, locale) ?? '')
                    : tr('settings.mcpTokens.keepCurrentNoExpiry')}
                </option>
                {editExpiryPresets(maxExpiryDays).map(o => (
                  <option key={o.value} value={o.value}>{expiryLabel(o.label)}</option>
                ))}
              </select>
              {editExpiry === 'now' && (
                <span className="formHint">
                  {tr('settings.mcpTokens.expireNowHint')}
                  {muteReviewLine(editing, tr) && <> {muteReviewLine(editing, tr)}</>}
                </span>
              )}
            </div>

            {editExpiry === 'date' && (
              <div className={`formGroup ${styles.field}`}>
                <label className="formLabel" htmlFor="mcpEditDate">{tr('settings.mcpTokens.expiryDate')}</label>
                <input
                  id="mcpEditDate"
                  type="date"
                  className={`textInput ${styles.control}`}
                  value={editDate}
                  min={todayIso()}
                  max={maxExpiryDays !== null ? new Date(Date.now() + maxExpiryDays * DAY_MS).toISOString().slice(0, 10) : undefined}
                  onChange={e => setEditDate(e.target.value)}
                />
                <span className="formHint">
                  {tr('settings.mcpTokens.expiryDateHint')}
                  {maxExpiryDays !== null && ` ${tr('settings.mcpTokens.expiryLimit').replace('{days}', String(maxExpiryDays))}`}
                </span>
              </div>
            )}

            <ScopeChecklist
              selected={editScopes}
              disabled={!!editing.revokedAt}
              profile={editProfile}
              loopOff={!loopOn}
              limits={scopeLimits}
              onToggle={s => {
                setEditScopes(prev => (prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]))
                setServerWantsPassword(false)
              }}
            />

            {sharingOn && (
              <SharedProjectsField
                idPrefix="mcpEdit"
                include={editIncludeShared}
                allowlist={editAllowlist}
                disabled={!!editing.revokedAt}
                onChange={(include, ids) => {
                  setEditIncludeShared(include)
                  setEditAllowlist(ids)
                  setServerWantsPassword(false)
                }}
              />
            )}

            {editScopesChanged && profileScopeDiff(editProfile, editScopes).modified && (
              <div className={styles.noticeBanner}>
                <ShieldAlert size={14} />
                <span>
                  {tr('settings.mcpTokens.profileMismatch').replace('{profile}', profileLabel(editProfile))}
                </span>
              </div>
            )}

            {editNeedsPassword && !canMint && (
              <div className={styles.noticeBanner}>
                <ShieldAlert size={14} />
                <span>
                  {tr('settings.mcpTokens.editPermissionNotice')}
                </span>
              </div>
            )}

            {editNeedsPassword && canMint && (
              <div className={`formGroup ${styles.field}`}>
                <label className="formLabel" htmlFor="mcpEditPassword">{tr('settings.mcpTokens.confirmPassword')}</label>
                <input
                  id="mcpEditPassword"
                  type="password"
                  className={`textInput ${styles.control}`}
                  value={editPassword}
                  autoComplete="current-password"
                  onChange={e => setEditPassword(e.target.value)}
                />
                <span className="formHint">
                  {tr('settings.mcpTokens.passwordStepUpHint')}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {loading && (
        <div className={styles.skeleton} aria-busy="true" aria-label={tr('settings.mcpTokens.loadingTokens')}>
          <div className={styles.skeletonRow} />
          <div className={styles.skeletonRow} />
        </div>
      )}

      {!loading && loadError && (
        <div className={styles.errorBanner}>
          <AlertTriangle size={14} /> {loadError}
          <button className={styles.linkBtn} onClick={() => void load()}>{tr('settings.mcpTokens.retry')}</button>
        </div>
      )}

      {!loading && !loadError && tokens.length === 0 && (
        <div className={styles.empty}>
          <p>{tr('settings.mcpTokens.noTokens')}</p>
          <p className={styles.muted}>
            {tr('settings.mcpTokens.noTokensHint')}
          </p>
        </div>
      )}

      <AgentOnboardingModal
        userId={userId}
        isOpen={onboarding !== null}
        onClose={() => setOnboarding(null)}
        initialProfile={onboarding?.profile ?? null}
        initialScopes={onboarding?.scopes ?? [...DEFAULT_MCP_SCOPES]}
        tokenName={onboarding?.name}
        loopOn={loopOn}
        limits={scopeLimits}
      />

      {!loading && !loadError && tokens.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{tr('settings.mcpTokens.name')}</th>
                <th>{tr('settings.mcpTokens.token')}</th>
                <th>{tr('settings.mcpTokens.permissions')}</th>
                <th>{tr('settings.mcpTokens.created')}</th>
                <th>{tr('settings.mcpTokens.expires')}</th>
                <th>{tr('settings.mcpTokens.lastUsed')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tokens.map(t => {
                const state = tokenState(t)
                return (
                  <tr key={t.id} className={state === 'active' ? '' : styles.deadRow}>
                    <td className={styles.nameCell}>
                      <span className={styles.cellTitle}>{t.name}</span>
                      {state !== 'active' && (
                        <span className={styles.deadTag}>{tr(`settings.mcpTokens.state.${state}`)}</span>
                      )}
                    </td>
                    <td><code className={styles.prefix}>{t.tokenPrefix}…</code></td>
                    <td className={styles.permsCell}>
                      {t.scopes.map(s => (
                        <span key={s} className={styles.tag}>{s}</span>
                      ))}
                    </td>
                    <td>{fmtDate(t.createdAt, locale)}</td>
                    <td>{fmtDate(t.expiresAt, locale) ?? <span className={styles.muted}>{tr('settings.mcpTokens.never')}</span>}</td>
                    <td>{fmtDate(t.lastUsedAt, locale) ?? <span className={styles.muted}>{tr('settings.mcpTokens.neverUsed')}</span>}</td>
                    <td className={styles.actionsCell}>
                      <Menu
                        align="right"
                        ariaLabel={tr('settings.mcpTokens.actionsFor').replace('{name}', t.name)}
                        trigger={<span className={styles.rowMenuBtn}><MoreVertical size={16} /></span>}
                      >
                        <MenuItem
                          icon={<GraduationCap size={14} />}
                          onClick={() => setOnboarding({
                            profile: profileOrDefault(t.profile),
                            scopes: t.scopes.filter((x): x is McpScope =>
                              (MCP_SCOPES as readonly string[]).includes(x)),
                            name: t.name,
                          })}
                        >
                          {tr('settings.mcpTokens.onboard')}
                        </MenuItem>
                        <MenuItem
                          icon={<Pencil size={14} />}
                          onClick={() => openEdit(t)}
                          disabled={editing?.id === t.id}
                        >
                          {tr('settings.mcpTokens.edit')}
                        </MenuItem>
                        <MenuItem
                          icon={<Trash2 size={14} />}
                          destructive
                          onClick={() => void remove(t)}
                        >
                          {tr('settings.mcpTokens.delete')}
                        </MenuItem>
                      </Menu>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
