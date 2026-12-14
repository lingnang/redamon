'use client'

import { useId } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { fetchJson, toApiError } from '@/lib/apiError'
import type { DirectoryPage } from '@/lib/authz/userDirectory'
import { adminKeys } from '../consoleList'
import { STATUS_LABEL, TypeBadge } from '../users/UserFacts'
import type { SetKind, SetRow } from './setModel'
import { SET_WORDS } from './setWords'
import consoleStyles from '../admin.module.css'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from './sets.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/** The directory's largest page (userDirectory.ts MAX_PAGE_SIZE); past it the panel links to the directory. */
const HOLDERS_SHOWN = 100

interface SetHoldersProps {
  kind: SetKind
  set: SetRow
  /** A refused delete's reason (the 409 carries a count, not names). */
  refusal?: string
  onClose: () => void
}

/**
 * Who holds a set or profile (step 6.3), read from the users directory's `?set=` filter (step 6.2),
 * which lists the holders exactly as the set list and a refused delete count them. Reading it takes
 * users:read; without it the panel says so. More than one page links to the directory filtered.
 */
export function SetHolders({ kind, set, refusal, onClose }: SetHoldersProps) {
  const headingId = useId()
  const { t } = useI18n()
  const words = SET_WORDS[kind]
  const one = kind === 'admin' ? t('admin.adminProfile') : t('admin.permissionSet')
  const short = kind === 'admin' ? t('admin.profile') : t('admin.set')
  const directoryHref = `/admin/users?set=${encodeURIComponent(set.id)}`
  // Keyed by set and aborted when the panel goes: another set's late answer never lands here (ADM-10).
  const holders = useQuery({
    queryKey: adminKeys.setHolders(set.id),
    queryFn: ({ signal }) => fetchJson<DirectoryPage>(
      `/api/admin/users?set=${encodeURIComponent(set.id)}&limit=${HOLDERS_SHOWN}`,
      { cache: 'no-store', signal },
      t('admin.couldNotListSetHolders').replace('{kind}', one),
    ),
    staleTime: 0,
  })
  const page = holders.data
  const failure = !page && holders.error && !holders.isFetching
    ? toApiError(holders.error, `Could not list who holds the ${words.one}`)
    : null
  const denied = failure ? forbiddenPermission(failure) : null

  return (
    <section className={styles.holders} aria-labelledby={headingId}>
      <div className={styles.holdersHead}>
        <h2 id={headingId} className={styles.sectionTitle}{t('admin.whoHolds')} {set.name}</h2>
        <button type="button" className={pageStyles.actionButton} onClick={onClose}>{t('admin.close')}</button>
      </div>
      {refusal && <div className={pageStyles.error} role="alert">{refusal}</div>}
      {!page && !failure && <p className={consoleStyles.state} role="status">{t('admin.loadingHolders')}</p>}
      {denied && <ForbiddenNotice permission={denied} />}
      {failure && !denied && (
        <div className={pageStyles.errorState}>
          <div className={pageStyles.error} role="alert">{failure.message}</div>
          <button type="button" className={pageStyles.actionButton} onClick={() => void holders.refetch()}>{t('admin.retry')}</button>
        </div>
      )}
      {page && (page.users.length === 0 ? (
        <p className={consoleStyles.state}>{t('admin.nobodyHoldsSet').replace('{kind}', short)}</p>
      ) : (
        <>
          <ul className={styles.holderList} aria-label={`${t('admin.holdersOf')} ${set.name}`}>
            {page.users.map((u) => (
              <li key={u.id} className={styles.holder}>
                <Link href={`/admin/users/${encodeURIComponent(u.id)}`} className={styles.link}>{u.name}</Link>
                <span className={pageStyles.email}>{u.email}</span>
                <TypeBadge type={u.accountType} />
                {u.status !== 'active' && <span className={styles.muted}>{({ active: t('admin.active'), invited: t('admin.invited'), disabled: t('admin.disabled') }[u.status] ?? u.status)}</span>}
              </li>
            ))}
          </ul>
          {page.total > page.users.length && (
            <p className={styles.muted}>{t('admin.showingHolders').replace('{shown}', String(page.users.length)).replace('{total}', String(page.total))}</p>
          )}
          <Link href={directoryHref} className={styles.directoryLink}>
            {page.total > page.users.length ? t('admin.seeAllHolders').replace('{total}', String(page.total)) : t('admin.openUsersDirectory')}
          </Link>
        </>
      ))}
    </section>
  )
}
