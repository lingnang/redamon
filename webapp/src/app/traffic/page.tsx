'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Network, PanelRightOpen, Copy, Settings } from 'lucide-react'
import { useProject } from '@/providers/ProjectProvider'
import { useCan } from '@/hooks/useCan'
import { useRefusal } from '@/hooks/useRefusal'
import { Drawer, useToast, useAlertModal, WikiInfoButton } from '@/components/ui'
import { TrafficCaptureStatus } from '@/components/traffic/TrafficCaptureStatus'
import { TrafficMindSettingsModal } from '@/components/traffic/TrafficMindSettingsModal'
import { isHttpUrl } from '@/lib/url-utils'
import { copyText } from '@/lib/copyText'
import { errorMessage } from '@/lib/apiError'
import {
  useTrafficList,
  useTrafficFacets,
  useTrafficDetail,
  useDeleteTraffic,
  trafficFiltersToQuery,
  trafficFilterPayload,
  DEFAULT_FILTERS,
  type TrafficFilters,
  type TrafficRow,
  type TrafficDetail,
} from './hooks/useTrafficData'
import styles from './page.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const SORT_COLUMNS = new Set(['startedAt', 'statusCode', 'host', 'tool', 'method', 'respBodySize', 'responseTimeMs', 'source'])

// Each search is an ILIKE '%q%' list + count; on bodies it scans every stored body unless the
// optional trigram index exists, so the boxes query once per pause, not per keystroke.
const SEARCH_DEBOUNCE_MS = 300

function statusClassName(code: number | null): string {
  if (code == null) return ''
  if (code >= 500) return styles.status5xx
  if (code >= 400) return styles.status4xx
  if (code >= 300) return styles.status3xx
  if (code >= 200) return styles.status2xx
  return ''
}

function fmtTime(iso: string, locale: 'en' | 'zh-CN'): string {
  try { return new Date(iso).toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US') } catch { return iso }
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function fullUrl(d: TrafficDetail): string {
  return `${d.scheme}://${d.host}${d.port && d.port !== 80 && d.port !== 443 ? ':' + d.port : ''}${d.path}${d.query || ''}`
}

function toCurl(d: TrafficDetail): string {
  const url = fullUrl(d)
  const parts = [`curl -i -X ${d.method}`]
  const headers = d.reqHeaders && typeof d.reqHeaders === 'object' ? d.reqHeaders : {}
  for (const [k, v] of Object.entries(headers)) {
    parts.push(`-H '${k}: ${String(v).replace(/'/g, "'\\''")}'`)
  }
  if (d.reqBody) parts.push(`--data-raw '${d.reqBody.replace(/'/g, "'\\''")}'`)
  parts.push(`'${url.replace(/'/g, "'\\''")}'`)
  return parts.join(' \\\n  ')
}

export default function TrafficPage() {
  const { t } = useI18n()
  const { projectId, isLoading: projectLoading } = useProject()
  const router = useRouter()

  if (!projectLoading && !projectId) {
    return (
      <div className={styles.page}>
        <div className={styles.noProject}>
          <Network size={48} strokeWidth={1.5} />
          <div className={styles.noProjectTitle}>{t('traffic.noProject')}</div>
          <div className={styles.noProjectText}>
            {t('traffic.selectProject')}
          </div>
          <button className="primaryButton" onClick={() => router.push('/projects')}>
            {t('traffic.goProjects')}
          </button>
        </div>
      </div>
    )
  }

  // Keyed by project: the filters (hosts, runs and tools), the ticked rows and the open
  // transaction all name one project's traffic, and none of them may reach the next one (TRF-4).
  return <TrafficBody key={projectId ?? ''} />
}

function TrafficBody() {
  const { t, locale } = useI18n()
  const { projectId, userId, currentProject } = useProject()
  const canManageCapture = useCan('platform:traffic_capture')
  // A read share with Raw data & files reads and exports the owner's traffic and deletes none (4.11).
  const deleteRefusal = useRefusal('traffic:delete', projectId)?.text ?? null
  const toast = useToast()

  const [filters, setFilters] = useState<TrafficFilters>(DEFAULT_FILTERS)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawerWidth, setDrawerWidth] = useState(620)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Bumped when the settings dialog closes: its matrix may have switched this project's capture,
  // so the status in the top bar reads the project again.
  const [statusRead, setStatusRead] = useState(0)

  const list = useTrafficList(projectId, filters)
  const facets = useTrafficFacets(projectId)
  const detail = useTrafficDetail(projectId, selectedId)
  const del = useDeleteTraffic(projectId)

  const copyWithToast = useCallback((text: string, what: string) => {
    copyText(text || '').then(
      () => toast.success(`${t('traffic.copied')} ${what}`),
      () => toast.error(`${t('traffic.couldNotCopy')} ${what}`),
    )
  }, [toast, t])
  const { dangerConfirm } = useAlertModal()

  const toggleSelect = useCallback((id: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const exportUrl = useCallback((format: 'csv' | 'json') =>
    `/api/traffic/${projectId}/export?format=${format}&${trafficFiltersToQuery(filters)}`, [projectId, filters])

  const handleDeleteSelected = useCallback(async () => {
    if (selected.size === 0) return
    const ok = await dangerConfirm(t('traffic.confirmDeleteSelected').replace('{count}', String(selected.size)), t('traffic.deleteTraffic'))
    if (!ok) return
    try {
      const r = await del.mutateAsync({ ids: [...selected] })
      setSelected(new Set())
      toast.success(t('traffic.deletedCount').replace('{count}', String(r.deleted)))
    } catch (err) { toast.error(errorMessage(err, t('traffic.deleteFailed'))) }
  }, [selected, dangerConfirm, del, toast, t])

  const handleDeleteAllMatching = useCallback(async () => {
    const ok = await dangerConfirm(t('traffic.confirmDeleteAll'), t('traffic.deleteAllMatching'))
    if (!ok) return
    try {
      const r = await del.mutateAsync({ filter: trafficFilterPayload(filters) })
      setSelected(new Set())
      toast.success(t('traffic.deletedCount').replace('{count}', String(r.deleted)))
    } catch (err) { toast.error(errorMessage(err, t('traffic.deleteFailed'))) }
  }, [filters, dangerConfirm, del, toast, t])

  // Any filter change resets to the first page.
  const patch = useCallback((p: Partial<TrafficFilters>) => {
    setFilters(prev => ({ ...prev, ...p, page: 'page' in p ? (p.page as number) : 0 }))
  }, [])

  const [search, setSearch] = useState({ q: filters.q, bodyq: filters.bodyq })
  useEffect(() => {
    if (search.q === filters.q && search.bodyq === filters.bodyq) return
    const t = setTimeout(() => patch({ q: search.q, bodyq: search.bodyq }), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [search, filters.q, filters.bodyq, patch])

  const clearFilters = useCallback(() => {
    setSearch({ q: DEFAULT_FILTERS.q, bodyq: DEFAULT_FILTERS.bodyq })
    setFilters(DEFAULT_FILTERS)
  }, [])

  const toggleSort = useCallback((col: string) => {
    if (!SORT_COLUMNS.has(col)) return
    setFilters(prev => ({
      ...prev,
      sort: col,
      dir: prev.sort === col && prev.dir === 'desc' ? 'asc' : 'desc',
      page: 0,
    }))
  }, [])

  const rows = list.data?.rows ?? []
  const total = list.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / filters.pageSize))

  const activeFilterCount = useMemo(() => {
    let n = 0
    if (filters.from) n++
    if (filters.to) n++
    if (filters.source !== 'both') n++
    if (filters.tool.length) n++
    if (filters.host) n++
    if (filters.method) n++
    if (filters.statusClass) n++
    if (filters.q) n++
    if (filters.bodyq) n++
    if (filters.runId) n++
    if (filters.sessionId) n++
    if (filters.hasSetCookie) n++
    if (filters.reflected) n++
    if (filters.only5xx) n++
    return n
  }, [filters])

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.title}>
          <Network size={18} /> TrafficMind
        </div>
        <span className={styles.subtitle}>{t('traffic.capturedTransactions')}</span>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/TrafficMind" title={t('traffic.openWiki')} />
        <div className={styles.spacer} />
        {projectId && (
          <TrafficCaptureStatus key={statusRead} projectId={projectId} projectName={currentProject?.name} />
        )}
        <span className={styles.count}>{total.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')} {t('traffic.transactions')}</span>
        <a className={styles.pageBtn} href={exportUrl('csv')}>{t('traffic.exportCsv')}</a>
        <a className={styles.pageBtn} href={exportUrl('json')}>{t('traffic.exportJson')}</a>
        {selected.size > 0 && (
          <button className={styles.clearBtn} onClick={handleDeleteSelected} disabled={!!deleteRefusal}
            title={deleteRefusal ?? undefined} >{t('traffic.deleteSelected').replace('{count}', String(selected.size))}</button>
        )}
        {total > 0 && (
          <button className={styles.clearBtn} onClick={handleDeleteAllMatching} disabled={!!deleteRefusal}
            title={deleteRefusal ?? undefined}>{t('traffic.deleteAllMatching')}</button>
        )}
        {canManageCapture && (
          <button className={styles.settingsBtn} onClick={() => setSettingsOpen(true)} title={t('traffic.globalSettings')}>
            <Settings size={15} /> {t('traffic.settings')}
          </button>
        )}
      </div>

      {/* Mounted only for platform:traffic_capture: it reads the global capture settings on open. */}
      {canManageCapture && (
        <TrafficMindSettingsModal
          isOpen={settingsOpen}
          onClose={() => { setSettingsOpen(false); setStatusRead((n) => n + 1) }}
          userId={userId}
        />
      )}

      {/* Filters */}
      <div className={styles.filters}>
        <div className={styles.field}>
          <label>{t('traffic.from')}</label>
          <input className={styles.input} type="date" value={filters.from}
            onChange={e => patch({ from: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label>{t('traffic.to')}</label>
          <input className={styles.input} type="date" value={filters.to}
            onChange={e => patch({ to: e.target.value })} />
        </div>
        <div className={styles.field}>
          <label>{t('traffic.source')}</label>
          <select className={styles.select} value={filters.source}
            onChange={e => patch({ source: e.target.value })}>
            <option value="both">{t('traffic.both')}</option>
            <option value="recon">{t('traffic.recon')}</option>
            <option value="agent">{t('traffic.agent')}</option>
            <option value="operator">{t('traffic.operator')}</option>
          </select>
        </div>
        <div className={styles.field}>
          <label>{t('traffic.tool')}</label>
          <select className={styles.select} value={filters.tool[0] || ''}
            onChange={e => patch({ tool: e.target.value ? [e.target.value] : [] })}>
            <option value="">{t('traffic.all')}</option>
            {(facets.data?.tools ?? []).map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className={styles.field}>
          <label>{t('traffic.host')}</label>
          <select className={styles.select} value={filters.host}
            onChange={e => patch({ host: e.target.value })}>
            <option value="">{t('traffic.all')}</option>
            {(facets.data?.hosts ?? []).map(h => <option key={h} value={h}>{h}</option>)}
          </select>
        </div>
        <div className={styles.field}>
          <label>{t('traffic.method')}</label>
          <select className={styles.select} value={filters.method}
            onChange={e => patch({ method: e.target.value })}>
            <option value="">{t('traffic.all')}</option>
            {['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className={styles.field}>
          <label>{t('traffic.status')}</label>
          <select className={styles.select} value={filters.statusClass}
            onChange={e => patch({ statusClass: e.target.value })}>
            <option value="">{t('traffic.all')}</option>
            <option value="2xx">2xx</option>
            <option value="3xx">3xx</option>
            <option value="4xx">4xx</option>
            <option value="5xx">5xx</option>
          </select>
        </div>
        <div className={styles.field}>
          <label>{t('traffic.run')}</label>
          <select className={styles.select} value={filters.runId}
            onChange={e => patch({ runId: e.target.value })}>
            <option value="">{t('traffic.all')}</option>
            {(facets.data?.runs ?? []).map(r => <option key={r} value={r}>{r.slice(0, 8)}</option>)}
          </select>
        </div>
        <div className={styles.field}>
          <label>{t('traffic.searchUrl')}</label>
          <input className={styles.input} type="text" placeholder={t('traffic.hostPath')}
            value={search.q} onChange={e => { const q = e.target.value; setSearch(s => ({ ...s, q })) }} />
        </div>
        <div className={styles.field}>
          <label>{t('traffic.searchBodies')}</label>
          <input className={styles.input} type="text" placeholder={t('traffic.searchBodyPlaceholder')}
            value={search.bodyq} onChange={e => { const bodyq = e.target.value; setSearch(s => ({ ...s, bodyq })) }}
            title={t('traffic.searchBodiesHint')} />
        </div>

        <div className={styles.toggles}>
          <label className={styles.toggleItem}>
            <input type="checkbox" checked={filters.hasSetCookie}
              onChange={e => patch({ hasSetCookie: e.target.checked })} /> {t('traffic.setCookieFilter')}
          </label>
          <label className={styles.toggleItem}>
            <input type="checkbox" checked={filters.only5xx}
              onChange={e => patch({ only5xx: e.target.checked, statusClass: '' })} /> {t('traffic.only5xx')}
          </label>
        </div>

        {activeFilterCount > 0 && (
          <button className={styles.clearBtn} onClick={clearFilters}>
            {t('traffic.clear')} ({activeFilterCount})
          </button>
        )}
        {facets.isError && (
          <span className={styles.facetsError} role="status">
            {t('traffic.filterOptionsUnavailable')} {errorMessage(facets.error, t('traffic.loadFacetsFailed'))}
          </span>
        )}
      </div>

      {/* Table */}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>
                <input type="checkbox"
                  checked={rows.length > 0 && rows.every(r => selected.has(r.id))}
                  onChange={e => setSelected(prev => {
                    const next = new Set(prev)
                    if (e.target.checked) rows.forEach(r => next.add(r.id))
                    else rows.forEach(r => next.delete(r.id))
                    return next
                  })} />
              </th>
              <th className={styles.sortable} onClick={() => toggleSort('startedAt')}>{t('traffic.time')}{filters.sort === 'startedAt' ? (filters.dir === 'desc' ? ' ↓' : ' ↑') : ''}</th>
              <th className={styles.sortable} onClick={() => toggleSort('source')}>{t('traffic.source')}</th>
              <th className={styles.sortable} onClick={() => toggleSort('tool')}>{t('traffic.tool')}</th>
              <th className={styles.sortable} onClick={() => toggleSort('method')}>{t('traffic.method')}</th>
              <th className={styles.sortable} onClick={() => toggleSort('host')}>{t('traffic.host')}</th>
              <th>{t('traffic.path')}</th>
              <th className={styles.sortable} onClick={() => toggleSort('statusCode')}>{t('traffic.status')}</th>
              <th className={styles.sortable} onClick={() => toggleSort('respBodySize')}>{t('traffic.length')}</th>
              <th className={styles.sortable} onClick={() => toggleSort('responseTimeMs')}>{t('traffic.timeMs')}</th>
              <th>{t('traffic.flags')}</th>
              <th aria-label={t('traffic.details')}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: TrafficRow) => (
              <tr key={r.id} className={styles.row} onClick={() => setSelectedId(r.id)}>
                <td onClick={e => e.stopPropagation()}>
                  <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleSelect(r.id)} />
                </td>
                <td>{fmtTime(r.startedAt, locale)}</td>
                <td>
                  <span className={`${styles.badge} ${r.source === 'recon' ? styles.badgeRecon : r.source === 'operator' ? styles.badgeOperator : styles.badgeAgent}`}>
                    {r.source === 'recon' ? t('traffic.recon') : r.source === 'operator' ? t('traffic.operator') : t('traffic.agent')}
                  </span>
                </td>
                <td>{r.tool || '-'}</td>
                <td className={styles.mono}>{r.method}</td>
                <td>{r.host}</td>
                <td className={styles.pathCell} title={`${r.path}${r.query || ''}`}>
                  {r.path}{r.query || ''}
                </td>
                <td className={`${styles.mono} ${statusClassName(r.statusCode)}`}>{r.statusCode ?? (r.blocked ? 'BLK' : '-')}</td>
                <td>{fmtBytes(r.respBodySize)}</td>
                <td>{r.responseTimeMs ?? '-'}</td>
                <td>
                  <span className={styles.flags}>
                    {r.hasSetCookie && <span className={styles.flag}>{t('traffic.flagCookie')}</span>}
                    {r.reflectedParams && <span className={`${styles.flag} ${styles.flagWarn}`}>{t('traffic.flagReflect')}</span>}
                    {r.isReplay && <span className={styles.flag}>{t('traffic.flagReplay')}</span>}
                    {!r.inScope && <span className={`${styles.flag} ${styles.flagWarn}`}>{t('traffic.flagOutOfScope')}</span>}
                    {r.iocIncidentId && (
                      // The strongest signal this table can carry: the target
                      // contacted a host named in a published supply-chain
                      // incident. Links out to the write-up when we have one.
                      // isHttpUrl, not truthiness: the URL comes from a public
                      // feed and React renders a `javascript:` href happily.
                      isHttpUrl(r.iocIncidentUrl) ? (
                        <a
                          href={r.iocIncidentUrl!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${styles.flag} ${styles.flagWarn}`}
                          title={`${t('traffic.supplyChainIncident')} ${r.iocIncidentId} (supplychainattack.org)`}
                          onClick={e => e.stopPropagation()}
                        >
                          ioc
                        </a>
                      ) : (
                        <span
                          className={`${styles.flag} ${styles.flagWarn}`}
                          title={`${t('traffic.supplyChainIncident')} ${r.iocIncidentId}`}
                        >
                          ioc
                        </span>
                      )
                    )}
                  </span>
                </td>
                <td className={styles.detailCell}>
                  <button
                    type="button"
                    className={styles.detailBtn}
                    aria-label={t('traffic.openTransactionDetail')}
                    title={t('traffic.openDetail')}
                    onClick={e => { e.stopPropagation(); setSelectedId(r.id) }}
                  >
                    <PanelRightOpen size={18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {list.isLoading && <div className={styles.loading}>{t('traffic.loading')}</div>}
        {list.isError && (
          <div className={styles.listError} role="alert">
            {t('traffic.couldNotLoad')} {errorMessage(list.error, t('traffic.listFailed'))}
          </div>
        )}
        {!list.isLoading && !list.isError && rows.length === 0 && (
          <div className={styles.empty}>
            {t('traffic.empty')}
          </div>
        )}
      </div>

      {/* Pagination */}
      <div className={styles.pagination}>
        <button className={styles.pageBtn} disabled={filters.page <= 0}
          onClick={() => patch({ page: filters.page - 1 })}>{t('traffic.prev')}</button>
        <span className={styles.pageInfo}>{t('traffic.page')} {filters.page + 1} {t('traffic.of')} {pageCount}</span>
        <button className={styles.pageBtn} disabled={filters.page + 1 >= pageCount}
          onClick={() => patch({ page: filters.page + 1 })}>{t('traffic.next')}</button>
        <select className={styles.select} value={filters.pageSize}
          onChange={e => patch({ pageSize: parseInt(e.target.value, 10) })}>
          {[25, 50, 100, 200].map(s => <option key={s} value={s}>{s} / {t('traffic.perPage')}</option>)}
        </select>
      </div>

      {/* Detail drawer */}
      <Drawer
        isOpen={!!selectedId}
        onClose={() => setSelectedId(null)}
        position="right"
        mode="overlay"
        width={`${drawerWidth}px`}
        resizable
        onResize={setDrawerWidth}
        title={t('traffic.transactionDetail')}
      >
        {detail.isLoading && <div className={styles.loading}>{t('traffic.loading')}</div>}
        {detail.isError && (
          <div className={styles.listError} role="alert">
            {t('traffic.couldNotLoadTransaction')}: {errorMessage(detail.error, t('traffic.failedLoadTransaction'))}
          </div>
        )}
        {detail.data && (
          <div className={styles.detail}>
            <div className={styles.detailSection}>
              <div className={styles.sectionHead}>
                <span className={styles.detailLabel}>{t('traffic.request')}</span>
                <button className={styles.copyBtn} onClick={() => copyWithToast(toCurl(detail.data as TrafficDetail), t('traffic.curlCommand'))}>
                  <Copy size={13} /> {t('traffic.copyCurl')}
                </button>
              </div>
              <dl className={styles.kv}>
                <dt>{t('traffic.url')}</dt>
                <dd className={styles.mono}>
                  <span className={styles.urlText}>{fullUrl(detail.data as TrafficDetail)}</span>
                  <button className={styles.iconCopy} title={t('traffic.copyUrl')} aria-label={t('traffic.copyUrl')}
                    onClick={() => copyWithToast(fullUrl(detail.data as TrafficDetail), t('traffic.url'))}>
                    <Copy size={13} />
                  </button>
                </dd>
                <dt>{t('traffic.method')}</dt><dd className={styles.mono}>{detail.data.method}</dd>
                <dt>{t('traffic.source')}</dt><dd>{detail.data.source}{detail.data.tool ? ` · ${detail.data.tool}` : ''}</dd>
                {detail.data.runId && (<><dt>{t('traffic.run')}</dt><dd className={styles.mono}>{detail.data.runId}</dd></>)}
                {detail.data.sessionId && (<><dt>{t('traffic.session')}</dt><dd className={styles.mono}>{detail.data.sessionId}</dd></>)}
                {detail.data.targetIp && (<><dt>{t('traffic.targetIp')}</dt><dd className={styles.mono}>{detail.data.targetIp}</dd></>)}
                {detail.data.tlsVersion && (<><dt>{t('traffic.tls')}</dt><dd>{detail.data.tlsVersion}</dd></>)}
              </dl>
            </div>

            {detail.data.reqHeaders && Object.keys(detail.data.reqHeaders).length > 0 && (
              <div className={styles.detailSection}>
                <div className={styles.sectionHead}>
                  <span className={styles.detailLabel}>{t('traffic.requestHeaders')}</span>
                  <button className={styles.iconCopy} title={t('traffic.copyRequestHeaders')} aria-label={t('traffic.copyRequestHeaders')}
                    onClick={() => copyWithToast(JSON.stringify(detail.data!.reqHeaders ?? {}, null, 2), t('traffic.requestHeadersLower'))}>
                    <Copy size={13} />
                  </button>
                </div>
                <pre className={styles.pre}>{JSON.stringify(detail.data.reqHeaders ?? {}, null, 2)}</pre>
              </div>
            )}

            {detail.data.reqBody && (
              <div className={styles.detailSection}>
                <div className={styles.sectionHead}>
                  <span className={styles.detailLabel}>{t('traffic.requestBody')}</span>
                  <button className={styles.iconCopy} title={t('traffic.copyRequestBody')} aria-label={t('traffic.copyRequestBody')}
                    onClick={() => copyWithToast(detail.data!.reqBody ?? '', t('traffic.requestBodyLower'))}>
                    <Copy size={13} />
                  </button>
                </div>
                {/* Rendered as inert text - never HTML. Captured bodies are attacker-controlled (§15.6). */}
                <pre className={styles.pre}>{detail.data.reqBody}</pre>
              </div>
            )}

            <div className={styles.detailSection}>
              <div className={styles.detailLabel}>
                {t('traffic.response')} - {detail.data.statusCode ?? (detail.data.blocked ? t('traffic.blocked') : t('traffic.noStatus'))}
                {' · '}{fmtBytes(detail.data.respBodySize)}
                {detail.data.respContentType ? ` · ${detail.data.respContentType}` : ''}
              </div>
              <div className={styles.sectionHead}>
                <span className={styles.detailLabel}>{t('traffic.responseHeaders')}</span>
                <button className={styles.iconCopy} title={t('traffic.copyResponseHeaders')} aria-label={t('traffic.copyResponseHeaders')}
                  onClick={() => copyWithToast(JSON.stringify(detail.data!.respHeaders ?? {}, null, 2), t('traffic.responseHeadersLower'))}>
                  <Copy size={13} />
                </button>
              </div>
              <pre className={styles.pre}>{JSON.stringify(detail.data.respHeaders ?? {}, null, 2)}</pre>
              <div className={styles.sectionHead}>
                <span className={styles.detailLabel}>
                  {t('traffic.responseBody')}{detail.data.respBodyRef ? ' (offloaded - Phase 1)' : ''}
                </span>
                <button className={styles.iconCopy} title={t('traffic.copyResponseBody')} aria-label={t('traffic.copyResponseBody')}
                  disabled={!detail.data.respBody}
                  onClick={() => copyWithToast(detail.data!.respBody ?? '', t('traffic.responseBodyLower'))}>
                  <Copy size={13} />
                </button>
              </div>
              {/* Rendered as inert text - never HTML. Captured bodies are attacker-controlled (§15.6). */}
              <pre className={styles.pre}>{detail.data.respBody ?? (detail.data.respBodyRef ? t('traffic.bodyOnDisk') : t('traffic.noBody'))}</pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
