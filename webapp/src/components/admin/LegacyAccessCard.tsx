'use client'

import { useCallback, useEffect, useState } from 'react'
import { useOptionalAlertModal } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { ApiError, fetchJson, toApiError } from '@/lib/apiError'
import {
  LEGACY_GRANT_LABELS, LEGACY_GRANTS_CHANGED_EVENT, LEGACY_REVIEW_ANCHOR,
  type LegacyDecisionAnswer, type LegacyGrant, type LegacyGrantsAnswer, type LegacyHolderView,
} from './updateNotes'
import styles from './AdminNotices.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type View =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; holders: LegacyHolderView[]; pending: number; keepDays: number | null }

type Decision =
  | { action: 'keep' | 'remove'; userId: string; grant: LegacyGrant }
  | { action: 'keep_all' | 'remove_all' }

const ENDPOINT = '/api/admin/legacy-grants'

/**
 * The review of the shared tools members kept at the upgrade (HD-29, the feature document's
 * §14.7 card), on the Users page. It never blocks: nothing renders while it loads, for a
 * refusal or when nobody holds a grant, and "Decide later" folds it to one line. A removal
 * is confirmed first, since nothing can add a grant again.
 *
 * With the permissions switch on (the listing says `overrides`, step 3.15) a Keep is an override
 * that ends after `keepDays` days, given through the account's permissions: the server asks for
 * the admin's own password (`step_up_required`), and the card asks for it and sends it once.
 */
export function LegacyAccessCard() {
  const { t } = useI18n()
  const grantLabel = (grant: LegacyGrant) => ({ kali_terminal: t('admin.legacyKaliTerminal'), shell_sessions: t('admin.legacyShellSessions'), tunnels: t('admin.legacyTunnels') } as Record<string, string>)[grant] ?? LEGACY_GRANT_LABELS[grant]
  const notGivenBack = t('admin.legacyGrantCannotBeRestored')
  const alerts = useOptionalAlertModal()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [later, setLater] = useState(false)
  const [stepUp, setStepUp] = useState<Decision | null>(null)

  const load = useCallback(async () => {
    try {
      const answer = await fetchJson<LegacyGrantsAnswer>(ENDPOINT, { cache: 'no-store' }, t('admin.couldNotLoadLegacyAccessReview'))
      const holders = Array.isArray(answer.holders) ? answer.holders.filter(h => h.grants.length > 0) : []
      const keepDays = answer.overrides ? answer.keepDays ?? null : null
      setView(holders.length === 0 ? { kind: 'hidden' } : { kind: 'loaded', holders, pending: answer.pending ?? 0, keepDays })
    } catch (err) {
      const e = toApiError(err, t('admin.couldNotLoadLegacyAccessReview'))
      setView(e instanceof ApiError && e.status === 403 ? { kind: 'hidden' } : { kind: 'error', message: e.message })
    }
  }, [t])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch in an effect: load() sets the view only once the read answers
  useEffect(() => { void load() }, [load])

  const send = (decision: Decision, stepUpPassword?: string) => fetchJson<LegacyDecisionAnswer>(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(stepUpPassword ? { ...decision, stepUpPassword } : decision),
  }, t('admin.couldNotSaveLegacyAccessDecision'))

  function reportUnclosed(answer: LegacyDecisionAnswer) {
    const unclosed = answer.terminal?.error ?? (answer.terminals?.failed ? `${answer.terminals.failed} not confirmed` : null)
    if (unclosed) {
      void alerts?.alertWarning(
        t('admin.legacyTerminalCloseNotConfirmed').replace('{error}', unclosed),
        t('admin.terminalCloseNotConfirmedTitle'),
      )
    }
  }

  async function settled() {
    window.dispatchEvent(new Event(LEGACY_GRANTS_CHANGED_EVENT))
    await load()
  }

  async function decide(decision: Decision, confirm?: { title: string; message: string; label: string }) {
    // Outside the app shell there is no dialog to ask with: a removal is then not made.
    if (confirm && !(await alerts?.dangerConfirm(confirm.message, confirm.title, { confirmLabel: confirm.label }))) return
    setBusy(true)
    try {
      reportUnclosed(await send(decision))
    } catch (err) {
      const e = toApiError(err, t('admin.couldNotSaveLegacyAccessDecision'))
      if (e instanceof ApiError && e.code === 'step_up_required') {
        setStepUp(decision)
        setBusy(false)
        return
      }
      void alerts?.alertError(e.message, t('admin.legacyAccess'))
    }
    await settled()
    setBusy(false)
  }

  // Thrown, the dialog stays open and shows why (a wrong password, a refusal).
  async function confirmWithPassword(password: string) {
    if (!stepUp) return
    reportUnclosed(await send(stepUp, password))
    setStepUp(null)
    await settled()
  }

  if (view.kind === 'loading' || view.kind === 'hidden') return null
  if (view.kind === 'error') {
    return (
      <p role="status" className={styles.error}>
        {t('admin.couldNotLoadLegacyAccessReview')}: {view.message}{' '}
        <button type="button" className="textButton" onClick={() => { setView({ kind: 'loading' }); void load() }}>{t('admin.retry')}</button>
      </p>
    )
  }

  const { holders, pending, keepDays } = view
  const grantCount = holders.reduce((n, h) => n + h.grants.length, 0)

  const removeOne = (h: LegacyHolderView, grant: LegacyGrant) => decide({ action: 'remove', userId: h.id, grant }, {
    title: t('admin.removeLegacyAccess'),
    label: t('admin.remove'),
    message: t('admin.removeLegacyGrantConfirm').replace('{grant}', grantLabel(grant)).replace('{name}', h.name).replace('{terminal}', grant === 'kali_terminal' ? `，${t('admin.openKaliTerminalClosed')}` : '').replace('{restore}', notGivenBack),
  })

  const table = (
    <table className={styles.holders}>
      <thead>
        <tr><th scope="col" >{t('admin.account')}</th><th scope="col">{t('admin.keptFromPreviousVersion')}</th></tr>
      </thead>
      <tbody>
        {holders.map(h => (
          <tr key={h.id}>
            <td>{h.name}<span className={styles.email}>{h.email}</span></td>
            <td>
              {h.grants.map(({ grant, state, expiresAt }) => (
                <div key={grant} className={styles.grant}>
                  <span className={styles.grantLabel}>{grantLabel(grant)}</span>
                  {state === 'kept' ? (
                    <span className={styles.kept}>{expiresAt ? t('admin.keptUntil').replace('{date}', new Date(expiresAt).toLocaleDateString()) : t('admin.kept')}</span>
                  ) : (
                    <button
                      type="button" className={styles.small} disabled={busy}
                      aria-label={`${t('admin.keep')} ${grantLabel(grant)} ${t('admin.for')} ${h.name}`}
                      onClick={() => decide({ action: 'keep', userId: h.id, grant })}
                    >{t('admin.keep')}</button>
                  )}
                  <button
                    type="button" className={`${styles.small} ${styles.danger}`} disabled={busy}
                    aria-label={`${t('admin.remove')} ${grantLabel(grant)} ${t('admin.from')} ${h.name}`}
                    onClick={() => removeOne(h, grant)}
                  >{t('admin.remove')}</button>
                </div>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  const stepUpDialog = stepUp && (
    <StepUpModal
      isOpen
      title={t('admin.keepLegacyAccess')}
      message={t('admin.keepLegacyAccessConfirm').replace('{days}', String(keepDays ?? 0))}
      confirmLabel={stepUp.action === 'keep_all' ? t('admin.keepAll') : t('admin.keep')}
      onConfirm={confirmWithPassword}
      onClose={() => setStepUp(null)}
    />
  )

  if (pending === 0) {
    return (
      <details id={LEGACY_REVIEW_ANCHOR} className={styles.card} aria-busy={busy}>
        <summary className={styles.summary}>
          {t('admin.legacyKeptSummary').replace('{count}', String(holders.length))}
        </summary>
        <p className={styles.cardText} style={{ marginTop: 'var(--space-3)' }}>
          {t('admin.legacyKeepExplanation')} {notGivenBack}
        </p>
        {table}
        {stepUpDialog}
      </details>
    )
  }

  if (later) {
    return (
      <div id={LEGACY_REVIEW_ANCHOR} className={`${styles.card} ${styles.cardWarning}`}>
        {t('admin.legacyPendingSummary').replace('{count}', String(pending))}{' '}
        <button type="button" className="textButton" onClick={() => setLater(false)}>{t('admin.reviewNow')}</button>
      </div>
    )
  }

  const title = t('admin.legacyReviewTitle').replace('{count}', String(holders.length))
  return (
    <section
      id={LEGACY_REVIEW_ANCHOR} aria-labelledby="legacy-access-title" aria-busy={busy}
      className={`${styles.card} ${styles.cardWarning}`}
    >
      <h2 id="legacy-access-title" className={styles.cardTitle}>{title}</h2>
      <p className={styles.cardText}>
        {t('admin.legacyReviewDescription')}
      </p>
      {keepDays !== null && (
        <p className={styles.cardText}>
          {t('admin.legacyOverrideExpiryHint').replace('{days}', String(keepDays))}
        </p>
      )}
      {table}
      <div className={styles.actions}>
        <button
          type="button" className="secondaryButton" disabled={busy}
          onClick={() => decide({ action: 'remove_all' }, {
            title: t('admin.removeAllLegacyAccess'),
            label: t('admin.removeAll'),
            message: t('admin.removeAllLegacyAccessConfirm').replace('{grants}', String(grantCount)).replace('{people}', String(holders.length)).replace('{restore}', notGivenBack),
          })}
        >{t('admin.removeAllRecommended')}</button>
        <button type="button" className="secondaryButton" disabled={busy} onClick={() => decide({ action: 'keep_all' })}>
          {t('admin.keepAll')}
        </button>
        <button type="button" className="textButton" disabled={busy} onClick={() => setLater(true)}>{t('admin.decideLater')}</button>
      </div>
      {stepUpDialog}
    </section>
  )
}
