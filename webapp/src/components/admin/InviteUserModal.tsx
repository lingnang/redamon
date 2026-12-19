'use client'

import { useState, type FormEvent } from 'react'
import { MailX, Send } from 'lucide-react'
import { CopyButton, Modal, useOptionalAlertModal } from '@/components/ui'
import { fetchJson, toApiError } from '@/lib/apiError'
import { ActionLabel } from './ActionLabel'
import { InitialSetPicker, NO_INITIAL_SET, initialSetFields, type InitialSetChoice } from './InitialSetPicker'
import styles from '@/app/settings/users/page.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/** A link as the invite routes answer it: shown once, never stored by the page. */
export interface InviteLink {
  link: string
  expiresAt: string
  localhostWarning: boolean
}

/**
 * The link, once (step 2.9, ID-14): a read-only field with Copy, its expiry, and, while the
 * instance has no public address, the warning that only this computer can open it. A reset link
 * (step 2.10) is shown the same way.
 */
export function InviteLinkPanel({ result, id, kind = 'invite' }: { result: InviteLink; id: string; kind?: 'invite' | 'reset' }) {
  const { t, locale } = useI18n()
  const what = kind === 'invite' ? t('admin.invite') : t('admin.reset')
  return (
    <div className={styles.form}>
      <div className={styles.field}>
        <label className={styles.label} htmlFor={id}>{kind === 'invite' ? t('admin.inviteLink') : t('admin.resetLink')}</label>
        <div className={styles.actions}>
          <input
            id={id}
            className={styles.input}
            value={result.link}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
            aria-describedby={`${id}-hint`}
          />
          <CopyButton text={result.link} title={t('admin.copyLink').replace('{kind}', what)} />
        </div>
        <span id={`${id}-hint`} className={styles.hint}>
          {t('admin.inviteLinkExpiry').replace('{expiry}', new Date(result.expiresAt).toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US'))} {kind === 'invite' ? t('admin.inviteLinkSingleUse') : t('admin.resetLinkSingleUse')}
        </span>
      </div>
      {result.localhostWarning && (
        <div className={styles.error} role="note">
          {t('admin.localhostInviteWarning')}
        </div>
      )}
    </div>
  )
}

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  /** An account was created: the list must be read again. */
  onInvited: () => void
  /** The signed-in person, whose permissions decide the sets they may choose (step 3.13). */
  selfId?: string
}

/**
 * "Invite user", the default way to add a person with the identity switch on (ID-36): the
 * admin gives a name and an address and gets a link; the person chooses their own password, so
 * the admin never knows a working one. The account is always a member. With the permissions
 * switch on, a person who assigns sets also chooses the one it starts with (ID-28).
 */
export function InviteUserModal({ isOpen, onClose, onInvited, selfId }: ModalProps) {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [setChoice, setSetChoice] = useState<InitialSetChoice>(NO_INITIAL_SET)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<InviteLink | null>(null)

  function close() {
    setName('')
    setEmail('')
    setSetChoice(NO_INITIAL_SET)
    setError('')
    setResult(null)
    onClose()
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (busy) return
    setError('')
    if (!name.trim() || !email.trim()) {
      setError(t('admin.nameAndEmailRequired'))
      return
    }
    const fields = initialSetFields(setChoice, t('admin.enterPasswordToGiveSet'))
    if ('error' in fields) {
      setError(fields.error)
      return
    }
    setBusy(true)
    try {
      const answer = await fetchJson<InviteLink>('/api/users/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), ...fields }),
      }, t('admin.couldNotInviteUser'))
      setResult({ link: answer.link, expiresAt: answer.expiresAt, localhostWarning: answer.localhostWarning })
      onInvited()
    } catch (err) {
      setError(toApiError(err, t('admin.couldNotInviteUser')).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={close} title={t('admin.inviteUser')}>
      {result ? (
        <div className={styles.form}>
          <InviteLinkPanel result={result} id="invite-user-link" />
          <div className={styles.modalActions}>
            <button type="button" className="primaryButton" onClick={close}>{t('admin.done')}</button>
          </div>
        </div>
      ) : (
        <form className={styles.form} onSubmit={submit} noValidate>
          {error && <div className={styles.error} role="alert">{error}</div>}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="invite-user-name">{t('admin.name')}</label>
            <input id="invite-user-name" className={styles.input} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="invite-user-email">{t('admin.email')}</label>
            <input
              id="invite-user-email"
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-describedby="invite-user-email-hint"
            />
            <span id="invite-user-email-hint" className={styles.hint}>
              {t('admin.invitedPersonPasswordHint')}
            </span>
          </div>
          <InitialSetPicker idPrefix="invite-user" selfId={selfId} value={setChoice} onChange={setSetChoice} />
          <div className={styles.modalActions}>
            <button type="button" className={styles.actionButton} onClick={close}>{t('admin.cancel')}</button>
            <button type="submit" className="primaryButton" disabled={busy}>
              {busy ? t('admin.creating') : t('admin.createInviteLink')}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

interface RowProps {
  user: { id: string; name: string }
  buttonClassName: string
  dangerClassName: string
  /** The list must be read again. */
  onChanged: () => void
}

/**
 * Resend and Cancel invite on an invited row (step 2.9). Each is confirmed through the app's
 * dialog first (outside it nothing is sent); a refusal shows the server's message.
 */
export function InviteRowActions({ user, buttonClassName, dangerClassName, onChanged }: RowProps) {
  const { t } = useI18n()
  const alerts = useOptionalAlertModal()
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState<InviteLink | null>(null)
  const base = `/api/users/${encodeURIComponent(user.id)}/invite`

  async function post<T>(path: string, failed: string): Promise<T> {
    return fetchJson<T>(`${base}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }, failed)
  }

  async function resend() {
    const ok = await alerts?.confirm(
      t('admin.resendInviteConfirm').replace('{name}', user.name),
      t('admin.resendInvite'),
      { confirmLabel: t('admin.resend') },
    )
    if (!ok) return
    setBusy(true)
    try {
      setResent(await post<InviteLink>('resend', t('admin.couldNotResendInvite')))
    } catch (err) {
      void alerts?.alertError(toApiError(err, t('admin.couldNotResendInvite')).message, user.name)
    } finally {
      setBusy(false)
    }
  }

  async function cancel() {
    const ok = await alerts?.dangerConfirm(
      t('admin.cancelInviteConfirm').replace('{name}', user.name),
      t('admin.cancelInvite'),
      { confirmLabel: t('admin.cancelInvite'), cancelLabel: t('admin.keepInvite') },
    )
    if (!ok) return
    setBusy(true)
    try {
      await post('cancel', t('admin.couldNotCancelInvite'))
    } catch (err) {
      void alerts?.alertError(toApiError(err, t('admin.couldNotCancelInvite')).message, user.name)
    } finally {
      setBusy(false)
      onChanged()
    }
  }

  return (
    <>
      <button type="button" className={buttonClassName} disabled={busy} aria-label={`${t('admin.resendInvite')} ${user.name}`} onClick={() => void resend()}>
        <ActionLabel icon={Send}>{t('admin.resend')}</ActionLabel>
      </button>
      <button
        type="button"
        className={`${buttonClassName} ${dangerClassName}`}
        disabled={busy}
        aria-label={`${t('admin.cancelInvite')} ${user.name}`}
        onClick={() => void cancel()}
      >
        <ActionLabel icon={MailX}>{t('admin.cancelInvite')}</ActionLabel>
      </button>
      <Modal isOpen={resent !== null} onClose={() => setResent(null)} title={`${t('admin.inviteLinkFor')} ${user.name}`}>
        {resent && (
          <div className={styles.form}>
            <InviteLinkPanel result={resent} id={`invite-link-${user.id}`} />
            <div className={styles.modalActions}>
              <button type="button" className="primaryButton" onClick={() => setResent(null)}>{t('admin.done')}</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
