/**
 * Words and number formats for the API usage report. Every lookup falls back
 * to "unknown" rather than failing: a saved report can come from an older or
 * newer build than the one rendering it.
 */
import type { ErrorKind, KeyResult, Meter, MeterUnit, MeterWindow, NotCheckedReason } from '@/lib/apiUsage/types'
import type { MessageKey } from '@/i18n/messages'
type Translate = (key: MessageKey) => string

export const ERROR_TEXT: Record<ErrorKind, { title: string; action: string }> = {
  invalid_key: { title: 'Key rejected', action: 'Re-enter the key or remove it' },
  forbidden: { title: 'Not allowed for this key or plan', action: 'Check the plan or the key permissions on the provider dashboard' },
  rate_limited: { title: 'Rate limited while checking', action: 'Try again in a minute' },
  quota_exhausted: { title: 'Quota used up', action: 'Wait for the reset or top up on the provider dashboard' },
  timeout: { title: 'Timed out', action: 'Try again later' },
  network: { title: 'Provider unreachable', action: 'Check the host network and try again' },
  provider_error: { title: 'Provider error', action: 'Try again later' },
  unexpected_response: { title: 'Unexpected answer', action: 'The provider may have changed its API; check its dashboard' },
}

export const NOT_CHECKED_TEXT: Record<NotCheckedReason, string> = {
  costs_credits: 'Checking would spend credits',
  plan_restricted: 'Needs a paid plan to check',
  companion_missing: 'Incomplete credential',
  host_per_scan: 'Host chosen per scan',
  needs_username: 'Needs a username',
  custom_endpoint: 'Custom endpoint',
  no_api: 'Nothing to check',
  pending: 'Not supported yet',
}

const ERROR_KEYS: Record<ErrorKind, [MessageKey, MessageKey]> = {
  invalid_key: ['settings.apiUsageErrorInvalidKey', 'settings.apiUsageActionReenter'],
  forbidden: ['settings.apiUsageErrorForbidden', 'settings.apiUsageActionPermissions'],
  rate_limited: ['settings.apiUsageErrorRateLimited', 'settings.apiUsageActionMinute'],
  quota_exhausted: ['settings.apiUsageErrorQuotaExhausted', 'settings.apiUsageActionTopUp'],
  timeout: ['settings.apiUsageErrorTimeout', 'settings.apiUsageActionLater'],
  network: ['settings.apiUsageErrorNetwork', 'settings.apiUsageActionNetwork'],
  provider_error: ['settings.apiUsageErrorProvider', 'settings.apiUsageActionLater'],
  unexpected_response: ['settings.apiUsageErrorUnexpected', 'settings.apiUsageActionApiChanged'],
}

export function errorText(kind: string | undefined, t?: Translate): { title: string; action: string } {
  if (kind && t && ERROR_KEYS[kind as ErrorKind]) {
    const [title, action] = ERROR_KEYS[kind as ErrorKind]
    return { title: t(title), action: t(action) }
  }
  return (kind && ERROR_TEXT[kind as ErrorKind]) || (t
    ? { title: t('settings.apiUsageUnknownError'), action: t('settings.apiUsageRunCheck') }
    : { title: 'Unknown error', action: 'Run a new check' })
}

const NOT_CHECKED_KEYS: Record<NotCheckedReason, MessageKey> = {
  costs_credits: 'settings.apiUsageReasonCredits',
  plan_restricted: 'settings.apiUsageReasonPlan',
  companion_missing: 'settings.apiUsageReasonIncomplete',
  host_per_scan: 'settings.apiUsageReasonHostScan',
  needs_username: 'settings.apiUsageReasonUsername',
  custom_endpoint: 'settings.apiUsageReasonCustomEndpoint',
  no_api: 'settings.apiUsageReasonNoApi',
  pending: 'settings.apiUsageReasonPending',
}

export function notCheckedText(reason: string | undefined, t?: Translate): string {
  if (reason && t && NOT_CHECKED_KEYS[reason as NotCheckedReason]) return t(NOT_CHECKED_KEYS[reason as NotCheckedReason])
  return (reason && NOT_CHECKED_TEXT[reason as NotCheckedReason]) || (t ? t('settings.apiUsageUnknownReason') : 'Unknown reason')
}

const WINDOW_TEXT: Record<MeterWindow, string> = {
  second: 'per second', minute: 'per minute', hour: 'per hour', day: 'per day', week: 'per week', month: 'per month',
  balance: 'balance', lifetime: 'lifetime',
}

const WINDOW_KEYS: Partial<Record<MeterWindow, MessageKey>> = {
  second: 'settings.apiUsagePerSecond', minute: 'settings.apiUsagePerMinute', hour: 'settings.apiUsagePerHour',
  day: 'settings.apiUsagePerDay', week: 'settings.apiUsagePerWeek', month: 'settings.apiUsagePerMonth',
  balance: 'settings.apiUsageBalance', lifetime: 'settings.apiUsageLifetime',
}

export function windowText(w: string, t?: Translate): string {
  const key = WINDOW_KEYS[w as MeterWindow]
  return t && key ? t(key) : WINDOW_TEXT[w as MeterWindow] ?? w
}

const SCAN_KIND_TEXT: Record<string, string> = {
  full_recon: 'Recon', partial_recon: 'Partial recon', gvm: 'GVM', github_hunt: 'GitHub Secret Hunt',
  trufflehog: 'Secret Multiscanner', supply_chain: 'Supply Chain', supply_chain_repo: 'Supply Chain',
  ai_attack: 'AI Attack Surface',
}

export function scanKindText(kind: string): string {
  return SCAN_KIND_TEXT[kind] ?? kind
}

const INT = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })
const DEC = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })

function bytes(n: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = n
  let i = 0
  while (Math.abs(v) >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${DEC.format(v)} ${units[i]}`
}

export function formatAmount(n: number | null, unit: MeterUnit | string): string {
  if (n == null) return '—'
  if (unit === 'usd') return `$${DEC.format(n)}`
  if (unit === 'cny') return `¥${DEC.format(n)}`
  if (unit === 'bytes') return bytes(n)
  return Number.isInteger(n) ? INT.format(n) : DEC.format(n)
}

/** "84 / 100 credits", "12,000 credits", "unlimited", "not in plan", "not reported". */
export function meterFigure(m: Meter, t?: Translate): string {
  const unit = m.unit === 'usd' || m.unit === 'cny' || m.unit === 'bytes' ? '' : ` ${m.unit}`
  const word = (key: MessageKey, fallback: string) => t ? t(key) : fallback
  if (m.limit === 0) return word('settings.apiUsageNotInPlan', 'not in plan')
  if (m.limit != null && m.remaining != null) return `${formatAmount(m.remaining, m.unit)} / ${formatAmount(m.limit, m.unit)}${unit} ${word('settings.apiUsageLeft', 'left')}`
  if (m.remaining != null) return `${formatAmount(m.remaining, m.unit)}${unit} ${word('settings.apiUsageLeft', 'left')}`
  if (m.used != null && m.limit != null) return `${formatAmount(m.used, m.unit)} / ${formatAmount(m.limit, m.unit)}${unit} ${word('settings.apiUsageUsed', 'used')}`
  if (m.used != null) return `${formatAmount(m.used, m.unit)}${unit} ${word('settings.apiUsageUsed', 'used')}`
  if (m.limit != null) return `${word('settings.apiUsageCap', 'cap')} ${formatAmount(m.limit, m.unit)}${unit}`
  return m.note === 'unlimited' ? word('settings.apiUsageUnlimited', 'unlimited') : word('settings.apiUsageNotReported', 'not reported')
}

/** Share of the limit still available, 0..1, or null when there is nothing to draw. */
export function meterShare(m: Meter): number | null {
  if (m.limit == null || m.limit <= 0) return null
  const remaining = m.remaining ?? (m.used != null ? Math.max(0, m.limit - m.used) : null)
  if (remaining == null) return null
  return Math.max(0, Math.min(1, remaining / m.limit))
}

export function formatDateTime(iso: string | null | undefined, withSeconds = false, locale = 'en'): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(locale === 'en' ? undefined : locale, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
  })
}

/** "2 hours ago", "in 3 d", "just now". */
export function formatRelative(iso: string | null | undefined, now = Date.now(), locale = 'en'): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const diff = t - now
  const abs = Math.abs(diff)
  const past = diff < 0
  if (locale !== 'en') {
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
    if (abs < 45_000) return relative.format(past ? 0 : 1, 'second')
    if (abs < 3_600_000) return relative.format(Math.round(diff / 60_000), 'minute')
    if (abs < 48 * 3_600_000) return relative.format(Math.round(diff / 3_600_000), 'hour')
    return relative.format(Math.round(diff / 86_400_000), 'day')
  }
  const fmt = (n: number, unit: string, short: string) => {
    const v = Math.round(n)
    const text = abs < 48 * 3_600_000 ? `${v} ${unit}${v === 1 ? '' : 's'}` : `${v} ${short}`
    return past ? `${text} ago` : `in ${text}`
  }
  if (abs < 45_000) return past ? 'just now' : 'in a moment'
  if (abs < 3_600_000) return fmt(abs / 60_000, 'minute', 'min')
  if (abs < 48 * 3_600_000) return fmt(abs / 3_600_000, 'hour', 'h')
  return fmt(abs / 86_400_000, 'day', 'd')
}

export function formatDuration(ms: number, locale = 'en'): string {
  if (locale !== 'en') {
    if (ms < 1000) return `${ms} 毫秒`
    const seconds = ms / 1000
    return seconds < 60 ? `${DEC.format(seconds)} 秒` : `${Math.floor(seconds / 60)} 分 ${Math.round(seconds % 60)} 秒`
  }
  if (ms < 1000) return `${ms} ms`
  const seconds = ms / 1000
  return seconds < 60 ? `${DEC.format(seconds)} s` : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`
}

export function keyRoleText(r: Pick<KeyResult, 'keyRole' | 'keyIndex'>, t?: Translate): string {
  if (r.keyRole === 'rotation') return t ? t('settings.apiUsageRotation').replace('{index}', String(r.keyIndex)) : `rotation #${r.keyIndex}`
  return t ? t('settings.apiUsagePrimary') : 'primary'
}
