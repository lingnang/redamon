'use client'

import { useCallback } from 'react'
import { useOptionalAlertModal } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

/** A notice as the sign-in answers it (lib/authz/accountNotices.ts NoticeView). */
export type AccountNoticeView =
  | {
    id: string
    type: 'credentials_reset'
    at: string
    by: { name: string; email: string }
    reason: string | null
    mode: 'link' | 'temporary'
  }
  | {
    id: string
    type: 'email_changed'
    at: string
    by: { name: string; email: string }
    from: string
    to: string
    /** The account changed it itself. */
    self: boolean
  }
  | {
    id: string
    type: 'acted_as'
    at: string
    by: { name: string; email: string }
    reason: string | null
    /** The time limit the admin chose (step 3.14). */
    durationMinutes: number
  }
  | {
    id: string
    type: 'break_glass'
    at: string
    by: { name: string; email: string }
    reason: string
    durationMinutes: number
    /** The person's project Root opened (step 4.14). */
    project: { id: string; name: string }
  }
  | {
    id: string
    type: 'schedule_paused'
    at: string
    /** The person the schedule ran as, whose access ended (step 5.5); empty for a deleted account. */
    by: { name: string; email: string }
    project: { id: string; name: string }
    schedule: { id: string; label: string }
  }
  | {
    id: string
    type: 'project_transfer'
    at: string
    /** The other person: who took the project, or who gave it (step 5.12). */
    by: { name: string; email: string }
    project: { id: string; name: string }
    direction: 'given' | 'received'
    oldOwnerRole: 'co-owner' | 'leave'
    cleared: number
  }

type Alerts = ReturnType<typeof useOptionalAlertModal>

const TITLE_KEYS: Record<AccountNoticeView['type'], MessageKey> = {
  credentials_reset: 'auth.notice.title.credentialsReset',
  email_changed: 'auth.notice.title.emailChanged',
  acted_as: 'auth.notice.title.actedAs',
  break_glass: 'auth.notice.title.breakGlass',
  schedule_paused: 'auth.notice.title.schedulePaused',
  project_transfer: 'auth.notice.title.projectTransfer',
}

function isView(v: unknown): v is AccountNoticeView {
  if (!v || typeof v !== 'object') return false
  const n = v as Record<string, unknown>
  const by = n.by as Record<string, unknown> | null | undefined
  const common = typeof n.id === 'string' && typeof n.at === 'string'
    && !!by && typeof by === 'object' && typeof by.name === 'string' && typeof by.email === 'string'
  if (!common) return false
  if (n.type === 'credentials_reset') {
    return (n.mode === 'link' || n.mode === 'temporary') && (n.reason === null || typeof n.reason === 'string')
  }
  if (n.type === 'acted_as') {
    return (n.reason === null || typeof n.reason === 'string') && Number.isSafeInteger(n.durationMinutes) && (n.durationMinutes as number) >= 1
  }
  if (n.type === 'break_glass') {
    const project = n.project as Record<string, unknown> | null | undefined
    return typeof n.reason === 'string' && Number.isSafeInteger(n.durationMinutes) && (n.durationMinutes as number) >= 1
      && !!project && typeof project === 'object' && typeof project.id === 'string' && typeof project.name === 'string'
  }
  if (n.type === 'schedule_paused') {
    const project = n.project as Record<string, unknown> | null | undefined
    const schedule = n.schedule as Record<string, unknown> | null | undefined
    return !!project && typeof project === 'object' && typeof project.id === 'string' && typeof project.name === 'string'
      && !!schedule && typeof schedule === 'object' && typeof schedule.id === 'string' && typeof schedule.label === 'string'
  }
  if (n.type === 'project_transfer') {
    const project = n.project as Record<string, unknown> | null | undefined
    return !!project && typeof project === 'object' && typeof project.id === 'string' && typeof project.name === 'string'
      && (n.direction === 'given' || n.direction === 'received') && (n.oldOwnerRole === 'co-owner' || n.oldOwnerRole === 'leave')
      && Number.isSafeInteger(n.cleared)
  }
  return n.type === 'email_changed' && typeof n.from === 'string' && typeof n.to === 'string' && typeof n.self === 'boolean'
}

/** The notices a sign-in answer carries; anything else in it is ignored. */
export function readNoticeViews(value: unknown): AccountNoticeView[] {
  return Array.isArray(value) ? value.filter(isView) : []
}

/**
 * What the person reads. Whoever resets a password can sign in with it first, so the notice
 * names who did it and when, and says what to do if it was not expected (feature document §7.1).
 */
export function noticeMessage(n: AccountNoticeView, translate?: (key: MessageKey) => string): string {
  const t = (key: MessageKey, fallback: string, values: Record<string, string> = {}) => {
    let result = translate ? translate(key) : fallback
    for (const [name, value] of Object.entries(values)) result = result.replace(`{${name}}`, value)
    return result
  }
  const when = new Date(n.at).toLocaleString()
  if (n.type === 'email_changed') {
    const who = n.self ? '' : `${n.by.name} (${n.by.email})`
    const body = n.self
      ? t('auth.notice.emailChanged.self', 'You changed your sign-in email from {from} to {to} on {when}.', { from: n.from, to: n.to, when })
      : t('auth.notice.emailChanged.other', '{who} changed your sign-in email from {from} to {to} on {when}.', { who, from: n.from, to: n.to, when })
    return body + ' ' + t('auth.notice.emailChanged.guidance', 'If you did not ask for this, tell your administrator: you now sign in with the new address.')
  }
  if (n.type === 'acted_as') {
    const why = n.reason
      ? t('auth.notice.reason', 'Reason: {reason}.', { reason: n.reason })
      : t('auth.notice.noReason', 'No reason was given.')
    return t('auth.notice.actedAs.body', '{who} acted as you on {when}, for up to {minutes} min, using your account and API keys. {why}', {
      who: `${n.by.name} (${n.by.email})`, when, minutes: String(n.durationMinutes), why,
    }) + ' ' + t('auth.notice.actedAs.guidance', 'If you did not expect this, tell your administrator. My account lists when it started and ended.')
  }
  if (n.type === 'break_glass') {
    return t('auth.notice.breakGlass.body', '{who}, the instance’s Root, opened break-glass access to your project “{project}” on {when}, for up to {minutes} min: read access to everything in it, raw data and files included. Reason: {reason}.', {
      who: `${n.by.name} (${n.by.email})`, project: n.project.name, when, minutes: String(n.durationMinutes), reason: n.reason,
    }) + ' ' + t('auth.notice.breakGlass.activity', 'The project’s Activity page lists it.')
  }
  if (n.type === 'schedule_paused') {
    const who = n.by.name || n.by.email
      ? `${n.by.name || n.by.email}${n.by.name && n.by.email ? ` (${n.by.email})` : ''}`
      : t('auth.notice.schedulePaused.unknownPerson', 'The person it ran as')
    const which = n.schedule.label || t('auth.notice.schedulePaused.unnamed', 'A scan schedule')
    return t('auth.notice.schedulePaused.body', '{schedule} on your project “{project}” paused on {when}: {who} no longer has access to the project, and the schedule ran as them. It stays paused until you or a co-owner confirm it in the Scans tab; it then runs as whoever confirms it.', {
      schedule: which, project: n.project.name, when, who,
    })
  }
  if (n.type === 'project_transfer') {
    const who = `${n.by.name || n.by.email}${n.by.name && n.by.email ? ` (${n.by.email})` : ''}`
    if (n.direction === 'given') {
      return t('auth.notice.projectTransfer.given', 'You gave your project “{project}” to {who} on {when}.', { project: n.project.name, who, when })
        + ' ' + (n.oldOwnerRole === 'co-owner'
          ? t('auth.notice.projectTransfer.coOwner', 'You stay on it as a co-owner.')
          : t('auth.notice.projectTransfer.left', 'You no longer have access to it.'))
    }
    const repick = n.cleared > 0
      ? t('auth.notice.projectTransfer.repick', '{count} setting(s) that used {who}’s own providers, templates or token were cleared: the project shows which, to re-pick.', { count: String(n.cleared), who })
      : ''
    return t('auth.notice.projectTransfer.received', '{who} gave you the project “{project}” on {when}: you own it now, and its scans and agent runs use your keys.', { who, project: n.project.name, when }) + (repick ? ' ' + repick : '')
  }
  const how = n.mode === 'link'
    ? t('auth.notice.passwordReset.link', 'with a reset link')
    : t('auth.notice.passwordReset.temporary', 'with a temporary password')
  const why = n.reason
    ? t('auth.notice.reason', 'Reason: {reason}.', { reason: n.reason })
    : t('auth.notice.noReason', 'No reason was given.')
  return t('auth.notice.passwordReset.body', '{who} reset your password {how} on {when}. {why}', {
    who: `${n.by.name} (${n.by.email})`, how, when, why,
  }) + ' ' + t('auth.notice.passwordReset.guidance', 'If you did not ask for this, tell your administrator: whoever resets a password can sign in with it before you do.')
}

/**
 * Shows each notice once, in the app's dialog, one after the other; resolves when the person
 * has closed them all. Outside the dialog provider it resolves at once: a notice never blocks a
 * sign-in (the account's activity list keeps it).
 */
export async function showPendingNotices(alerts: Alerts, value: unknown, translate?: (key: MessageKey) => string): Promise<void> {
  if (!alerts) return
  for (const n of readNoticeViews(value)) await alerts.alertWarning(noticeMessage(n, translate), translate ? translate(TITLE_KEYS[n.type]) : ({ credentials_reset: 'Your password was reset', email_changed: 'Your sign-in email was changed', acted_as: 'An administrator acted as you', break_glass: 'Root opened break-glass access to your project', schedule_paused: 'A scan schedule on your project paused', project_transfer: 'A project changed owner' }[n.type]))
}

/** `showPendingNotices` bound to the app's dialog: for the pages that sign a person in (step 2.10). */
export function usePendingNotices(): (value: unknown) => Promise<void> {
  const alerts = useOptionalAlertModal()
  const { t } = useI18n()
  return useCallback((value: unknown) => showPendingNotices(alerts, value, t), [alerts, t])
}
