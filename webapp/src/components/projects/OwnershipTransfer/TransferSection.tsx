'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { useOptionalAlertModal } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { fetchJson, toApiError } from '@/lib/apiError'
import type { OldOwnerRole, TransferView } from '@/lib/authz/ownershipTransfer'
import type { ShareView } from '@/lib/authz/projectShares'
import { PROJECT_TRANSFER_CHANGED_EVENT, findingIdsNote, ownRoleText, personName, splitNote, untilDate } from './transferText'
import styles from '@/components/sharing/ShareDialog.module.css'

interface TransferSectionProps {
  project: { id: string; name: string }
  /** The project's shares as the dialog listed them; null while loading or unavailable. */
  shares: ShareView[] | null
  /** Acting as someone: shown, never changed (the routes refuse it). */
  readOnly: boolean
}

type State =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'ready'; offer: TransferView | null }
  | { kind: 'error'; message: string }

const JSON_HEADERS = { 'Content-Type': 'application/json' }

/** A share the project can be given to: an active account whose share has not ended. */
const eligible = (s: ShareView) => !s.expired && (s.user.status === null || s.user.status === 'active')

/**
 * The share dialog's "Transfer ownership" section (step 5.12; SH-15), for the owner while write sharing
 * is in force (the dialog renders it then; GET .../transfer answers `role: 'owner'` to the owner only,
 * and the section hides itself for anyone else). The owner picks one of the collaborators, says whether
 * they stay as a co-owner or leave, and confirms with their password; the collaborator then accepts or
 * declines from their banner. An open offer is shown with its end date and can be cancelled.
 */
export function TransferSection({ project, shares, readOnly }: TransferSectionProps) {
  const { t, locale } = useI18n()
  const alerts = useOptionalAlertModal()
  const ids = { title: useId(), to: useId(), role: useId() }
  const base = `/api/projects/${encodeURIComponent(project.id)}/transfer`
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [toUserId, setToUserId] = useState('')
  const [role, setRole] = useState<OldOwnerRole>('co-owner')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const body = await fetchJson<{ role: string; offer: TransferView | null }>(base, undefined, t('projectTransfer.loadFailed'))
      setState(body.role === 'owner' ? { kind: 'ready', offer: body.offer } : { kind: 'hidden' })
    } catch (err) {
      const apiError = toApiError(err, 'Could not read the ownership transfer')
      setState(apiError.status === 404 ? { kind: 'hidden' } : { kind: 'error', message: apiError.message })
    }
  }, [base, t])

  useEffect(() => {
    void load()
    const reload = () => void load()
    window.addEventListener(PROJECT_TRANSFER_CHANGED_EVENT, reload)
    return () => window.removeEventListener(PROJECT_TRANSFER_CHANGED_EVENT, reload)
  }, [load])

  if (state.kind === 'hidden') return null
  const candidates = (shares ?? []).filter(eligible)
  const chosen = candidates.find((s) => s.user.id === toUserId) ?? null
  const chosenName = chosen ? personName({ id: chosen.user.id, name: chosen.user.name, email: chosen.user.email }, t) : ''

  async function cancel(offer: TransferView) {
    const title = t('projectTransfer.cancelTitle')
    if (!(await alerts?.confirm(t('projectTransfer.cancelConfirm').replace('{project}', project.name).replace('{to}', personName(offer.to, t)), title, { confirmLabel: t('projectTransfer.cancelLabel') }))) return
    setBusy(true)
    try {
      await fetchJson(`${base}/cancel`, { method: 'POST', headers: JSON_HEADERS, body: '{}' }, t('projectTransfer.cancelError'))
    } catch (err) {
      void alerts?.alertError(toApiError(err, 'Could not cancel the transfer').message, title)
    } finally {
      setBusy(false)
      window.dispatchEvent(new Event(PROJECT_TRANSFER_CHANGED_EVENT))
    }
  }

  return (
    <section className={styles.section} aria-labelledby={ids.title}>
      <h3 id={ids.title} className={styles.sectionTitle}>{t('projectTransfer.sectionTitle')}</h3>
      {state.kind === 'loading' ? (
        <p className={styles.hint} role="status">{t('projectTransfer.loading')}</p>
      ) : state.kind === 'error' ? (
        <div className={styles.error} role="alert">
          <span>{state.message}</span>
          <button type="button" className={styles.linkButton} onClick={() => { setState({ kind: 'loading' }); void load() }} >{t('projectTransfer.retry')}</button>
        </div>
      ) : state.offer ? (
        <div className={styles.callout} role="status" aria-label={t('projectTransfer.offeredAria')}>
          <p>
            {t('projectTransfer.offeredTo').replace('{to}', personName(state.offer.to, t)).replace('{date}', untilDate(state.offer.expiresAt, locale)).replace('{role}', ownRoleText(state.offer.oldOwnerRole, t))}
            {state.offer.status === 'failed' && ` ${t('projectTransfer.lastAttemptAgain').replace('{error}', state.offer.error ?? t('projectTransfer.failed'))}`}
            {state.offer.status === 'in_progress' && ` ${t('projectTransfer.inProgress')}`}
            {state.offer.graphMayBeSplit && ` ${splitNote('cancel', t)}`}
          </p>
          {!readOnly && state.offer.status !== 'in_progress' && (
            <button type="button" className={styles.linkButton} disabled={busy} onClick={() => void cancel(state.offer!)}>{t('projectTransfer.cancelLabel')}</button>
          )}
        </div>
      ) : candidates.length === 0 ? (
        <p className={styles.hint}>{t('projectTransfer.noCandidates')}</p>
      ) : (
        <div className={styles.form}>
          <p className={styles.hint}>
            {t('projectTransfer.intro')}
          </p>
          <div className={styles.row}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor={ids.to}>{t('projectTransfer.newOwner')}</label>
              <select id={ids.to} className={styles.input} value={toUserId} onChange={(e) => setToUserId(e.target.value)} disabled={readOnly || busy}>
                <option value="">{t('projectTransfer.pickCollaborator')}</option>
                {candidates.map((s) => (
                  <option key={s.user.id} value={s.user.id}>{personName({ id: s.user.id, name: s.user.name, email: s.user.email })}</option>
                ))}
              </select>
            </div>
            <fieldset className={styles.field} aria-labelledby={ids.role}>
              <span id={ids.role} className={styles.label}>{t('projectTransfer.thenYou')}</span>
              {(['co-owner', 'leave'] as const).map((r) => (
                <label key={r} className={styles.choice}>
                  <input type="radio" name={ids.role} value={r} checked={role === r} onChange={() => setRole(r)} disabled={readOnly || busy} />
                  <span>{r === 'co-owner' ? t(r === 'co-owner' ? 'projectTransfer.stayCoOwner' : 'projectTransfer.leaveProject')}</span>
                </label>
              ))}
            </fieldset>
          </div>
          <p className={styles.notice}>{findingIdsNote(t)}</p>
          <div className={styles.actions}>
            <button type="button" className="primaryButton" disabled={readOnly || busy || !chosen} onClick={() => setConfirming(true)}>
              {t('projectTransfer.offerOwnership')}
            </button>
          </div>
        </div>
      )}
      <StepUpModal
        isOpen={confirming}
        title={t('projectTransfer.offerTitle')}
        message={t('projectTransfer.offerMessage').replace('{project}', project.name).replace('{to}', chosenName).replace('{role}', ownRoleText(role, t))}
        confirmLabel={t('projectTransfer.offerLabel')}
        onConfirm={async (pw) => {
          await fetchJson(base, {
            method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ toUserId, oldOwnerRole: role, stepUpPassword: pw }),
          }, t('projectTransfer.offerError'))
          setToUserId('')
          window.dispatchEvent(new Event(PROJECT_TRANSFER_CHANGED_EVENT))
        }}
        onClose={() => setConfirming(false)}
      />
    </section>
  )
}

export default TransferSection
