'use client'

import { useCallback, useEffect, useState } from 'react'
import { ApiError, fetchJson, toApiError } from '@/lib/apiError'
import {
  ADMIN_CHANGE_LINES, MEMBER_CHANGE_LINES, plural, type WhatsNewAnswer,
} from './updateNotes'
import styles from './AdminNotices.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type View =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'error'; message: string }
  | { kind: 'shown'; stdioMembers: WhatsNewAnswer['stdioMembers'] }

const ENDPOINT = '/api/admin/whats-new'

/**
 * The one-time "What changed in this update" card of the Users page (HD-32): shown to each
 * admin until that admin dismisses it, and never on an install where nothing changed (the
 * route's `applies`). It renders nothing while it loads or for a refusal.
 */
export function WhatChangedCard() {
  const { t } = useI18n()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [dismissing, setDismissing] = useState(false)
  const [dismissError, setDismissError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const answer = await fetchJson<WhatsNewAnswer>(ENDPOINT, { cache: 'no-store' }, t('admin.couldNotLoadUpdateNotes'))
      setView(answer.dismissed || !answer.applies
        ? { kind: 'hidden' }
        : { kind: 'shown', stdioMembers: Array.isArray(answer.stdioMembers) ? answer.stdioMembers : [] })
    } catch (err) {
      const e = toApiError(err, 'Could not load the update notes')
      setView(e instanceof ApiError && e.status === 403 ? { kind: 'hidden' } : { kind: 'error', message: e.message })
    }
  }, [t])

  useEffect(() => { void load() }, [load])

  async function dismiss() {
    setDismissing(true)
    setDismissError(null)
    try {
      await fetchJson(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dismiss' }),
      }, t('admin.couldNotDismissUpdateNotes'))
      setView({ kind: 'hidden' })
    } catch (err) {
      setDismissError(toApiError(err, 'Could not dismiss the update notes').message)
    } finally {
      setDismissing(false)
    }
  }

  if (view.kind === 'loading' || view.kind === 'hidden') return null
  if (view.kind === 'error') {
    return (
      <p role="status" className={styles.error}>
        {t('admin.couldNotLoadUpdateNotes')}: {view.message}{' '}
        <button type="button" className="textButton" onClick={() => { setView({ kind: 'loading' }); void load() }}>{t('admin.retry')}</button>
      </p>
    )
  }

  return (
    <section aria-labelledby="whats-new-title" className={styles.card}>
      <h2 id="whats-new-title" className={styles.cardTitle}>{t('admin.whatChangedInUpdate')}</h2>
      <h3 className={styles.cardSubtitle}>{t('admin.forAdmins')}</h3>
      <ul className={styles.list}>
        {[1, 2, 3].map((n) => <li key={n}>{t(`admin.updateAdmin${n}` as never)}</li>)}
      </ul>
      <h3 className={styles.cardSubtitle}>{t('admin.forMembers')}</h3>
      <ul className={styles.list}>
        {[1, 2, 3, 4, 5, 6].map((n) => <li key={n}>{t(`admin.updateMember${n}` as never)}</li>)}
      </ul>
      {view.stdioMembers.length > 0 && (
        <>
          <h3 className={styles.cardSubtitle}>{t('admin.stdioServersNoLongerLoad')}</h3>
          <p className={styles.cardText}>
            {t('admin.stdioServersExplanation')}
          </p>
          <ul className={styles.list}>
            {view.stdioMembers.map(m => (
              <li key={m.id}>{m.name} ({m.email}): {t('admin.serverCount').replace('{count}', String(m.servers))}</li>
            ))}
          </ul>
        </>
      )}
      {dismissError && <p role="alert" className={styles.inlineError}>{dismissError}</p>}
      <div className={styles.actions} style={{ marginTop: 'var(--space-3)' }}>
        <button type="button" className="secondaryButton" onClick={dismiss} disabled={dismissing}>
          {dismissing ? t('admin.saving') : t('admin.gotIt')}
        </button>
      </div>
    </section>
  )
}
