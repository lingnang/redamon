'use client'

import type { DirectoryRow, SetRef } from '@/lib/authz/userDirectory'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from './users.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/** The words and cells the directory and the detail both show for an account (step 6.2). */

const TYPE_TONE: Record<DirectoryRow['accountType'], string> = {
  root: pageStyles.badgeRoot,
  admin: pageStyles.badgeAdmin,
  member: pageStyles.badgeStandard,
}

export function TypeBadge({ type }: { type: DirectoryRow['accountType'] }) {
  const { t } = useI18n()
  const label = type === 'root' ? t('admin.root') : type === 'admin' ? t('admin.admin') : t('admin.member')
  return <span className={`${pageStyles.badge} ${TYPE_TONE[type]}`}>{label}</span>
}

const STATUS_TONE: Record<string, string> = {
  active: pageStyles.badgeYes,
  invited: pageStyles.badgeStandard,
  disabled: pageStyles.badgeWarn,
}

export function StatusCell({ status, mustChange }: { status: string; mustChange: boolean }) {
  const { t } = useI18n()
  return (
    <span className={pageStyles.cellStack}>
      <span className={`${pageStyles.badge} ${STATUS_TONE[status] ?? pageStyles.badgeStandard}`}>{status === 'active' ? t('admin.active') : status === 'invited' ? t('admin.invited') : status === 'disabled' ? t('admin.disabled') : t('admin.unknownStatus').replace('{status}', status)}</span>
      {mustChange && <span className={`${pageStyles.badge} ${pageStyles.badgeWarn}`}>{t('admin.mustChangePassword')}</span>}
    </span>
  )
}

/**
 * The last sign-in (ID-27). Sign-ins are recorded from the identity schema on (step 2.2), so an
 * account without one may have signed in before that: "Not recorded", never "Never".
 */
export function LastLogin({ at }: { at: string | null }) {
  const { t, locale } = useI18n()
  const when = at ? new Date(at) : null
  if (!when || Number.isNaN(when.getTime())) {
    return <span className={pageStyles.badgeNo} title={t('admin.noSignInRecorded')}>{t('admin.notRecorded')}</span>
  }
  return (
    <time dateTime={when.toISOString()} title={when.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')}>
      {when.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  )
}

function setName(s: SetRef, fallback: string): string {
  return s.name ?? fallback
}

/** A member's sets, an admin's profile, or Root's every permission. */
export function SetsCell({ row }: { row: Pick<DirectoryRow, 'accountType' | 'sets' | 'profile'> }) {
  const { t } = useI18n()
  if (row.accountType === 'root') return <span className={styles.muted}>{t('admin.everyPermission')}</span>
  if (row.profile) return <span title={t('admin.adminProfile')}>{setName(row.profile, t('admin.deletedSetLabel'))}</span>
  if (!row.sets || row.sets.length === 0) {
    return <span className={styles.muted} title={t('admin.noSetAssigned')}>{t('admin.defaultSet')}</span>
  }
  return (
    <ul className={styles.setList} aria-label={t('admin.permissionSets')}>
      {row.sets.map((s) => <li key={s.id} className={s.name ? undefined : styles.muted}>{setName(s, t('admin.deletedSetLabel'))}</li>)}
    </ul>
  )
}
