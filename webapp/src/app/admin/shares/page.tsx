'use client'

import { useId, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import noticeStyles from '@/components/auth/ForbiddenNotice.module.css'
import { fetchJson, toApiError } from '@/lib/apiError'
import type { AdminShareRow, SharesOverview } from '@/lib/authz/adminShares'
import { useConsoleSections } from '../AdminConsole'
import { SharesTable } from './SharesTable'
import { ConsoleHeader } from '../ConsoleHeader'
import { replaceFilters, useAddressDraft, useAddressFilters } from '../consoleAddress'
import { adminKeys, pagesOf, useConsoleList } from '../consoleList'
import { dropShare } from './shareCache'
import { SECTION_ICONS } from '../consoleIcons'
import consoleStyles from '../admin.module.css'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from '../projects/overview.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface Filters {
  q: string
  project: string
  user: string
}

const FILTER_KEYS = ['q', 'project', 'user'] as const

function filtersFrom(params: URLSearchParams): Filters {
  return { q: params.get('q') ?? '', project: params.get('project') ?? '', user: params.get('user') ?? '' }
}

function queryOf(f: Filters, cursor?: string | null, limit?: number | null): string {
  const qs = new URLSearchParams()
  for (const k of FILTER_KEYS) if (f[k].trim()) qs.set(k, f[k].trim())
  if (cursor) qs.set('cursor', cursor)
  if (limit) qs.set('limit', String(limit))
  return qs.toString()
}

/**
 * The admin console's Shares section (step 6.4; GV-05, GV-20): every share between accounts with its
 * project, owner, level, toggles and expiry, searched and paged (`/admin/shares?project=<id>` or
 * `?user=<id>` narrows it), and Root's force-revoke. The console opens it only for users:read while
 * sharing is in force and Root's policy lets administrators see every share; the route checks the
 * same, so a policy changed meanwhile shows here as the hidden state.
 */
export default function AdminSharesPage() {
  const { t } = useI18n()
  const uid = useId()
  const usersOpen = useConsoleSections().some((s) => s.id === 'users')
  const filters = useAddressFilters(filtersFrom)
  const [search, setSearch] = useAddressDraft(filters.q, filters.q)
  const [notice, setNotice] = useState('')
  const queryClient = useQueryClient()

  const list = useConsoleList(adminKeys.shares(), queryOf(filters), (cursor, signal) => fetchJson<SharesOverview>(
    `/api/admin/shares?${queryOf(filters, cursor)}`, { cache: 'no-store', signal },
    cursor ? t('admin.couldNotListMoreShares') : t('admin.couldNotListShares'),
  ))
  const failure = list.error ? toApiError(list.error, t('admin.couldNotListShares')) : null
  const nextPageFailed = list.isFetchNextPageError
  const denied = failure && !nextPageFailed ? forbiddenPermission(failure) : null
  // Sharing went out of force, or Root's policy now hides others' shares, after the console read it.
  const hidden = !!failure && !nextPageFailed && (failure.code === 'shares_hidden' || failure.status === 404)
  const shown = list.isPlaceholderData || denied || hidden ? null : pagesOf(list.data, (p) => p.shares)
  const moreError = failure && shown && (nextPageFailed || list.isRefetchError) ? failure.message : null

  function apply(next: Filters) {
    replaceFilters('/admin/shares', queryOf(next))
  }

  function submitSearch(e: FormEvent) {
    e.preventDefault()
    if (search.trim() !== filters.q.trim()) apply({ ...filters, q: search })
  }

  const filtered = FILTER_KEYS.some((k) => filters[k].trim() !== '')
  const narrowed = filters.project || filters.user

  // In place: every page "Load more" reached stays, with the scroll position.
  function revoked(s: AdminShareRow, socketsClosed: boolean) {
    setNotice(t('admin.shareRevokedNotice').replace('{person}', s.collaborator.name).replace('{project}', s.project.name).replace('{socketNote}', socketsClosed ? '' : ` ${t('admin.sessionsNotClosed')}`))
    dropShare(queryClient, s)
  }

  return (
    <div className={consoleStyles.page}>
      <ConsoleHeader
        icon={SECTION_ICONS.shares}
        title={t('admin.sharesTitle')}
        lead={t('admin.sharesLead')}
      />

      <form className={styles.filters} onSubmit={submitSearch} role="search" aria-label={t('admin.findShares')}>
        <div className={styles.filter}>
          <label className={pageStyles.label} htmlFor={`${uid}-q`}>{t('admin.projectOwnerOrPerson')}</label>
          <input id={`${uid}-q`} type="search" className={pageStyles.input} value={search} onChange={(e) => setSearch(e.target.value)} maxLength={200} />
        </div>
        <button type="submit" className={pageStyles.actionButton}>{t('admin.search')}</button>
        {filtered && (
          <button type="button" className={pageStyles.actionButton} onClick={() => { setSearch(''); apply({ q: '', project: '', user: '' }) }}>
            {t('admin.clearFilters')}
          </button>
        )}
      </form>
      {narrowed && <p className={styles.filterTag}>{filters.project ? t('admin.showingOneProjectsShares') : t('admin.showingOneAccountsShares')}</p>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}

      {denied && <ForbiddenNotice permission={denied} />}
      {hidden && (
        <div role="alert" className={noticeStyles.notice}>
          <p className={noticeStyles.title}>{t('admin.sharesNotListedNow')}</p>
          <p className={noticeStyles.body}>
            {t('admin.sharesListingPolicy')}
          </p>
        </div>
      )}
      {!denied && !hidden && !shown && (failure && !list.isFetching ? (
        <div className={pageStyles.errorState}>
          <div className={pageStyles.error} role="alert">{failure.message}</div>
          <button type="button" className={pageStyles.actionButton} onClick={() => void list.refetch()}>{t('admin.retry')}</button>
        </div>
      ) : <p className={consoleStyles.state} role="status">{t('admin.loadingShares')}</p>)}
      {shown && (
        shown.rows.length === 0 ? (
          <p className={consoleStyles.state}>{filtered ? t('admin.noShareMatches') : t('admin.noProjectSharedYet')}</p>
        ) : (
          <>
            <p className={styles.count} aria-live="polite">
              {t('admin.showingShares').replace('{shown}', String(shown.rows.length)).replace('{total}', String(shown.last.total))}
            </p>
            <SharesTable shares={shown.rows} canRevoke={shown.last.actions.revoke} linkUsers={usersOpen} caption={t('admin.sharesTitle')} onRevoked={revoked} />
            {list.hasNextPage && (
              <div className={styles.more}>
                <button type="button" className={pageStyles.actionButton} onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
                  {list.isFetchingNextPage ? t('admin.loadingMore') : t('admin.loadMore')}
                </button>
              </div>
            )}
            {moreError && <div className={pageStyles.error} role="alert">{moreError}</div>}
          </>
        )
      )}
    </div>
  )
}
