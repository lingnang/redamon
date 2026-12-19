'use client'

import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { ListChecks, Undo2 } from 'lucide-react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { ApiError, fetchJson, toApiError } from '@/lib/apiError'
import { invalidatePermissions, readOwnPermissions, useOwnPermissionsSync } from '@/hooks/useOwnPermissions'
import type { PermissionId } from '@/lib/authz/permissions'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { EffectivePermissions } from './EffectivePermissions'
import { PermissionPicker } from './PermissionPicker'
import { SetPermissionsModal } from './SetPermissionsModal'
import {
  DEFAULT_MEMBER_SET, FULL_ADMIN_PROFILE, changeBody, draftChanges, draftOf, givableFrom, givingOf, heldDiff, notGivable,
  offeredMemberSets, permissionsUrl, previewOf, profileAssignable, profileOf, setInForceText, stepUpNeeded,
  type AccountPermissionsView, type Draft, type DraftChanges, type OverrideEffect, type OverrideView, type SetList, type SetOption,
} from './permissionModel'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from './UserPermissions.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface UserPermissionsPanelProps {
  user: { id: string; name: string; email: string }
  /** The signed-in person: what they hold decides what they may give. */
  selfId: string
  /** A change was saved: the list may show it. */
  onChanged?: () => void
}

interface Loaded {
  target: AccountPermissionsView
  me: AccountPermissionsView
  givable: ReadonlySet<PermissionId>
  /** Member sets; an error is shown in their section, the rest of the panel still works. */
  sets: SetList | ApiError
  /** Admin targets only. */
  profiles: SetList | ApiError | null
}

type State =
  | { kind: 'loading' }
  | { kind: 'denied'; error: ApiError }
  | { kind: 'error'; message: string }
  | ({ kind: 'ready' } & Loaded)

interface PutAnswer {
  changed: boolean
  added?: string[]
  removed?: string[]
  signedOut?: boolean
}

const JSON_HEADERS = { 'Content-Type': 'application/json' }
const MAX_REASON = 500

async function listOf(url: string, fallback: string): Promise<SetList | ApiError> {
  try {
    return await fetchJson<SetList>(url, undefined, fallback)
  } catch (err) {
    return toApiError(err, fallback)
  }
}

// What the person may give comes from their own cached permissions, shared with every reader.
async function load(userId: string, selfId: string, client: QueryClient, errors: { readAccount: string; listSets: string; listProfiles: string }): Promise<Loaded> {
  const [target, me] = await Promise.all([
    fetchJson<AccountPermissionsView>(permissionsUrl(userId), undefined, errors.readAccount),
    readOwnPermissions(client, selfId),
  ])
  const [sets, profiles] = await Promise.all([
    listOf('/api/admin/permission-sets', errors.listSets),
    target.accountType === 'admin' ? listOf('/api/admin/admin-profiles', errors.listProfiles) : Promise.resolve(null),
  ])
  return { target, me, givable: givableFrom(me.explain), sets, profiles }
}

function ListError({ error }: { error: ApiError }) {
  const permission = forbiddenPermission(error)
  return permission ? <ForbiddenNotice permission={permission} /> : <div className={pageStyles.error} role="alert">{error.message}</div>
}

const localTime = (iso: string, locale: 'en' | 'zh-CN') => new Date(iso).toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')
const overrideText = (o: OverrideView, labels: { grant: string; deny: string; until: string; noExpiry: string }, locale: 'en' | 'zh-CN') =>
  `${o.effect === 'grant' ? labels.grant : labels.deny} ${o.permission}${o.expiresAt ? ` ${labels.until} ${localTime(o.expiresAt, locale)}` : `, ${labels.noExpiry}`}${o.reason ? ` (${o.reason})` : ''}`

/**
 * One account's permissions on the Users page (step 3.13; PE-15, PE-16, UI-12): its member sets
 * (multi-select of built-in and custom sets), its overrides (a permission picked by area, grant or
 * deny, an optional expiry and reason), an admin's profile, and what it holds now with the
 * "because" lines. It mirrors the server's rules (step 3.11): a set, a grant or a profile holding
 * what the person does not hold is disabled with the reason; a change to an admin, or one giving a
 * cross-tenant tool, an exploitation approval, sessions or Kali exec, asks for the person's own
 * password first (the server's step-up). The server decides; its refusal is shown as it came.
 */
export function UserPermissionsPanel({ user, selfId, onChanged }: UserPermissionsPanelProps) {
  const { t, locale } = useI18n()
  const errors = useMemo(() => ({ readAccount: t('admin.couldNotReadPermissions'), listSets: t('admin.couldNotListPermissionSets'), listProfiles: t('admin.couldNotListAdminProfiles') }), [t])
  const uid = useId()
  const queryClient = useQueryClient()
  useOwnPermissionsSync()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [draft, setDraft] = useState<Draft>({ sets: [], overrides: [], profile: null })
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const [stepUp, setStepUp] = useState<{ body: Record<string, unknown>; why: string } | null>(null)
  const [viewing, setViewing] = useState<SetOption | null>(null)
  /** Effective permissions as saved, or as the form would leave them. */
  const [mode, setMode] = useState<'saved' | 'draft'>('saved')

  const [effect, setEffect] = useState<OverrideEffect>('grant')
  const [permission, setPermission] = useState<PermissionId | ''>('')
  const [expires, setExpires] = useState('')
  const [reason, setReason] = useState('')
  const [addError, setAddError] = useState('')

  const reload = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const loaded = await load(user.id, selfId, queryClient, errors)
      setDraft(draftOf(loaded.target))
      setState({ kind: 'ready', ...loaded })
    } catch (err) {
      const error = toApiError(err, t('admin.couldNotReadPermissions'))
      setState(error.status === 403 ? { kind: 'denied', error } : { kind: 'error', message: error.message })
    }
  }, [user.id, selfId, queryClient, t, errors])

  useEffect(() => {
    void reload()
  }, [reload])

  if (state.kind === 'loading') {
    return <p className={pageStyles.empty} role="status">{t('admin.loadingPermissions')}</p>
  }
  if (state.kind === 'denied') {
    const permissionNeeded = forbiddenPermission(state.error)
    return permissionNeeded ? <ForbiddenNotice permission={permissionNeeded} /> : (
      <div className={pageStyles.error} role="alert">
        {t('admin.cannotManageAccountPermissions')} {state.error.message}
      </div>
    )
  }
  if (state.kind === 'error') {
    return (
      <div className={pageStyles.errorState}>
        <div className={pageStyles.error} role="alert">{state.message}</div>
        <button type="button" className={pageStyles.actionButton} onClick={() => void reload()}>{t('admin.retry')}</button>
      </div>
    )
  }

  const { target, me, givable, sets, profiles } = state
  const setRows: SetOption[] = sets instanceof ApiError ? [] : sets.sets
  // Kept on screen while it is saved on the account, so it can be unticked (or ticked back before saving).
  const offered = offeredMemberSets(setRows, target.assignment.sets)
  const profileRows: SetOption[] = profiles && !(profiles instanceof ApiError) ? profiles.sets : []
  const defaultSet = sets instanceof ApiError ? null
    : setRows.find((s) => s.id === (sets.instanceDefaultSetId ?? DEFAULT_MEMBER_SET)) ?? null
  const gone = draft.sets.filter((id) => !setRows.some((s) => s.id === id))
  const expired = target.assignment.overrides.length - draftOf(target).overrides.length
  const liveDeny = (p: PermissionId) => draftOf(target).overrides.some((o) => o.permission === p && o.effect === 'deny')
  const preview = previewOf(target, draft, {
    sets: sets instanceof ApiError ? null : sets,
    profiles: profiles instanceof ApiError ? null : profiles,
  })
  const diff = preview ? heldDiff(target.explain, preview.explain) : null
  const edits = draftChanges(target, draft)
  const dirty = edits.count > 0
  /** A disabled or invited account holds nothing whatever its sets; they apply once it is active. */
  const inactive = (() => {
    for (const e of target.explain) for (const r of e.reasons) if (r.kind === 'inactive') return r.status
    return null
  })()
  const setInForceTextLocal = (set: Parameters<typeof setInForceText>[0]) => `${set.kind === 'admin' ? t('admin.adminProfile') : t('admin.set')} ${set.name} (${({ assigned: t('admin.assigned'), instance_default: t('admin.instanceDefaultNoSet'), default: t('admin.defaultNoSet'), dangling: t('admin.allAssignedSetsGone') })[set.via]})`
  const setName = (id: string) => setRows.find((s) => s.id === id)?.name ?? id
  const profileName = (id: string | null) => profileRows.find((p) => p.id === (id ?? FULL_ADMIN_PROFILE))?.name ?? id ?? t('admin.fullAdmin')
  const shownProfile = profileRows.find((p) => p.id === (draft.profile ?? FULL_ADMIN_PROFILE)) ?? null

  function discard() {
    setDraft(draftOf(target))
    setNotice('')
    setSaveError('')
    setAddError('')
  }

  function toggleSet(id: string, on: boolean) {
    setNotice('')
    setDraft((d) => ({ ...d, sets: on ? [...d.sets, id] : d.sets.filter((s) => s !== id) }))
  }

  function removeOverride(p: PermissionId) {
    setNotice('')
    setDraft((d) => ({ ...d, overrides: d.overrides.filter((o) => o.permission !== p) }))
  }

  function chooseEffect(next: OverrideEffect) {
    setEffect(next)
    if (next === 'grant' && permission && !givable.has(permission)) setPermission('')
  }

  function addOverride() {
    setAddError('')
    if (!permission) {
      setAddError(t('admin.choosePermission'))
      return
    }
    if (effect === 'grant' && !givable.has(permission)) {
      setAddError(t('admin.cannotGrantPermission').replace('{permission}', permission))
      return
    }
    let expiresAt: string | null = null
    if (expires) {
      const at = new Date(expires)
      if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) {
        setAddError(t('admin.expiryMustBeFuture'))
        return
      }
      expiresAt = at.toISOString()
    }
    if (reason.length > MAX_REASON) {
      setAddError(t('admin.reasonMaxLength').replace('{max}', String(MAX_REASON)))
      return
    }
    const added: OverrideView = { permission, effect, expiresAt, reason: reason.trim() || null }
    setNotice('')
    setDraft((d) => ({ ...d, overrides: [...d.overrides.filter((o) => o.permission !== permission), added] }))
    setPermission('')
    setExpires('')
    setReason('')
  }

  async function put(body: Record<string, unknown>, password?: string): Promise<void> {
    const answer = await fetchJson<PutAnswer>(permissionsUrl(user.id), {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(password ? { ...body, stepUpPassword: password } : body),
    }, t('admin.couldNotChangePermissions'))
    const added = answer.added?.length ?? 0
    const removed = answer.removed?.length ?? 0
    setNotice(!answer.changed ? t('admin.nothingChanged') : t(added === 1 ? 'admin.permissionSaved' : 'admin.permissionsSaved').replace('{added}', String(added)).replace('{removed}', String(removed)).replace('{signedOut}', answer.signedOut ? ` ${t('admin.accountSignedOutAfterPermissionRemoval')}` : ''))
    onChanged?.()
    setMode('saved')
    try {
      // The account changed may be the person's own: what they may give is read again.
      await invalidatePermissions(queryClient)
      const loaded = await load(user.id, selfId, queryClient, errors)
      setDraft(draftOf(loaded.target))
      setState({ kind: 'ready', ...loaded })
    } catch (err) {
      setSaveError(t('admin.permissionsSavedButReloadFailed').replace('{error}', toApiError(err, t('admin.readFailed')).message))
    }
  }

  async function save() {
    setSaveError('')
    setNotice('')
    const body = changeBody(target, draft)
    if (!body) {
      setNotice(t('admin.nothingToSave'))
      return
    }
    const giving = givingOf(target, draft, setRows, profileRows)
    const missing = notGivable(giving, givable)
    if (missing.length) {
      setSaveError(t('admin.canOnlyGiveHeldPermissions').replace('{permissions}', missing.join(', ')))
      return
    }
    const step = stepUpNeeded(target, giving)
    if (step) {
      setStepUp({
        body,
        why: step === 'admin'
          ? t('admin.adminPermissionsRequirePassword')
          : t('admin.permissionChangeRequiresPassword').replace('{permissions}', step.join(', ')),
      })
      return
    }
    setSaving(true)
    try {
      await put(body)
    } catch (err) {
      const error = toApiError(err, t('admin.couldNotChangePermissions'))
      if (error.code === 'step_up_required') setStepUp({ body, why: t('admin.confirmWithOwnPassword') })
      else setSaveError(error.message)
    } finally {
      setSaving(false)
    }
  }

  const profileId = `${uid}-profile`
  const ids = { effect: `${uid}-effect`, permission: `${uid}-permission`, expires: `${uid}-expires`, reason: `${uid}-reason` }

  return (
    <div className={styles.panel}>
      <p className={pageStyles.hint}>{user.name} ({user.email}), {target.accountType === 'admin' ? t('admin.admin') : t('admin.member')}.</p>
      {notice && <div className={pageStyles.success} role="status">{notice}</div>}
      {saveError && (
        <div className={pageStyles.errorState}>
          <div className={pageStyles.error} role="alert">{saveError}</div>
          <button type="button" className={pageStyles.actionButton} onClick={() => void reload()}>{t('admin.reload')}</button>
        </div>
      )}

      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>{t('admin.memberPermissionSets')}</legend>
        {sets instanceof ApiError ? <ListError error={sets} /> : (
          <>
            <span className={pageStyles.hint}>
              {draft.sets.length === 0
                ? t('admin.noneTickedDefaultSet').replace('{default}', defaultSet ? `, ${defaultSet.name}` : '')
                : t('admin.accountHoldsAllTickedSets')}
            </span>
            {offered.map((s, i) => {
              const assigned = target.assignment.sets.includes(s.id)
              const missing = assigned ? [] : notGivable(s.permissions, givable)
              const refused = missing.length > 0 && !draft.sets.includes(s.id)
              const hint = `${uid}-set-${i}`
              return (
                <div key={s.id} className={styles.setRow}>
                <div className={styles.item}>
                  <label className={styles.choice}>
                    <input
                      type="checkbox"
                      checked={draft.sets.includes(s.id)}
                      disabled={refused || saving}
                      onChange={(e) => toggleSet(s.id, e.target.checked)}
                      aria-describedby={hint}
                    />
                    <span>
                      {s.name}
                      {s.instanceDefault && <span className={styles.tag}>{t('admin.instanceDefault')}</span>}
                      {!s.builtin && <span className={styles.tag}>{t('admin.custom')}</span>}
                      {s.id === DEFAULT_MEMBER_SET && <span className={styles.tag}>{t('admin.noLongerOffered')}</span>}
                    </span>
                  </label>
                  <span id={hint} className={styles.description}>
                    {s.id === DEFAULT_MEMBER_SET
                      ? t('admin.defaultSetRedTeamHint')
                      : s.description ?? t('admin.permissionsCount').replace('{count}', String(s.permissions.length))}
                    {refused && <span className={styles.refusal}> {t('admin.youDoNotHoldPermissions').replace('{permissions}', missing.join(', '))}</span>}
                  </span>
                </div>
                <ViewSetButton set={s} onView={setViewing} />
                </div>
              )
            })}
            {gone.map((id) => (
              <label key={id} className={styles.choice}>
                <input type="checkbox" checked onChange={() => toggleSet(id, false)} disabled={saving} />
                <span>{id}（{t('admin.setNoLongerExists')}）</span>
              </label>
            ))}
          </>
        )}
      </fieldset>

      <fieldset className={styles.section}>
        <legend className={styles.sectionTitle}>{t('admin.overrides')}</legend>
        {draft.overrides.length === 0 ? <p className={styles.description}>{t('admin.noOverrides')}</p> : (
          <ul className={styles.list} aria-label={t('admin.overrides')}>
            {draft.overrides.map((o) => {
              const liftRefused = o.effect === 'deny' && liveDeny(o.permission) && !givable.has(o.permission)
              return (
                <li key={o.permission} className={styles.row}>
                  <span>
                    {o.effect === 'grant' ? t('admin.grant') : t('admin.deny')} <code className={styles.permission}>{o.permission}</code>
                    {o.expiresAt ? ` ${t('admin.until')} ${localTime(o.expiresAt, locale)}` : `, ${t('admin.noExpiry')}`}
                    {o.reason ? `: ${o.reason}` : ''}
                    {liftRefused && <span className={styles.refusal}> {t('admin.cannotLiftDeny')}</span>}
                  </span>
                  <button
                    type="button"
                    className={pageStyles.actionButton}
                    disabled={liftRefused || saving}
                    aria-label={`${t('admin.removeOverrideOf')} ${o.permission}`}
                    onClick={() => removeOverride(o.permission)}
                  >
                    {t('admin.remove')}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {expired > 0 && (
          <span className={pageStyles.hint}>
            {t('admin.expiredOverridesNotListed').replace('{count}', String(expired))}
          </span>
        )}
        <div className={styles.grid}>
          <div className={pageStyles.field}>
            <label className={pageStyles.label} htmlFor={ids.effect}>{t('admin.effect')}</label>
            <select id={ids.effect} className={pageStyles.select} value={effect} onChange={(e) => chooseEffect(e.target.value === 'deny' ? 'deny' : 'grant')}>
              <option value="grant">{t('admin.grant')}</option>
              <option value="deny">{t('admin.deny')}</option>
            </select>
          </div>
          <div className={pageStyles.field}>
            <label className={pageStyles.label} htmlFor={ids.expires}>{t('admin.expiresOptional')}</label>
            <input id={ids.expires} type="datetime-local" className={pageStyles.input} value={expires} onChange={(e) => setExpires(e.target.value)} />
          </div>
        </div>
        <PermissionPicker
          id={ids.permission}
          label={t('admin.permission')}
          accountType={target.accountType}
          effect={effect}
          givable={givable}
          exclude={new Set(draft.overrides.map((o) => o.permission))}
          value={permission}
          onChange={setPermission}
        />
        <div className={pageStyles.field}>
          <label className={pageStyles.label} htmlFor={ids.reason}>{t('admin.reasonOptional')}</label>
          <input id={ids.reason} className={pageStyles.input} value={reason} maxLength={MAX_REASON} onChange={(e) => setReason(e.target.value)} />
        </div>
        {addError && <div className={pageStyles.error} role="alert">{addError}</div>}
        <div className={pageStyles.actions}>
          <button type="button" className={pageStyles.actionButton} onClick={addOverride} disabled={saving}>{t('admin.addOverride')}</button>
        </div>
      </fieldset>

      {target.accountType === 'admin' && (
        <fieldset className={styles.section}>
          <legend className={styles.sectionTitle}>{t('admin.adminProfile')}</legend>
          {profiles instanceof ApiError ? <ListError error={profiles} /> : (
            <div className={pageStyles.field}>
              <label className={pageStyles.label} htmlFor={profileId}>{t('admin.profile')}</label>
              <div className={styles.inlineRow}>
              <select
                id={profileId}
                className={pageStyles.select}
                value={draft.profile ?? FULL_ADMIN_PROFILE}
                disabled={saving}
                aria-describedby={`${profileId}-hint`}
                onChange={(e) => {
                  const next = e.target.value
                  setNotice('')
                  // No profile recorded already means Full admin: choosing it changes nothing.
                  setDraft((d) => ({ ...d, profile: next === FULL_ADMIN_PROFILE && profileOf(target) === null ? null : next }))
                }}
              >
                {profileRows.map((p) => {
                  const refused = p.id !== (profileOf(target) ?? FULL_ADMIN_PROFILE) && !profileAssignable(me, givable, p.permissions)
                  return (
                    <option key={p.id} value={p.id} disabled={refused}>
                      {p.name}{refused ? ` (${t('admin.profileOutsideOwnPermissions')})` : ''}
                    </option>
                  )
                })}
              </select>
              {shownProfile && <ViewSetButton set={shownProfile} onView={setViewing} />}
              </div>
              <span id={`${profileId}-hint`} className={pageStyles.hint}>
                {t('admin.profileAssignRule')}
              </span>
            </div>
          )}
        </fieldset>
      )}

      <section className={styles.section} aria-labelledby={`${uid}-effective`}>
        <h3 id={`${uid}-effective`} className={styles.sectionTitle}>{t('admin.effectivePermissions')}</h3>
        <div className={styles.segmented} role="group" aria-label={t('admin.whichPermissionsToShow')}>
          <button type="button" className={styles.segment} aria-pressed={mode === 'saved'} onClick={() => setMode('saved')}>
            {t('admin.saved')}
          </button>
          <button type="button" className={styles.segment} aria-pressed={mode === 'draft'} onClick={() => setMode('draft')}>
            {t('admin.withYourChanges')}
            {diff && diff.gained.length + diff.lost.length > 0 && (
              <span className={styles.segmentBadge}>+{diff.gained.length} / −{diff.lost.length}</span>
            )}
          </button>
        </div>
        {mode === 'saved' ? (
          <>
            <span className={pageStyles.hint}>
              {t('admin.inForceNow').replace('{sets}', target.sets.map(setInForceTextLocal).join('；') || t('admin.nothing'))}
            </span>
            <EffectivePermissions explain={target.explain} />
          </>
        ) : preview && diff ? (
          <>
            <span className={pageStyles.hint}>
              {inactive
                ? t('admin.inactiveAccountPreview').replace('{status}', inactive)
                : ''}
              {dirty
                ? t('admin.afterSavingPreview').replace('{sets}', preview.sets.map(setInForceTextLocal).join('；') || t('admin.nothing'))
                : t('admin.noUnsavedChangesSaved')}{' '}
              {t('admin.previewServerDecides')}
            </span>
            <EffectivePermissions explain={preview.explain} changes={{ gained: new Set(diff.gained), lost: new Set(diff.lost) }} />
          </>
        ) : (
          <p className={pageStyles.hint}>{t('admin.noPreviewSetListFailed')}</p>
        )}
      </section>

      {dirty && <ReviewChanges uid={uid} edits={edits} diff={diff} inactive={inactive} setName={setName} profileName={profileName} />}

      <div className={styles.saveBar}>
        <span className={styles.saveSummary} aria-live="polite">
          {dirty ? (
            <>
              <strong>{t('admin.unsavedChangesCount').replace('{count}', String(edits.count))}</strong>
              {diff && (
                <>
                  {' · '}
                  <span className={styles.gainText}>+{diff.gained.length}</span>
                  {' / '}
                  <span className={styles.lossText}>−{diff.lost.length}</span> {t('admin.permissions')}
                </>
              )}
            </>
          ) : t('admin.noUnsavedChanges')}
        </span>
        <div className={styles.saveActions}>
          <button type="button" className={pageStyles.actionButton} onClick={discard} disabled={!dirty || saving}>
            <Undo2 size={14} /> {t('admin.discardChanges')}
          </button>
          <button type="button" className="primaryButton" onClick={() => void save()} disabled={saving}>
            {saving ? t('admin.saving') : t('admin.savePermissions')}
          </button>
        </div>
      </div>

      <SetPermissionsModal set={viewing} all={viewing?.kind === 'admin' ? profileRows : offered} onClose={() => setViewing(null)} />

      <StepUpModal
        isOpen={stepUp !== null}
        title={t('admin.confirmWithYourPassword')}
        message={stepUp?.why ?? ''}
        confirmLabel={t('admin.savePermissions')}
        onConfirm={async (password) => {
          if (!stepUp) return
          await put(stepUp.body, password)
        }}
        onClose={() => setStepUp(null)}
      />
    </div>
  )
}

/** "N permissions" on a set's row: opens the set's contents. */
function ViewSetButton({ set, onView }: { set: SetOption; onView: (set: SetOption) => void }) {
  const { t } = useI18n()
  const count = t('admin.permissionsCount').replace('{count}', String(set.permissions.length))
  return (
    <button
      type="button"
      className={`${pageStyles.actionButton} ${styles.viewButton}`}
      aria-label={`${count} in ${set.name}`}
      onClick={() => onView(set)}
    >
      <ListChecks size={14} /> {count}
    </button>
  )
}

/** What the form changed, and what saving it does to the permissions held: shown before saving. */
function ReviewChanges({ uid, edits, diff, inactive, setName, profileName }: {
  uid: string
  edits: DraftChanges
  diff: { gained: PermissionId[]; lost: PermissionId[] } | null
  /** The account's status when it is not active. */
  inactive: string | null
  setName: (id: string) => string
  profileName: (id: string | null) => string
}) {
  const { t, locale } = useI18n()
  const overrideLabels = { grant: t('admin.grant'), deny: t('admin.deny'), until: t('admin.until'), noExpiry: t('admin.noExpiry') }
  return (
    <section className={styles.review} aria-labelledby={`${uid}-review`}>
      <h3 id={`${uid}-review`} className={styles.reviewTitle}>{t('admin.reviewBeforeSaving')}</h3>
      <div className={styles.reviewGrid}>
        <div className={styles.reviewPart}>
          <h4 className={styles.reviewHead}>{t('admin.whatYouChanged')}</h4>
          <ul className={styles.changeList}>
            {edits.setsAdded.map((id) => <li key={`sa-${id}`} className={styles.changeAdd} >{t('admin.setInReview')} <strong>{setName(id)}</strong> {t('admin.ticked')}</li>)}
            {edits.setsRemoved.map((id) => <li key={`sr-${id}`} className={styles.changeRemove} >{t('admin.setInReview')} <strong>{setName(id)}</strong> {t('admin.unticked')}</li>)}
            {edits.overridesAdded.map((o) => <li key={`oa-${o.permission}`} className={styles.changeAdd}>{t('admin.overrideAdded')}: {overrideText(o, overrideLabels, locale)}</li>)}
            {edits.overridesChanged.map((o) => <li key={`oc-${o.permission}`} className={styles.changeEdit}>{t('admin.overrideChanged')}: {overrideText(o, overrideLabels, locale)}</li>)}
            {edits.overridesRemoved.map((o) => <li key={`or-${o.permission}`} className={styles.changeRemove}>{t('admin.overrideRemoved')}: {overrideText(o, overrideLabels, locale)}</li>)}
            {edits.profile && (
              <li className={styles.changeEdit} >{t('admin.adminProfile')}: {profileName(edits.profile.from)} → <strong>{profileName(edits.profile.to)}</strong></li>
            )}
          </ul>
        </div>
        <div className={styles.reviewPart}>
          <h4 className={styles.reviewHead}>{t('admin.whatAccountGainsLoses')}</h4>
          {inactive ? (
            <p className={pageStyles.hint}>
              {t('admin.inactiveAccountHoldsNothing').replace('{status}', inactive)}
            </p>
          ) : !diff ? (
            <p className={pageStyles.hint}>{t('admin.noPreviewSetListFailed')}</p>
          ) : diff.gained.length + diff.lost.length === 0 ? (
            <p className={pageStyles.hint}>{t('admin.noEffectivePermissionChanges')}</p>
          ) : (
            <div className={styles.diffColumns}>
              <div>
                <span className={styles.gainText}>+ {t('admin.permissionsGained').replace('{count}', String(diff.gained.length))}</span>
                {diff.gained.length > 0 && (
                  <ul className={styles.codeList} aria-label={t('admin.permissionsGainedLabel')}>
                    {diff.gained.map((p) => <li key={p}><code className={styles.permission}>{p}</code></li>)}
                  </ul>
                )}
              </div>
              <div>
                <span className={styles.lossText}>− {t('admin.permissionsLost').replace('{count}', String(diff.lost.length))}</span>
                {diff.lost.length > 0 && (
                  <ul className={styles.codeList} aria-label={t('admin.permissionsLostLabel')}>
                    {diff.lost.map((p) => <li key={p}><code className={styles.permission}>{p}</code></li>)}
                  </ul>
                )}
              </div>
            </div>
          )}
          {!inactive && diff && diff.lost.length > 0 && (
            <p className={pageStyles.hint}>{t('admin.permissionRemovalSignsOut')}</p>
          )}
        </div>
      </div>
    </section>
  )
}

export default UserPermissionsPanel
