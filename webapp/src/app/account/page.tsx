'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { KeyRound } from 'lucide-react'
import { useAuth } from '@/providers/AuthProvider'
import { useAlertModal, WikiInfoButton } from '@/components/ui'
import { usePasswordPolicy } from '@/hooks/usePasswordPolicy'
import { BASE_PASSWORD_POLICY, validateNewPassword } from '@/lib/authz/passwordPolicy'
import { readApiError, toApiError } from '@/lib/apiError'
import { ActivitySection, MyPermissionsSection, ProfileSection, SessionsSection } from './AccountSections'
import { QuotaUsage } from '@/components/quotas/QuotaUsage'
import styles from './page.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * My account (step 2.8: the password form; step 2.11, UI-09: the rest). While an account's
 * password must change (identity switch on), the middleware holds the browser here with
 * `?changePassword=1` and every other API answers 403, so only the password form shows; the
 * password route then re-issues the login cookie without the must-change claim, so a full
 * navigation goes on into the app. With the identity switch on (the session then carries an
 * account type) the page also holds the profile, the sessions and My activity, and with the
 * permissions switch on My permissions (step 3.13); off, the password form alone, as step 2.8
 * built it.
 */
export default function AccountPage() {
  const { t } = useI18n()
  const { user, isLoading, sessionError } = useAuth()
  const forced = useSearchParams().get('changePassword') === '1'
  const policy = usePasswordPolicy(user?.flags?.identity === true)
  const { alert } = useAlertModal()

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [changed, setChanged] = useState(false)
  const [saving, setSaving] = useState(false)

  if (isLoading) {
    return <main className={styles.page}><p className={styles.state} role="status">{t('account.loading')}</p></main>
  }
  if (!user) {
    return (
      <main className={styles.page}>
        <h1 className={styles.title}>{t('account.title')}</h1>
        {sessionError ? (
          <>
            <div className={styles.error} role="alert">{sessionError.message}</div>
            <div className={styles.actions}>
              <button type="button" className="primaryButton" onClick={() => window.location.reload()}>{t('account.retry')}</button>
            </div>
          </>
        ) : (
          <p className={styles.state}>{t('account.signedOut')} <Link href="/login">{t('account.signIn')}</Link> {t('account.toChangePassword')}</p>
        )}
      </main>
    )
  }
  const account = user

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setChanged(false)
    if (!current) {
      setError(t('account.enterCurrentPassword'))
      return
    }
    const check = validateNewPassword(next, policy ?? BASE_PASSWORD_POLICY, { email: account.email })
    if (!check.ok) {
      setError(check.message)
      return
    }
    if (next !== confirm) {
      setError(t('account.passwordMismatch'))
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`/api/users/${account.id}/password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      if (!res.ok) {
        setError((await readApiError(res, t('account.changePasswordFailed'))).message)
        return
      }
      setCurrent('')
      setNext('')
      setConfirm('')
      if (forced) {
        await alert(t('account.passwordChangedContinue'), t('account.passwordChangedTitle'))
        // A full navigation, so the middleware reads the cookie this answer re-issued.
        window.location.assign('/graph')
        return
      }
      setChanged(true)
    } catch (err) {
      setError(toApiError(err, t('account.changePasswordFailed')).message)
    } finally {
      setSaving(false)
    }
  }

  const full = account.accountType !== undefined && !forced

  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{t('account.title')}</h1>
          <WikiInfoButton target="settingsUsers" title="Open Identity & Access Management wiki page" size={15} />
        </div>
        <p className={styles.subtitle}>
          {full ? t('account.profileSubtitle') : t('account.changePasswordSubtitle')}
        </p>
      </div>
      {full && <ProfileSection account={account} />}
      <section className={styles.section} aria-labelledby="account-password-title">
        <div className={styles.sectionHead}>
          <h2 id="account-password-title" className={styles.sectionTitle}><KeyRound size={16} /> {t('account.password')}</h2>
          <p className={styles.sectionHint}>{t('account.passwordRevokesTokens')}</p>
        </div>
        {forced && (
          <p className={styles.notice}>
            You must change your password before you continue: the one you signed in with was set by an
            administrator or is shorter than this instance now asks for.
          </p>
        )}
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          {error && <div className={styles.error} role="alert">{error}</div>}
          {changed && <div className={styles.success} role="status">Your password was changed.</div>}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="account-current-password">{t('account.currentPassword')}</label>
            <input
              id="account-current-password"
              type="password"
              className={styles.input}
              value={current}
              onChange={e => setCurrent(e.target.value)}
              autoComplete="current-password"
              autoFocus={!full}
            />
          </div>
          <div className={styles.grid}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="account-new-password">{t('account.newPassword')}</label>
              <input
                id="account-new-password"
                type="password"
                className={styles.input}
                value={next}
                onChange={e => setNext(e.target.value)}
                autoComplete="new-password"
                aria-describedby={policy ? 'account-password-policy' : undefined}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="account-confirm-password">{t('account.confirmNewPassword')}</label>
              <input
                id="account-confirm-password"
                type="password"
                className={styles.input}
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          </div>
          {policy && <span id="account-password-policy" className={styles.hint}>{policy.description}</span>}
          <div className={styles.actions}>
            <button type="submit" className="primaryButton" disabled={saving}>
              {saving ? t('account.saving') : t('account.changePassword')}
            </button>
          </div>
        </form>
      </section>
      {full && <SessionsSection account={account} />}
      {full && account.flags?.permissions === true && <MyPermissionsSection account={account} />}
      {full && account.flags?.governance === true && (
        <QuotaUsage userId={account.id} own classes={{ section: styles.section, title: styles.sectionTitle }} />
      )}
      {full && <ActivitySection />}
    </main>
  )
}
