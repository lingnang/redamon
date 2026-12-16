'use client'

import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useCan } from '@/hooks/useCan'
import { useAlertModal } from '@/components/ui'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { fetchJson, readApiError, toApiError } from '@/lib/apiError'
import type { AuditEntryView, AuditPage, AuditTable } from '@/lib/authz/auditReader'
import { AuditDetails } from './AuditDetails'
import { AuditRows } from './AuditRows'
import { RetentionStatus } from './RetentionStatus'
import {
  GROUP_OPTIONS, GROUP_LABEL_KEYS, TABS, TAB_FILTERS, downloadName, hasFilters, queryOf, viewFrom, type FilterKey, type Filters, type ViewState,
} from './auditView'
import { ConsoleHeader } from '../ConsoleHeader'
import { replaceFilters, useAddressDraft, useAddressFilters } from '../consoleAddress'
import { adminKeys, pagesOf, useConsoleList } from '../consoleList'
import { SECTION_ICONS } from '../consoleIcons'
import consoleStyles from '../admin.module.css'
import pageStyles from '@/app/settings/users/page.module.css'
import usersStyles from '../users/users.module.css'
import styles from './audit.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type ExportFormat = 'csv' | 'json'

/**
 * The admin console's audit viewer (step 6.6; GV-07, AU-04, AU-07): the audit log, the act-as rows and
 * the Fireteam settings changes, newest first, filtered (the filters live in the address, so a view can
 * be shared), a page at a time, each row naming its actor by email and account type. A row's details
 * open in a dialog. Whoever holds audit:export downloads the current filters as CSV or JSON (the
 * export is itself audited). The console shows the denied state to anyone without audit:read before
 * this page renders; nothing here deletes a row.
 */
export default function AdminAuditPage() {
  const { t } = useI18n()
  const uid = useId()
  const canExport = useCan('audit:export')
  const { alertError } = useAlertModal()
  const view = useAddressFilters(viewFrom)
  const [draft, setDraft] = useAddressDraft<Filters>(view.filters, queryOf(view))
  const [selected, setSelected] = useState<AuditEntryView | null>(null)
  const [exporting, setExporting] = useState<ExportFormat | null>(null)
  const [exported, setExported] = useState<string | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const queryClient = useQueryClient()

  const list = useConsoleList(adminKeys.audit(), queryOf(view), (cursor, signal) => fetchJson<AuditPage>(
    `/api/admin/audit?${queryOf(view, cursor ? { cursor } : {})}`, { cache: 'no-store', signal },
    cursor ? t('admin.couldNotReadMoreAuditRows') : t('admin.couldNotReadAudit'),
  ))
  const shown = list.isPlaceholderData ? null : pagesOf(list.data, (p) => p.entries)
  const failure = list.error ? toApiError(list.error, t('admin.couldNotReadAudit')) : null
  const denied = failure && !list.isFetchNextPageError ? forbiddenPermission(failure) : null
  const moreError = failure && shown && (list.isFetchNextPageError || list.isRefetchError) ? failure.message : null
  // From the first page again: the newest rows are what a person applying filters looks for.
  const readAgain = () => void queryClient.resetQueries({ queryKey: adminKeys.audit(queryOf(view)), exact: true })

  function apply(next: ViewState) {
    setExported(null)
    const qs = queryOf(next)
    // The same filters applied again read the rows again; new ones arrive through the address.
    if (qs === queryOf(view)) readAgain()
    else replaceFilters('/admin/audit', qs)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    apply({ ...view, filters: draft })
  }

  function switchTab(table: AuditTable) {
    if (table === view.table) return
    // Each table takes its own filters: those the new tab has keep their values.
    const keep = new Set(TAB_FILTERS[table].map((f) => f.key))
    apply({ table, filters: Object.fromEntries(Object.entries(view.filters).filter(([k]) => keep.has(k as never))) })
  }

  function tabKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : step ? (index + step + TABS.length) % TABS.length : -1
    if (to < 0) return
    e.preventDefault()
    tabRefs.current[to]?.focus()
    switchTab(TABS[to].id)
  }

  async function exportAs(format: ExportFormat) {
    setExporting(format)
    setExported(null)
    try {
      const res = await fetch(`/api/admin/audit/export?${queryOf(view, { format })}`, { cache: 'no-store' })
      if (!res.ok) throw await readApiError(res, t('admin.exportAuditFailed'))
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = downloadName(res.headers.get('content-disposition'), `redamon-audit.${format}`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      const rows = res.headers.get('x-audit-export-rows') ?? '?'
      const total = res.headers.get('x-audit-export-total') ?? rows
      setExported(res.headers.get('x-audit-export-truncated') === 'true'
        ? t('admin.exportTruncated').replace('{rows}', rows).replace('{total}', total)
        : t(rows === '1' ? 'admin.exportedOneRow' : 'admin.exportedRows').replace('{rows}', rows))
    } catch (err) {
      await alertError(toApiError(err, t('admin.exportAuditFailed')).message, t('admin.exportFailed'))
    } finally {
      setExporting(null)
    }
  }

  const filtered = hasFilters(view)
  const fields = TAB_FILTERS[view.table]
  const tabLabels = { audit: t('admin.auditTab'), act_as: t('admin.actAsTab'), fireteam: t('admin.fireteamTab') }
  const fieldLabels: Record<FilterKey, string> = {
    actor: view.table === 'act_as' ? t('admin.actAsAdmin') : t('admin.actor'), onBehalfOf: t('admin.onBehalfOf'), target: t('admin.target'), targetType: t('admin.targetType'),
    project: t('admin.projectId'), action: t('admin.action'), group: t('admin.kind'), from: t('admin.from'), to: t('admin.to'),
  }
  const fieldHints: Partial<Record<FilterKey, string>> = {
    actor: t('admin.emailOrAccountId'), onBehalfOf: t('admin.accountAdminActedAs'), target: t('admin.emailOrId'),
    targetType: t('admin.targetTypeHint'), action: t('admin.actionHint'),
  }
  const tabLabel = tabLabels[view.table]

  return (
    <div className={consoleStyles.page}>
      <ConsoleHeader
        icon={SECTION_ICONS.audit}
        title={t('admin.auditTitle')}
        lead={t('admin.auditLead')}
        actions={canExport ? (
          <div className={pageStyles.actions} role="group" aria-label={t('admin.exportFilteredRows')}>
            {(['csv', 'json'] as const).map((f) => (
              <button key={f} type="button" className={pageStyles.actionButton} onClick={() => void exportAs(f)} disabled={exporting !== null}>
                {exporting === f ? t('admin.exporting') : `${t('admin.export')} ${f.toUpperCase()}`}
              </button>
            ))}
          </div>
        ) : undefined}
      />
      <RetentionStatus />

      <div role="tablist" aria-label={t('admin.auditTables')} className={styles.tabs}>
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => { tabRefs.current[i] = el }}
            type="button"
            role="tab"
            id={`${uid}-tab-${t.id}`}
            aria-selected={view.table === t.id}
            aria-controls={`${uid}-panel`}
            tabIndex={view.table === t.id ? 0 : -1}
            className={view.table === t.id ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => switchTab(t.id)}
            onKeyDown={(e) => tabKey(e, i)}
          >
            {tabLabels[t.id]}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${view.table}`} className={styles.panel}>
        <form className={usersStyles.filters} onSubmit={submit} role="search" aria-label={view.table === 'audit' ? t('admin.filterAuditRows') : `${t('admin.filterRows')} ${tabLabel}`}>
          {fields.map((f) => (
            <div key={f.key} className={usersStyles.filter}>
              <label className={pageStyles.label} htmlFor={`${uid}-${f.key}`}>{fieldLabels[f.key]}</label>
              {f.kind === 'group' ? (
                <select id={`${uid}-${f.key}`} className={pageStyles.select} value={draft[f.key] ?? ''} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}>
                  <option value="">{t('admin.anyKind')}</option>
                  {GROUP_OPTIONS.map((id) => <option key={id} value={id}>{t(GROUP_LABEL_KEYS[id])}</option>)}
                </select>
              ) : (
                <input
                  id={`${uid}-${f.key}`}
                  type={f.kind === 'date' ? 'date' : 'text'}
                  className={pageStyles.input}
                  value={draft[f.key] ?? ''}
                  placeholder={fieldHints[f.key] ?? f.hint}
                  aria-describedby={f.hint ? `${uid}-${f.key}-hint` : undefined}
                  onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  maxLength={320}
                />
              )}
              {f.hint && <span id={`${uid}-${f.key}-hint`} className={styles.srOnly}>{fieldHints[f.key] ?? f.hint}</span>}
            </div>
          ))}
          <button type="submit" className={pageStyles.actionButton}>{t('admin.apply')}</button>
          {filtered && (
            <button type="button" className={pageStyles.actionButton} onClick={() => apply({ ...view, filters: {} })}>{t('admin.clearFilters')}</button>
          )}
        </form>

        {exported && <p className={usersStyles.count} role="status">{exported}</p>}

        {denied ? <ForbiddenNotice permission={denied} /> : !shown && (failure && !list.isFetching ? (
          <div className={pageStyles.errorState}>
            <div className={pageStyles.error} role="alert">{failure.message}</div>
            <button type="button" className={pageStyles.actionButton} onClick={readAgain}>{t('admin.retry')}</button>
          </div>
        ) : <p className={consoleStyles.state} role="status">{t('admin.loadingAuditRows')}</p>)}
        {shown && !denied && (
          shown.rows.length === 0 ? (
            <p className={consoleStyles.state}>{filtered ? t('admin.noAuditRowMatches') : t('admin.noAuditRowsYet')}</p>
          ) : (
            <>
              <p className={usersStyles.count} aria-live="polite">
                {t(shown.rows.length === 1 ? 'admin.showingOneRow' : 'admin.showingRows').replace('{count}', String(shown.rows.length))}{list.hasNextPage ? ` ${t('admin.moreBelow')}` : ''}
              </p>
              <AuditRows table={shown.last.table} entries={shown.rows} onOpen={setSelected} />
              {list.hasNextPage && (
                <div className={usersStyles.more}>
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

      <AuditDetails entry={selected} onClose={() => setSelected(null)} />
    </div>
  )
}
