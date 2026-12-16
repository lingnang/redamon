'use client'

/**
 * "Preview (names found by the last run on these IPs)" under the filters of
 * Record + scan matching (04_ui_spec.md §1, §2, §8).
 *
 * The route judges the form's UNSAVED policy over every name the last run
 * found (the TS mirror of the rule, without DNS), so "would scan N of M" is what
 * a run with these filters would do, DNS permitting, and stays exact however
 * many names there are; only one page of rows is fetched. A name the last run
 * refused for a DNS reason shows that reason: where it points now is checked at
 * run time, not here.
 */
import { useEffect, useId, useMemo, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { AlertTriangle, Check, Info, X } from 'lucide-react'
import { ApiError, fetchJson } from '@/lib/apiError'
import type { IpHostnamePreview as PreviewBody, PreviewName } from '@/lib/ipHostnamePreview'
import type { IpHostnameMode } from './ipHostnameModes'
import formStyles from './ProjectForm.module.css'
import styles from './IpHostnamePreview.module.css'

const PAGE = 100
const DEBOUNCE_MS = 250
/** Past this, the unsaved lists stay off the URL (a header-size limit) and the
 *  saved filters are judged instead, with a note saying so. */
const MAX_URL = 6000

/** Reasons that come from where the name pointed when the last run resolved it
 *  (checks 10-16 of the rule, and the post-probe move). */
const LAST_RUN_RESULTS: ReadonlySet<string> = new Set([
  'dns_disabled', 'resolver_unavailable', 'no_current_resolution', 'never_scannable_address',
  'resolves_outside_targets', 'wildcard_zone', 'moved_during_scan',
])

const RECORDING_RUN: ReadonlySet<string> = new Set(['record_only', 'record_filter', 'scan_all'])

function reasonWords(code: string, t: (key: MessageKey) => string): string {
  return t(`ipHostname.reason.${code}` as MessageKey) || t('ipHostname.preview.notScanned')
}

/** Source codes as the operator knows them: cert, ptr, otx, shodan... */
export function sourceLabel(source: string): string {
  const s = source.toLowerCase()
  if (s === 'ptr' || s.startsWith('ptr_') || s.includes('reverse_dns')) return 'ptr'
  if (s.includes('san') || s.includes('cert') || s.endsWith('_cn')) return 'cert'
  if (s.includes('redirect')) return 'redirect'
  if (s.startsWith('passive_')) return `${s.slice('passive_'.length)} (passive)`
  return s.split('_')[0]
}

function sourcesText(sources: readonly string[]): string {
  return [...new Set(sources.map(sourceLabel))].join(', ') || '–'
}

function ResultCell({ row }: { row: PreviewName }) {
  const { t } = useI18n()
  if (row.result === 'scanned') {
    return (
      <span className={styles.scan}>
        <Check size={13} aria-hidden="true" /> {t('ipHostname.preview.scan')} <span className={styles.muted}>{t('ipHostname.preview.dnsAtRun')}</span>
      </span>
    )
  }
  if (!row.result) return <span className={styles.muted}>{t('ipHostname.preview.notLookedUp')}</span>
  const lastRun = LAST_RUN_RESULTS.has(row.result) && row.result === row.reason
  return (
    <span className={styles.refused}>
      <X size={13} aria-hidden="true" /> {lastRun ? t('ipHostname.preview.lastRun') : ''}{reasonWords(row.result, t)}
    </span>
  )
}

export interface IpHostnamePreviewProps {
  /** Absent in create mode: nothing has run yet. */
  projectId?: string
  mode: IpHostnameMode
  include: readonly string[]
  exclude: readonly string[]
  maxScanned: number
}

type Load =
  | { state: 'loading' }
  | { state: 'error'; notFound: boolean; message: string }
  | { state: 'ready'; body: PreviewBody }

export function IpHostnamePreview({ projectId, mode, include, exclude, maxScanned }: IpHostnamePreviewProps) {
  const { t, locale } = useI18n()
  const headingId = useId()
  const searchId = useId()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  // A refetch while the filters are edited keeps the last answer on screen.
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  // The page is addressed by the names that start each page walked so far.
  const [cursors, setCursors] = useState<(string | null)[]>([null])
  const [reason, setReason] = useState<string | null>(null)
  const [q, setQ] = useState('')

  // A changed policy is a different list: the page walked so far no longer
  // means anything, so it starts again from the first page.
  const policyKey = JSON.stringify([mode, include, exclude, maxScanned])
  const [pagedPolicy, setPagedPolicy] = useState(policyKey)
  if (pagedPolicy !== policyKey) {
    setPagedPolicy(policyKey)
    setCursors([null])
  }
  // A result chip the new answer no longer has would filter to nothing.
  if (load.state === 'ready' && reason !== null && load.body.totals.byReason[reason] === undefined) {
    setReason(null)
    setCursors([null])
  }

  const cursor = cursors[cursors.length - 1]
  const { url, savedFilters } = useMemo(() => {
    if (!projectId) return { url: null, savedFilters: false }
    const base = new URLSearchParams({ limit: String(PAGE) })
    if (cursor) base.set('cursor', cursor)
    if (reason) base.set('reason', reason)
    if (q.trim()) base.set('q', q.trim())
    const withPolicy = new URLSearchParams(base)
    withPolicy.set('mode', mode)
    for (const e of include) withPolicy.append('include', e)
    for (const e of exclude) withPolicy.append('exclude', e)
    withPolicy.set('cap', String(maxScanned))
    const path = `/api/projects/${encodeURIComponent(projectId)}/ip-hostnames?`
    const full = path + withPolicy.toString()
    return full.length <= MAX_URL ? { url: full, savedFilters: false } : { url: path + base.toString(), savedFilters: true }
  }, [projectId, cursor, reason, q, mode, include, exclude, maxScanned])

  useEffect(() => {
    if (!url) return
    let alive = true
    const timer = setTimeout(() => {
      setBusy(true)
      setLoad(prev => (prev.state === 'ready' ? prev : { state: 'loading' }))
      fetchJson<PreviewBody>(url, undefined, t('ipHostname.preview.loadFailed'))
        .then(body => {
          if (!alive) return
          // A body without totals is not this route's answer (a proxy page, an
          // older server): say so rather than render half a table.
          if (!body || typeof body !== 'object' || typeof body.totals?.found !== 'number') {
            setLoad({ state: 'error', notFound: false, message: t('ipHostname.preview.unexpectedResponse') })
          } else {
            setLoad({ state: 'ready', body })
          }
        })
        .catch((err: unknown) => {
          if (!alive) return
          const notFound = err instanceof ApiError && err.status === 404
          setLoad({ state: 'error', notFound, message: err instanceof Error ? err.message : String(err) })
        })
        .finally(() => { if (alive) setBusy(false) })
    }, DEBOUNCE_MS)
    return () => { alive = false; clearTimeout(timer) }
  }, [url, reload, t])

  // A filter change starts the list over, from its first page.
  const restart = () => setCursors([null])

  const heading = (
    <span id={headingId} className={formStyles.fieldLabel}>{t('ipHostname.preview.title')}</span>
  )

  if (!projectId) {
    return (
      <div className={styles.preview} aria-labelledby={headingId} role="region">
        {heading}
        <p className={styles.message}><Info size={14} aria-hidden="true" /> {t('ipHostname.preview.available')}</p>
      </div>
    )
  }

  if (load.state === 'loading') {
    return (
      <div className={styles.preview} aria-labelledby={headingId} role="region" aria-busy="true">
        {heading}
        <p className={styles.message} role="status">{t('ipHostname.preview.loading')}</p>
        <div className={styles.skeleton} data-testid="ip-hostname-preview-skeleton" aria-hidden="true">
          <span /><span /><span />
        </div>
      </div>
    )
  }

  if (load.state === 'error') {
    return (
      <div className={styles.preview} aria-labelledby={headingId} role="region">
        {heading}
        {load.notFound ? (
          <p className={styles.message} role="alert">{t('ipHostname.preview.projectMissing')}</p>
        ) : (
          <div className={`${formStyles.callout} ${formStyles.calloutWarning}`} role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>
              {t('ipHostname.preview.loadFailed')}{' '}
              <span className={styles.muted}>({load.message})</span>{' '}
              <button type="button" className="textButton" onClick={() => {
                setLoad({ state: 'loading' })
                setReload(n => n + 1)
              }} >{t('ipHostname.preview.retry')}</button>
            </span>
          </div>
        )}
      </div>
    )
  }

  const { body } = load
  const totals = body.totals
  const filtering = reason !== null || q.trim() !== ''

  if (totals.found === 0) {
    const text = body.legacy
      ? t('ipHostname.preview.legacy')
      : body.lastRunMode && RECORDING_RUN.has(body.lastRunMode)
        ? t('ipHostname.preview.noneFound')
        : t('ipHostname.preview.noneRecorded')
    return (
      <div className={styles.preview} aria-labelledby={headingId} role="region">
        {heading}
        <p className={styles.message}><Info size={14} aria-hidden="true" /> {text}</p>
      </div>
    )
  }

  const page = cursors.length - 1
  const from = page * PAGE + 1
  const to = page * PAGE + body.recorded.length
  const paged = totals.found > PAGE || filtering

  return (
    <div className={styles.preview} aria-labelledby={headingId} role="region" aria-busy={busy || undefined}>
      <div className={styles.head}>
        {heading}
        <span className={styles.count} data-testid="ip-hostname-preview-count" aria-live="polite">
          {t('ipHostname.preview.wouldScanOf').replace('{wouldScan}', totals.wouldScan.toLocaleString(locale)).replace('{found}', totals.found.toLocaleString(locale))}
        </span>
      </div>
      {savedFilters && (
        <p className={styles.note}>{t('ipHostname.preview.savedFilters')}</p>
      )}

      {paged && (
        <div className={styles.tools}>
          <div className={styles.chips} role="group" aria-label={t('ipHostname.preview.showByResult')}>
            <button
              type="button"
              className={`${styles.chip} ${reason === null ? styles.chipOn : ''}`}
              aria-pressed={reason === null}
              onClick={() => { setReason(null); restart() }}
            >
              {t('ipHostname.preview.all')}
            </button>
            {Object.entries(totals.byReason).sort((a, b) => b[1] - a[1]).map(([code, n]) => (
              <button
                key={code}
                type="button"
                className={`${styles.chip} ${reason === code ? styles.chipOn : ''}`}
                aria-pressed={reason === code}
                onClick={() => { setReason(code); restart() }}
              >
                {code === 'scanned' ? t('ipHostname.preview.wouldScan') : reasonWords(code, t)} ({n.toLocaleString(locale)})
              </button>
            ))}
          </div>
          <label className={styles.search} htmlFor={searchId}>
            <span className={styles.srOnly}>{t('ipHostname.preview.search')}</span>
            <input
              id={searchId}
              type="search"
              className="textInput"
              placeholder={t('ipHostname.preview.search')}
              value={q}
              onChange={e => { setQ(e.target.value); restart() }}
            />
          </label>
        </div>
      )}

      <div className={styles.tableWrap}>
        <table className={styles.table} aria-labelledby={headingId}>
          <thead>
            <tr>
              <th scope="col">{t('ipHostname.preview.name')}</th>
              <th scope="col" className={styles.wideOnly}>{t('ipHostname.preview.seenOn')}</th>
              <th scope="col" className={styles.wideOnly}>{t('ipHostname.preview.sources')}</th>
              <th scope="col">{t('ipHostname.preview.result')}</th>
            </tr>
          </thead>
          <tbody>
            {body.recorded.map(row => (
              <tr key={row.name} data-result={row.result ?? ''}>
                <td>
                  <span className={styles.name}>{row.name}</span>
                  <details className={styles.rowDetail}>
                    <summary>{t('ipHostname.preview.details')}</summary>
                    <dl>
                      <dt>{t('ipHostname.preview.seenOn')}</dt><dd>{row.ips.join(', ') || '–'}</dd>
                      <dt>{t('ipHostname.preview.sources')}</dt><dd>{sourcesText(row.sources)}</dd>
                    </dl>
                  </details>
                </td>
                <td className={styles.wideOnly}>{row.ips.join(', ') || '–'}</td>
                <td className={styles.wideOnly}>{sourcesText(row.sources)}</td>
                <td><ResultCell row={row} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {paged && (
        <div className={styles.pager}>
          <span>
            {body.recorded.length === 0
              ? t('ipHostname.preview.noMatches').replace('{count}', totals.found.toLocaleString(locale))
              : t('ipHostname.preview.showing').replace('{from}', from.toLocaleString(locale)).replace('{to}', to.toLocaleString(locale)).replace('{count}', totals.matching.toLocaleString(locale))}
          </span>
          <button
            type="button"
            className="secondaryButton"
            disabled={page === 0}
            onClick={() => setCursors(c => c.slice(0, -1))}
          >
            {t('ipHostname.preview.previous')}
          </button>
          <button
            type="button"
            className="secondaryButton"
            disabled={!body.nextCursor}
            onClick={() => body.nextCursor && setCursors(c => [...c, body.nextCursor])}
          >
            {t('ipHostname.preview.next')}
          </button>
        </div>
      )}
    </div>
  )
}

