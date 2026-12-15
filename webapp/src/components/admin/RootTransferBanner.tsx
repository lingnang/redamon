'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Crown } from 'lucide-react'
import { useOptionalAlertModal } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { fetchJson, toApiError } from '@/lib/apiError'
import styles from './AdminNotices.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/** Fired after an offer is made, accepted, declined or cancelled: the banner reads it again. */
export const ROOT_TRANSFER_CHANGED_EVENT = 'redamon:root-transfer-changed'

export interface RootTransferOffer {
  toUserId: string
  toEmail: string
  fromEmail: string
  /** ISO time the offer ends. */
  expiresAt: string
  /** The signed-in admin is the recipient (else it is Root, who made it). */
  forYou: boolean
}


/**
 * The header's Root transfer banner (step 2.6, ID-07): admins only, identity switch on. It reads
 * the pending offer from GET /api/root/transfer, which answers only Root and the recipient. The
 * recipient accepts with its own password (both accounts sign in again, so the browser goes to
 * /login) or declines; Root may cancel. Declining and cancelling are confirmed through the app's
 * dialog; refusals show the server's message and code. No offer, or a failed read: nothing (a
 * banner never blocks the page).
 */
export function RootTransferBanner() {
  const { t } = useI18n()
  const alerts = useOptionalAlertModal()
  const [offer, setOffer] = useState<RootTransferOffer | null>(null)
  const [accepting, setAccepting] = useState(false)
  const [busy, setBusy] = useState(false)
  // Only the latest read lands: one that a change event overtook answers what was true before it.
  const reads = useRef(0)

  const load = useCallback(async () => {
    const mine = ++reads.current
    let next: RootTransferOffer | null = null
    try {
      const res = await fetch('/api/root/transfer', { cache: 'no-store' })
      const body = res.ok ? await res.json() as { offer?: RootTransferOffer | null } : null
      next = body?.offer ?? null
    } catch {
      next = null
    }
    if (mine === reads.current) setOffer(next)
  }, [])

  useEffect(() => {
    void load()
    const reload = () => void load()
    window.addEventListener(ROOT_TRANSFER_CHANGED_EVENT, reload)
    return () => window.removeEventListener(ROOT_TRANSFER_CHANGED_EVENT, reload)
  }, [load])

  if (!offer) return null
  const until = offer.expiresAt.slice(0, 10)

  async function withdraw(message: string, title: string, label: string) {
    if (!(await alerts?.confirm(message, title, { confirmLabel: label }))) return
    setBusy(true)
    try {
      await fetchJson('/api/root/transfer/cancel', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      }, t('admin.couldNotWithdrawRootTransfer'))
    } catch (err) {
      void alerts?.alertError(toApiError(err, t('admin.couldNotWithdrawRootTransfer')).message, title)
    } finally {
      setBusy(false)
      window.dispatchEvent(new Event(ROOT_TRANSFER_CHANGED_EVENT))
    }
  }

  if (!offer.forYou) {
    return (
      <div role="status" aria-label={t('admin.rootTransferPending')} className={`${styles.banner} ${styles.rootNotice}`}>
        <Crown size={14} className={styles.icon} aria-hidden />
        <span>
          {t('admin.rootOfferedTo').replace('{email}', offer.toEmail).replace('{until}', until)}{' '}
        </span>
        <button
          type="button"
          className={styles.bannerAction}
          disabled={busy}
          onClick={() => void withdraw(t('admin.cancelRootOfferConfirm').replace('{email}', offer.toEmail), t('admin.cancelRootTransfer'), t('admin.cancelTheOffer'))}
        >
          {t('admin.cancelTheOffer')}
        </button>
      </div>
    )
  }

  return (
    <div role="status" aria-label={t('admin.rootTransferOfferedToYou')} className={`${styles.banner} ${styles.rootNotice}`}>
      <Crown size={14} className={styles.icon} aria-hidden />
      <span>
        {t('admin.rootOfferedToYou').replace('{email}', offer.fromEmail).replace('{until}', until)}{' '}
      </span>
      <button type="button" className={styles.bannerAction} disabled={busy} onClick={() => setAccepting(true)}>
        {t('admin.acceptRoot')}
      </button>
      <button
        type="button"
        className={styles.bannerAction}
        disabled={busy}
        onClick={() => void withdraw(t('admin.declineRootConfirm').replace('{email}', offer.fromEmail), t('admin.declineRoot'), t('admin.decline'))}
      >
        {t('admin.decline')}
      </button>
      <StepUpModal
        isOpen={accepting}
        title={t('admin.acceptRoot')}
        message={t('admin.acceptRootConfirm')}
        confirmLabel={t('admin.acceptRoot')}
        onConfirm={async (pw) => {
          await fetchJson('/api/root/transfer/accept', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stepUpPassword: pw }),
          }, t('admin.couldNotAcceptRoot'))
          // Both sessions ended; this browser's cookie was cleared on the answer.
          window.location.replace('/login')
        }}
        onClose={() => setAccepting(false)}
      />
    </div>
  )
}
