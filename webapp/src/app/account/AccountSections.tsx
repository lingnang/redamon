'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, History, LogOut, MonitorSmartphone, ShieldCheck, UserRound } from 'lucide-react'
import { useAlertModal } from '@/components/ui'
import { IdentityLabel, type AccountType } from '@/components/auth/IdentityLabel'
import { RootTransferAction } from '@/components/admin/RootTransferAction'
import { EffectivePermissions } from '@/components/admin/EffectivePermissions'
import { DeviceSessions } from '@/components/admin/DeviceSessions'
import { setInForceText, type AccountPermissionsView } from '@/components/admin/permissionModel'
import { useOwnPermissions } from '@/hooks/useOwnPermissions'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { useUsers } from '@/hooks/useUsers'
import { readApiError, toApiError } from '@/lib/apiError'
import type { AuthUser } from '@/providers/AuthProvider'
import styles from './page.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * The My account sections that exist with the identity switch on (step 2.11, UI-09): who the
 * account is, its name and sign-in email (the email with its current password, ID-30), "Sign out
 * everywhere", its MCP tokens, Root's transfer, "My activity", and with the permissions switch on
 * "My permissions" (step 3.13).
 */

const JSON_HEADERS = { 'Content-Type': 'application/json' }

export function ProfileSection({ account }: { account: AuthUser }) {
  const { t } = useI18n()
  const { alert } = useAlertModal()
  const [name, setName] = useState(account.name)
  const [nameState, setNameState] = useState<{ saving: boolean; error: string; saved: boolean }>({ saving: false, error: '', saved: false })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailState, setEmailState] = useState<{ saving: boolean; error: string }>({ saving: false, error: '' })

  async function saveName(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setNameState({ saving: false, error: t('account.enterName'), saved: false })
      return
    }
    setNameState({ saving: true, error: '', saved: false })
    try {
      const res = await fetch(`/api/users/${account.id}`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ name: name.trim() }) })
      if (!res.ok) {
        setNameState({ saving: false, error: (await readApiError(res, t('account.saveNameFailed'))).message, saved: false })
        return
      }
      setNameState({ saving: false, error: '', saved: true })
    } catch (err) {
      setNameState({ saving: false, error: toApiError(err, t('account.saveNameFailed')).message, saved: false })
    }
  }

  async function changeEmail(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) {
      setEmailState({ saving: false, error: t('account.enterNewEmail') })
      return
    }
    if (!password) {
      setEmailState({ saving: false, error: t('account.enterPasswordForEmail') })
      return
    }
    setEmailState({ saving: true, error: '' })
    try {
      const res = await fetch(`/api/users/${account.id}`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ email: email.trim(), currentPassword: password }),
      })
      if (!res.ok) {
        setEmailState({ saving: false, error: (await readApiError(res, t('account.changeEmailFailed'))).message })
        return
      }
      const saved = await res.json().catch(() => ({})) as { email?: string }
      setPassword('')
      setEmailState({ saving: false, error: '' })
      await alert(t('account.signInEmailChanged').replace('{email}', saved.email ?? email.trim().toLowerCase()), t('account.signInEmailChangedTitle'))
      // The header and every screen read the address from the session: read it again.
      window.location.reload()
    } catch (err) {
      setEmailState({ saving: false, error: toApiError(err, t('account.changeEmailFailed')).message })
    }
  }

  return (
    <section className={styles.section} aria-labelledby="account-profile-title">
      <div className={styles.sectionHead}>
        <h2 id="account-profile-title" className={styles.sectionTitle}><UserRound size={16} /> {t('account.profile')}</h2>
        <p className={styles.sectionHint}>{t('account.profileHint')}</p>
      </div>
      <p className={styles.identity}>
        <IdentityLabel name={account.name} email={account.email} accountType={account.accountType as AccountType} />
      </p>
      <form className={styles.form} onSubmit={saveName} noValidate>
        {nameState.error && <div className={styles.error} role="alert">{nameState.error}</div>}
        {nameState.saved && <div className={styles.success} role="status">{t('account.nameSaved')}</div>}
        <div className={styles.field}>
          <label className={styles.label} htmlFor="account-name">{t('account.name')}</label>
          <div className={styles.inline}>
            <input id="account-name" className={styles.input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <button type="submit" className="primaryButton" disabled={nameState.saving}>
              {nameState.saving ? t('account.saving') : t('account.saveName')}
            </button>
          </div>
        </div>
      </form>
      <form className={styles.form} onSubmit={changeEmail} noValidate>
        {emailState.error && <div className={styles.error} role="alert">{emailState.error}</div>}
        <div className={styles.grid}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="account-new-email">{t('account.newSignInEmail')}</label>
            <input
              id="account-new-email"
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              aria-describedby="account-email-hint"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="account-email-password">{t('account.currentPasswordForEmail')}</label>
            <input
              id="account-email-password"
              type="password"
              className={styles.input}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
        </div>
        <span id="account-email-hint" className={styles.hint}>
          {t('account.emailChangeHint')}
        </span>
        <div className={styles.actions}>
          <button type="submit" className="primaryButton" disabled={emailState.saving}>
            {emailState.saving ? t('account.saving') : t('account.changeEmail')}
          </button>
        </div>
      </form>
    </section>
  )
}

export function SessionsSection({ account }: { account: AuthUser }) {
  const { t } = useI18n()
  const { dangerConfirm } = useAlertModal()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const confirmedRoot = account.accountType === 'root' && account.rbac?.root?.confirmed === true

  async function signOutEverywhere() {
    setError('')
    const ok = await dangerConfirm(
      t('account.signOutEverywhereConfirm'),
      t('account.signOutEverywhere'),
      { confirmLabel: t('account.signOutEverywhere') },
    )
    if (!ok) return
    setBusy(true)
    try {
      const res = await fetch('/api/auth/sessions/revoke-all', { method: 'POST', headers: JSON_HEADERS, body: '{}' })
      if (!res.ok) {
        setError((await readApiError(res, t('account.signOutEverywhereFailed'))).message)
        return
      }
      window.location.assign('/login')
    } catch (err) {
      setError(toApiError(err, t('account.signOutEverywhereFailed')).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={styles.section} aria-labelledby="account-sessions-title">
      <h2 id="account-sessions-title" className={styles.sectionTitle}><MonitorSmartphone size={16} /> {t('account.sessionsAndTokens')}</h2>
      {error && <div className={styles.error} role="alert">{error}</div>}
      <div className={styles.split}>
        <p className={styles.sectionHint}>
          {t('account.signOutEverywhereHint')}
        </p>
        <button type="button" className={styles.dangerButton} onClick={signOutEverywhere} disabled={busy}>
          <LogOut size={14} /> {t('account.signOutEverywhere')}
        </button>
      </div>
      {account.flags?.governance === true && (
        <DeviceSessions
          listUrl="/api/account/sessions"
          revokeUrl={(id) => `/api/account/sessions/${encodeURIComponent(id)}`}
          subject="self"
        />
      )}
      <div className={styles.footerRow}>
        <Link href="/settings?tab=mcp-tokens" className={styles.link}>
          {t('account.manageMcpTokens')} <ArrowRight size={14} />
        </Link>
        {confirmedRoot && <RootTransferRow selfId={account.id} />}
      </div>
    </section>
  )
}

/** Root's transfer, as on its own Users page row (step 2.6); the candidates are the admins. */
function RootTransferRow({ selfId }: { selfId: string }) {
  const { data: users } = useUsers()
  return <RootTransferAction selfId={selfId} users={users ?? []} className="secondaryButton" />
}

interface NoticeItem {
  id: string
  type: 'credentials_reset' | 'email_changed' | 'break_glass' | 'schedule_paused' | 'project_transfer'
  at: string
  by: { name: string; email: string }
  reason?: string | null
  mode?: 'link' | 'temporary'
  from?: string
  to?: string
  self?: boolean
  durationMinutes?: number
  project?: { id: string; name: string }
  schedule?: { id: string; label: string }
  direction?: 'given' | 'received'
  oldOwnerRole?: 'co-owner' | 'leave'
  cleared?: number
  shownAt: string | null
}

interface EventItem {
  id: string
  at: string
  action: string
  by: { name: string; email: string } | null
  details: Record<string, unknown>
}

const text = (v: unknown) => (typeof v === 'string' && v ? v : null)

// How an impersonation ended (the end row's `endedBy`); `stopped` and anything unknown read as a plain stop.
const ACT_AS_ENDED: Readonly<Record<string, string>> = {
  expired: 'its time limit ran out',
  logout: 'the admin signed out',
  target_disabled: 'your account was disabled',
  target_promoted: 'your account became an admin',
  invalidated: "the admin's session or permission to act as others ended",
  refused: 'acting as you is no longer allowed',
}

function noticeText(n: NoticeItem, t: ReturnType<typeof useI18n>['t']): string {
  const reasonSuffix = n.reason ? t('account.notice.reasonSuffix').replace('{reason}', n.reason) : ''
  if (n.type === 'email_changed') return t('account.notice.emailChanged').replace('{from}', n.from ?? '').replace('{to}', n.to ?? '')
  if (n.type === 'break_glass') return t('account.notice.breakGlass').replace('{project}', n.project?.name ?? '').replace('{minutes}', String(n.durationMinutes ?? 0)).replace('{reasonSuffix}', reasonSuffix)
  if (n.type === 'schedule_paused') {
    const who = n.by.name || n.by.email || t('account.notice.personItRanAs')
    return t('account.notice.schedulePaused').replace('{schedule}', n.schedule?.label ?? t('account.notice.unnamedSchedule')).replace('{project}', n.project?.name ?? '').replace('{who}', who)
  }
  if (n.type === 'project_transfer') {
    const who = n.by.name || n.by.email
    return n.direction === 'given'
      ? t('account.notice.projectGiven').replace('{project}', n.project?.name ?? '').replace('{who}', who).replace('{roleSuffix}', n.oldOwnerRole === 'co-owner' ? t('account.notice.andStayedCoOwner') : '')
      : t('account.notice.projectReceived').replace('{who}', who).replace('{project}', n.project?.name ?? '').replace('{clearedSuffix}', n.cleared ? t('account.notice.settingsToRepick').replace('{count}', String(n.cleared)) : '')
  }
  return t('account.notice.passwordReset').replace('{method}', n.mode === 'link' ? t('account.event.method.resetLink') : t('account.event.method.temporaryPassword')).replace('{reasonSuffix}', reasonSuffix)
}
/** What an activity row says. The server sends only the safe fields of each action. */
export function eventText(e: EventItem, t: ReturnType<typeof useI18n>['t']): string {
  const d = e.details
  const reasonSuffix = text(d.reason) ? t('account.notice.reasonSuffix').replace('{reason}', text(d.reason) ?? '') : ''
  switch (e.action) {
    case 'user.credentials_reset':
      return t('account.event.passwordReset').replace('{method}', d.mode === 'link' ? t('account.event.method.resetLink') : t('account.event.method.temporaryPassword')).replace('{reasonSuffix}', reasonSuffix)
    case 'auth.login.after_reset':
      return t('account.event.firstSignInAfterReset').replace('{ipSuffix}', text(d.ip) ? `，IP：${text(d.ip)}` : '').replace('{userAgentSuffix}', text(d.userAgent) ? `（${text(d.userAgent)}）` : '')
    case 'user.email_changed':
      return t('account.event.emailChanged').replace('{from}', String(d.from ?? '')).replace('{to}', String(d.to ?? ''))
    case 'act_as.start':
      return t('account.event.actAsStarted').replace('{durationSuffix}', typeof d.durationMinutes === 'number' ? t('account.event.durationSuffix').replace('{minutes}', String(d.durationMinutes)) : '').replace('{reasonSuffix}', reasonSuffix)
    case 'act_as.end': {
      const why = typeof d.endedBy === 'string' ? t(`account.actAsEnded.${d.endedBy}` as never) : ''
      return why ? t('account.event.actAsEnded').replace('{reason}', why) : t('account.event.actAsStopped')
    }
    case 'root.transfer_offered': return t('account.event.rootOffered')
    case 'root.transfer': return t('account.event.becameRoot')
    case 'root.transfer_cancelled': return t('account.event.rootOfferWithdrawn')
    case 'root.transfer_declined': return t('account.event.rootOfferDeclined')
    case 'root.set_by_host': return t('account.event.hostMadeRoot')
    case 'root.confirmed_by_host': return t('account.event.hostConfirmedRoot')
    case 'system.rbac_root_assigned': return t('account.event.rootChosenAutomatically')
    default: return e.action
  }
}
const when = (iso: string) => new Date(iso).toLocaleString()
const byText = (by: { name: string; email: string } | null, t: ReturnType<typeof useI18n>['t']) => (by ? ` ${t('account.by')} ${by.name ? `${by.name} (${by.email})` : by.email}` : '')

export function ActivitySection() {
  const [state, setState] = useState<
    { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; notices: NoticeItem[]; events: EventItem[] }
  >({ kind: 'loading' })

  const load = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const res = await fetch('/api/account/activity')
      if (!res.ok) {
        setState({ kind: 'error', message: (await readApiError(res, t('account.readActivityFailed'))).message })
        return
      }
      const body = await res.json() as { notices?: NoticeItem[]; events?: EventItem[] }
      setState({ kind: 'ready', notices: body.notices ?? [], events: body.events ?? [] })
    } catch (err) {
      setState({ kind: 'error', message: toApiError(err, t('account.readActivityFailed')).message })
    }
  }, [t])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch in an effect: load() also serves Retry, so it starts from the loading state
    void load()
  }, [load])

  return (
    <section className={styles.section} aria-labelledby="account-activity-title">
      <h2 id="account-activity-title" className={styles.sectionTitle}><History size={16} /> {t('account.myActivity')}</h2>
      {state.kind === 'loading' && <p className={styles.state} role="status">{t('account.loadingActivity')}</p>}
      {state.kind === 'error' && (
        <>
          <div className={styles.error} role="alert">{state.message}</div>
          <div className={styles.actions}>
            <button type="button" className="secondaryButton" onClick={() => void load()}>{t('account.retry')}</button>
          </div>
        </>
      )}
      {state.kind === 'ready' && state.notices.length === 0 && state.events.length === 0 && (
        <p className={styles.state}>{t('account.nothingToShow')}</p>
      )}
      {state.kind === 'ready' && (state.notices.length > 0 || state.events.length > 0) && (
        <ul className={styles.activity}>
          {state.notices.map((n) => (
            <li key={`n-${n.id}`} className={styles.activityItem}>
              <span className={styles.activityWhen}>{when(n.at)}</span>
              <span>
                {noticeText(n, t)}{n.self ? '' : byText(n.by, t)}.{' '}
                <span className={styles.activityTag}>{n.shownAt ? t('account.noticeShown') : t('account.noticeNew')}</span>
              </span>
            </li>
          ))}
          {state.events.map((e) => (
            <li key={`e-${e.id}`} className={styles.activityItem}>
              <span className={styles.activityWhen}>{when(e.at)}</span>
              <span>{eventText(e, t)}{byText(e.by, t)}.</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * My permissions (step 3.13; UI-09, PE-16, UI-12): the sets in force, the overrides with their
 * expiry and reason, and every permission held with why (`GET /api/users/<own id>/permissions`,
 * which the account itself always reads). Under act-as the real person's own. Loading, error with
 * Retry, denied and "holds nothing" states.
 */
export function MyPermissionsSection({ account }: { account: AuthUser }) {
  const { t } = useI18n()
  const read = useOwnPermissions(account.id)
  const load = () => { void read.refetch() }
  // A retry after a failure shows as loading, as the first read does.
  const state:
    | { kind: 'loading' }
    | { kind: 'error'; message: string; permission: string | null }
    | { kind: 'ready'; view: AccountPermissionsView } = read.isPending || (read.isError && read.isFetching) ? { kind: 'loading' }
      : read.isSuccess ? { kind: 'ready', view: read.data }
        : (() => {
          const error = toApiError(read.error, t('account.readPermissionsFailed'))
          return { kind: 'error' as const, message: error.message, permission: forbiddenPermission(error) }
        })()

  return (
    <section className={styles.section} aria-labelledby="account-permissions-title">
      <h2 id="account-permissions-title" className={styles.sectionTitle}><ShieldCheck size={16} /> {t('account.myPermissions')}</h2>
      {state.kind === 'loading' && <p className={styles.state} role="status">{t('account.loadingPermissions')}</p>}
      {state.kind === 'error' && (state.permission ? <ForbiddenNotice permission={state.permission} /> : (
        <>
          <div className={styles.error} role="alert">{state.message}</div>
          <div className={styles.actions}>
            <button type="button" className="secondaryButton" onClick={() => void load()}>{t('account.retry')}</button>
          </div>
        </>
      ))}
      {state.kind === 'ready' && (
        <>
          <p className={styles.sectionHint}>
            {state.view.accountType === 'root'
              ? t('account.rootEveryPermission')
              : t('account.permissionsInForce').replace('{sets}', state.view.sets.map(setInForceText).join('；') || t('account.nothing'))}
            {' '}{t('account.askAdminForPermission')}
          </p>
          {state.view.assignment.overrides.length > 0 && (
            <ul className={styles.activity} aria-label={t('account.myOverrides')}>
              {state.view.assignment.overrides.map((o) => (
                <li key={o.permission} className={styles.activityItem}>
                  <span>
                    {o.effect === 'grant' ? t('account.granted') : t('account.denied')} <code>{o.permission}</code>
                    {o.expiresAt ? ` ${t('account.until')} ${when(o.expiresAt)}` : `，${t('account.noExpiry')}`}
                    {o.reason ? `: ${o.reason}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <EffectivePermissions explain={state.view.explain} emptyText={t('account.noPermissionsHeld')} />
        </>
      )}
    </section>
  )
}
