'use client'

import { useState } from 'react'
import { Ban, LogOut, UserCheck } from 'lucide-react'
import { useOptionalAlertModal } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { fetchJson, toApiError } from '@/lib/apiError'
import { ActionLabel } from './ActionLabel'
import { useI18n } from '@/i18n/I18nProvider'

export interface StatusRowUser {
  id: string
  name: string
  role: string
  /** active | invited | disabled; a row from an older server has none and reads as active. */
  status?: string
}

interface AgentPart { stopped?: number; closed?: number; error?: string }
interface StatusAnswer {
  changed?: boolean
  agent?: { runs?: AgentPart; sockets?: AgentPart }
}

interface Props {
  user: StatusRowUser
  selfId: string | undefined
  /** RBAC_IDENTITY_ENABLED is on (`rbac.identity` of /api/auth/me): disable and sign-out exist. */
  identity: boolean
  /** The viewer is the confirmed Root (switch on): another admin's row is its to act on, with its password. */
  manageAdmins?: boolean
  /**
   * The actions the server says the viewer may take on this account (the admin console's directory,
   * step 6.2): a button shows only when its action is listed too. Absent: every action the rules
   * above offer, as on the Users page.
   */
  allowed?: { disable: boolean; enable: boolean; revoke: boolean }
  buttonClassName: string
  dangerClassName: string
  /** The list must be read again: a status changed. */
  onChanged: () => void
}

type Action = 'disable' | 'enable' | 'revoke' | 'revoke-all'

const ENDPOINT: Record<Action, (id: string) => string> = {
  disable: (id) => `/api/users/${encodeURIComponent(id)}/disable`,
  enable: (id) => `/api/users/${encodeURIComponent(id)}/enable`,
  revoke: (id) => `/api/users/${encodeURIComponent(id)}/revoke-sessions`,
  'revoke-all': () => '/api/auth/sessions/revoke-all',
}

/** The agent parts that did not answer, in words, or null when everything it held was ended. */
function agentUnconfirmed(answer: StatusAnswer): string | null {
  const parts = [answer.agent?.runs?.error, answer.agent?.sockets?.error].filter(Boolean)
  return parts.length ? [...new Set(parts)].join(', ') : null
}

/**
 * Disable, Enable and "Sign out everywhere" on a Users page row (step 2.3, ID-13, ID-21).
 * What is offered follows the server's rules, which still decide: admins act on members;
 * another admin's status and sessions are the confirmed Root's (step 2.6), so only Root sees
 * buttons there, each asking for Root's password (step-up); the own row offers "Sign out
 * everywhere" for this account. Enable is offered on a disabled row whatever the identity
 * switch; with the switch off, enabling another admin asks for the admin's own password.
 * Every action is confirmed first; outside the app shell there is no dialog to ask with, and
 * nothing is done.
 */
export function AccountStatusActions({ user, selfId, identity, manageAdmins = false, allowed, buttonClassName, dangerClassName, onChanged }: Props) {
  const { t } = useI18n()
  const failed = (action: Action) => ({ disable: t('admin.couldNotDisableAccount'), enable: t('admin.couldNotEnableAccount'), revoke: t('admin.couldNotSignOutAccount'), 'revoke-all': t('admin.couldNotSignOutEverywhere') })[action]
  const stepUpWords = { disable: { title: t('admin.disableAdmin'), label: t('admin.disable') }, enable: { title: t('admin.enableAdmin'), label: t('admin.enable') }, revoke: { title: t('admin.signAdminOutEverywhere'), label: t('admin.signOutEverywhere') } }
  const alerts = useOptionalAlertModal()
  const [busy, setBusy] = useState(false)
  const [stepUp, setStepUp] = useState<Exclude<Action, 'revoke-all'> | null>(null)
  const status = user.status ?? 'active'
  const self = user.id === selfId
  const admin = user.role === 'admin'

  async function send(action: Action, body: Record<string, unknown> = {}): Promise<StatusAnswer> {
    return fetchJson<StatusAnswer>(ENDPOINT[action](user.id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, failed(action))
  }

  async function run(action: Action, confirm: { title: string; message: string; label: string; danger?: boolean }) {
    const ask = confirm.danger ? alerts?.dangerConfirm : alerts?.confirm
    if (!(await ask?.(confirm.message, confirm.title, { confirmLabel: confirm.label }))) return
    setBusy(true)
    try {
      const answer = await send(action)
      if (action === 'revoke-all') {
        // This browser's cookie is gone too.
        window.location.replace('/login')
        return
      }
      const unconfirmed = agentUnconfirmed(answer)
      if (unconfirmed) {
        void alerts?.alertWarning(
          t('admin.agentSessionsNotConfirmed').replace('{name}', user.name).replace('{error}', unconfirmed),
          t('admin.agentSessionsNotConfirmedTitle'),
        )
      }
    } catch (err) {
      void alerts?.alertError(toApiError(err, failed(action)).message, user.name)
    } finally {
      onChanged()
      setBusy(false)
    }
  }

  const disable = () => run('disable', {
    title: t('admin.disableAccount'),
    message: t('admin.disableAccountConfirm').replace('{name}', user.name),
    label: t('admin.disable'),
    danger: true,
  })
  const enable = () => run('enable', {
    title: t('admin.enableAccount'),
    message: t('admin.enableAccountConfirm').replace('{name}', user.name),
    label: t('admin.enable'),
  })
  const revoke = () => run(self ? 'revoke-all' : 'revoke', {
    title: t('admin.signOutEverywhere'),
    message: self
      ? t('admin.signOutYourselfConfirm')
      : t('admin.signOutAccountConfirm').replace('{name}', user.name),
    label: t('admin.signOutEverywhere'),
    danger: true,
  })

  // Another admin: Root's with the switch on; with it off only Enable exists, under Phase 1's step-up.
  const rootRow = identity && admin && !self
  const actsOnRow = !rootRow || manageAdmins
  const showEnable = status === 'disabled' && !self && actsOnRow && (allowed?.enable ?? true)
  const showRevoke = identity && status === 'active' && (self || actsOnRow) && (allowed?.revoke ?? true)
  const showDisable = identity && status === 'active' && !self && actsOnRow && (allowed?.disable ?? true)
  const needsStepUp = (action: Exclude<Action, 'revoke-all'>) => (rootRow ? manageAdmins : !identity && admin && action === 'enable')

  return (
    <>
      {showEnable && (
        <button
          type="button"
          className={buttonClassName}
          disabled={busy}
          aria-label={`${t('admin.enable')} ${user.name}`}
          onClick={() => (needsStepUp('enable') ? setStepUp('enable') : void enable())}
        >
          <ActionLabel icon={UserCheck}>{t('admin.enable')}</ActionLabel>
        </button>
      )}
      {showRevoke && (
        <button type="button" className={buttonClassName} disabled={busy} aria-label={`${t('admin.signOutEverywhere')} ${self ? t('admin.yourAccount') : user.name}`} onClick={() => (!self && needsStepUp('revoke') ? setStepUp('revoke') : void revoke())}>
          <ActionLabel icon={LogOut}>{t('admin.signOutEverywhere')}</ActionLabel>
        </button>
      )}
      {showDisable && (
        <button type="button" className={`${buttonClassName} ${dangerClassName}`} disabled={busy} aria-label={`${t('admin.disable')} ${user.name}`} onClick={() => (needsStepUp('disable') ? setStepUp('disable') : void disable())}>
          <ActionLabel icon={Ban}>{t('admin.disable')}</ActionLabel>
        </button>
      )}
      {admin && !self && (
        <StepUpModal
          isOpen={stepUp !== null}
          title={stepUp ? stepUpWords[stepUp].title : ''}
          message={t('admin.adminStatusStepUpConfirm').replace('{action}', stepUp === 'disable' ? t('admin.disable') : stepUp === 'revoke' ? t('admin.signOutEverywhere') : t('admin.enable')).replace('{name}', user.name)}
          confirmLabel={stepUp ? stepUpWords[stepUp].label : ''}
          onConfirm={async (pw) => {
            if (!stepUp) return
            try {
              await send(stepUp, { stepUpPassword: pw })
            } finally {
              onChanged()
            }
          }}
          onClose={() => setStepUp(null)}
        />
      )}
    </>
  )
}
