'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAlertModal } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { ApiError, fetchJson, readApiError, toApiError } from '@/lib/apiError'
import styles from './DeviceSessions.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * One account's device sessions (step 6.10, GV-17, UI-09): each browser it signed in from, with its
 * address, its browser and when it was last active, and Revoke on the live ones, which signs that
 * browser out at its next request and leaves the others signed in. My account lists the person's own
 * (`/api/account/sessions`, the browser asking marked "This device", which signs out through Sign
 * out); the admin console's user detail lists another account's (`/api/users/[id]/sessions`), where
 * revoking an admin's asks for the admin's own password. Every revoke is confirmed first.
 */

export interface DeviceSessionItem {
  id: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  ip: string | null
  ipTrusted: boolean
  userAgent: string | null
  state: 'active' | 'revoked' | 'signed_out' | 'ended' | 'expired'
  revokedAt: string | null
  current: boolean
}

interface RevokeAnswer {
  changed?: boolean
  agent?: { sockets?: { closed?: number; error?: string } }
}

interface Props {
  listUrl: string
  revokeUrl: (id: string) => string
  /** Whose sessions: the person's own, or another account's (its name). */
  subject: 'self' | { name: string }
  /** Another admin's: a revoke takes the admin's own password. */
  stepUp?: boolean
}

/** "Firefox on Linux" from a User-Agent header, or what can be told of it. */
export function describeUserAgent(ua: string | null, unknown = 'Unknown browser'): string {
  if (!ua) return unknown
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
      : /Firefox\//.test(ua) ? 'Firefox'
        : /Chrome\//.test(ua) ? 'Chrome'
          : /Version\/[\d.]+.*Safari\//.test(ua) ? 'Safari'
            : /^curl\//.test(ua) ? 'curl'
              : null
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Android/.test(ua) ? 'Android'
      : /Windows NT/.test(ua) ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
          : /CrOS/.test(ua) ? 'ChromeOS'
            : /Linux/.test(ua) ? 'Linux'
              : null
  if (browser && os) return `${browser} on ${os}`
  return browser ?? os ?? unknown
}

export function DeviceSessions({ listUrl, revokeUrl, subject, stepUp = false }: Props) {
  const { t, locale } = useI18n()
  const when = (iso: string) => new Date(iso).toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')
  const { dangerConfirm, alertError, alertWarning } = useAlertModal()
  const [items, setItems] = useState<DeviceSessionItem[] | null>(null)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [askPassword, setAskPassword] = useState<DeviceSessionItem | null>(null)
  const self = subject === 'self'
  const stateLabels: Record<DeviceSessionItem['state'], string> = { active: t('admin.active'), revoked: t('admin.revoked'), signed_out: t('admin.signedOut'), ended: t('admin.endedSignedOutEverywhere'), expired: t('admin.expired') }

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const data = await fetchJson<{ sessions: DeviceSessionItem[] }>(listUrl, { cache: 'no-store' }, t('admin.couldNotReadSessions'))
      setItems(Array.isArray(data.sessions) ? data.sessions : [])
    } catch (err) {
      setItems(null)
      setLoadError(toApiError(err, t('admin.couldNotReadSessions')))
    }
  }, [listUrl, t])

  useEffect(() => { void load() }, [load])

  /** Sends the revoke; a refusal throws its ApiError. */
  async function send(item: DeviceSessionItem, body?: Record<string, unknown>): Promise<void> {
    const res = await fetch(revokeUrl(item.id), {
      method: 'DELETE',
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    })
    if (!res.ok) throw await readApiError(res, t('admin.couldNotRevokeSession'))
    const answer = await res.json().catch(() => ({})) as RevokeAnswer
    await load()
    const unclosed = answer.agent?.sockets?.error
    if (unclosed) {
      await alertWarning(
        t('admin.sessionRevokedConnectionsWarning').replace('{error}', unclosed),
        t('admin.sessionRevoked'),
      )
    }
  }

  async function revoke(item: DeviceSessionItem) {
    if (stepUp) {
      setAskPassword(item)
      return
    }
    const ok = await dangerConfirm(
      t('admin.revokeSessionConfirm').replace('{subject}', self ? t('admin.thisBrowser') : (subject as { name: string }).name).replace('{browser}', describeUserAgent(item.userAgent, t('admin.unknownBrowser'))).replace('{ip}', item.ip ? `, ${item.ip}` : ''),
      t('admin.revokeSession'),
      { confirmLabel: t('admin.revoke') },
    )
    if (!ok) return
    setBusy(item.id)
    try {
      await send(item)
    } catch (err) {
      await alertError(toApiError(err, t('admin.couldNotRevokeSession')).message, t('admin.sessionNotRevoked'))
    } finally {
      setBusy(null)
    }
  }

  if (loadError) {
    const permission = forbiddenPermission(loadError)
    if (permission) return <ForbiddenNotice permission={permission} />
    return (
      <div className={styles.wrap}>
        <div className={styles.error} role="alert">{loadError.message}</div>
        <button type="button" className={`secondaryButton ${styles.retry}`} onClick={() => void load()}>{t('admin.retry')}</button>
      </div>
    )
  }
  if (!items) return <p className={styles.state} role="status">{t('admin.loadingSessions')}</p>

  return (
    <div className={styles.wrap}>
      <p className={styles.hint}>
        {self
          ? t('admin.ownSessionsHint') : t('admin.otherSessionsHint')}
      </p>
      {items.length === 0 ? (
        <p className={styles.state}>{t('admin.noDeviceSessions').replace('{account}', self ? t('admin.yourAccount') : t('admin.thisAccount'))}</p>
      ) : (
        <ul className={styles.list} aria-label={self ? t('admin.yourDeviceSessions') : `${t('admin.deviceSessionsOf')} ${(subject as { name: string }).name}`}>
          {items.map((item) => {
            const label = describeUserAgent(item.userAgent, t('admin.unknownBrowser'))
            const live = item.state === 'active'
            return (
              <li key={item.id} className={live ? styles.item : `${styles.item} ${styles.ended}`}>
                <div className={styles.what}>
                  <span className={styles.device}>
                    <span title={item.userAgent ?? undefined}>{label}</span>
                    {item.current && live
                      ? <span className={`${styles.badge} ${styles.current}`}>{t('admin.thisDevice')}</span>
                      : <span className={styles.badge}>{stateLabels[item.state]}</span>}
                  </span>
                  <span className={styles.meta}>
                    {item.ip ? `${item.ip}${item.ipTrusted ? '' : ` (${t('admin.addressNotVerified')})`}` : t('admin.addressUnknown')}
                    {' · '}{t('admin.signedIn')} {when(item.createdAt)}
                    {' · '}{t('admin.lastActive')} {when(item.lastSeenAt)}
                    {item.revokedAt ? ` · ${t('admin.ended')} ${when(item.revokedAt)}` : ''}
                  </span>
                </div>
                {live && !item.current && (
                  <button
                    type="button"
                    className={styles.revoke}
                    disabled={busy !== null}
                    aria-label={`${t('admin.revokeSessionOf')} ${label}, ${t('admin.lastActive')} ${when(item.lastSeenAt)}`}
                    onClick={() => void revoke(item)}
                  >
                    {busy === item.id ? t('admin.revoking') : t('admin.revoke')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {stepUp && (
        <StepUpModal
          isOpen={askPassword !== null}
          title={t('admin.revokeAdminSession')}
          message={t('admin.revokeAdminSessionConfirm').replace('{subject}', self ? t('admin.thisBrowser') : (subject as { name: string }).name).replace('{browser}', askPassword ? describeUserAgent(askPassword.userAgent, t('admin.unknownBrowser')) : t('admin.thisBrowser'))}
          confirmLabel={t('admin.revoke')}
          onConfirm={async (password) => {
            if (askPassword) await send(askPassword, { stepUpPassword: password })
          }}
          onClose={() => setAskPassword(null)}
        />
      )}
    </div>
  )
}
