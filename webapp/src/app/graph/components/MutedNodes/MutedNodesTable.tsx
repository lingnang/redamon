'use client'

/**
 * Muted Nodes: every finding hidden from the graph, the agent, analytics and
 * reports, whether a person muted it, an external agent did over MCP on a
 * person's token, or a node-filter rule did.
 *
 * An agent's mutes are badged and filterable per token, and a person's Multi
 * mutes per batch, so one token's or one batch's work can be reviewed and
 * unmuted together.
 *
 * This is the ONLY place a muted finding is still visible, so it is also where
 * a mute is undone. Paged on the server, because a filter rule can mute
 * thousands of findings in one apply.
 *
 * Unmuting always records an exemption, so no filter rule mutes that node
 * again; undoing a whole rule is done on the Mute Rules page instead.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Eye, Loader2, RotateCcw } from 'lucide-react'
import { useAlertModal, useToast } from '@/components/ui'
import { toApiError } from '@/lib/apiError'
import { triageBodyErrorText } from '@/lib/triage/errorText'
import { useProject } from '@/providers/ProjectProvider'
import { useI18n } from '@/i18n/I18nProvider'
import { downloadBlob, timestampSlug, toGuardedCsv, CSV_MIME } from '../../utils/exportHelpers'
import {
  EMPTY_FILTERS, EXPORT_COLUMNS, EXPORT_MAX, PAGE_SIZE,
  exportRows, focusFilters, hasFilters, kindLabel, mutedQuery,
  type MutedFacets, type MutedFilters, type MutedNodesFocus, type MutedRow, type MutedVia,
} from './mutedNodes'
import { NodeIdCell, NodeIdTh } from '../RedZoneTables/nodeId'
import { useMuteNodeContext } from '../MuteNode/MuteNodeContext'
import styles from './MutedNodesTable.module.css'

/** A thrown route failure keeps its text; fetch's own TypeError ("Failed to fetch") becomes `network_error`. */
function failureMessage(e: unknown, fallback: string): string {
  return e instanceof Error && !(e instanceof TypeError) ? e.message : toApiError(e, fallback).message
}

function fmtWhen(iso: string | null): string {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : d.toISOString().slice(0, 16).replace('T', ' ')
}

interface MutedNodesTableProps {
  projectId: string | null
  /** Open the Mute Rules page at a rule. */
  onOpenRule?: (kind: string, ruleId: string) => void
  /** Open on these filters (Multi mute's "View muted": one batch). A new
   *  object re-applies them. */
  focus?: MutedNodesFocus | null
}

export function MutedNodesTable({ projectId, onOpenRule, focus }: MutedNodesTableProps) {
  const { t } = useI18n()
  const { userId } = useProject()
  const { alertError } = useAlertModal()
  const toast = useToast()
  const { notifyMuted } = useMuteNodeContext()

  const [filters, setFilters] = useState<MutedFilters>(() => focusFilters(focus))
  const [searchDraft, setSearchDraft] = useState('')
  const [offset, setOffset] = useState(0)
  const [rows, setRows] = useState<MutedRow[]>([])
  const [total, setTotal] = useState(0)
  const [facets, setFacets] = useState<MutedFacets | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const requestRef = useRef(0)

  // The page keeps this table mounted across a project switch. Filters and the
  // page belong to the project they were set on (a rule id means nothing in
  // another project), so they reset before the new project's first request.
  const [appliedFocus, setAppliedFocus] = useState(focus)
  if (appliedFocus !== focus) {
    setAppliedFocus(focus)
    if (focus) {
      setFilters(focusFilters(focus))
      setSearchDraft('')
      setOffset(0)
    }
  }
  const [shownProject, setShownProject] = useState(projectId)
  if (shownProject !== projectId) {
    setShownProject(projectId)
    setFilters(EMPTY_FILTERS)
    setSearchDraft('')
    setOffset(0)
    setFacets(null)
    setSelected(new Set())
  }

  // The search box is debounced so typing does not fire a graph query per key.
  // Only a real change resets the page: this also runs on mount, where an
  // unconditional reset bounced a page turned in the first 350 ms back to 1.
  useEffect(() => {
    if (searchDraft === filters.search) return
    const t = setTimeout(() => {
      setFilters(f => ({ ...f, search: searchDraft }))
      setOffset(0)
    }, 350)
    return () => clearTimeout(t)
  }, [searchDraft, filters.search])

  const load = useCallback(async () => {
    if (!projectId) return
    const request = ++requestRef.current
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(mutedQuery(projectId, filters, { offset, limit: PAGE_SIZE }, true))
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(triageBodyErrorText(body, res.status, t('graph.mutedNodes.loadFailed')))
      // An older, slower response must not overwrite a newer filter's result.
      if (request !== requestRef.current) return
      const count = Number(body.total ?? 0)
      if ((body.findings ?? []).length === 0 && offset > 0) {
        // The page emptied (its rows were unmuted): go to the last page that
        // still has rows, rather than an empty table with no pager to leave by.
        setOffset(count > 0 ? Math.floor((count - 1) / PAGE_SIZE) * PAGE_SIZE : 0)
        return
      }
      setRows(body.findings ?? [])
      setTotal(body.total ?? 0)
      if (body.facets) setFacets(body.facets)
      setSelected(new Set())
    } catch (e) {
      if (request === requestRef.current) {
        setError(failureMessage(e, t('graph.mutedNodes.loadFailed')))
      }
    } finally {
      if (request === requestRef.current) setLoading(false)
    }
  }, [projectId, filters, offset, t])

  useEffect(() => { void load() }, [load])

  const setFilter = useCallback(<K extends keyof MutedFilters>(key: K, value: MutedFilters[K]) => {
    setFilters(f => ({ ...f, [key]: value }))
    setOffset(0)
  }, [])

  const clearFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS)
    setSearchDraft('')
    setOffset(0)
  }, [])

  const unmute = useCallback(async (keys: string[]) => {
    if (!projectId || keys.length === 0) return
    setBusy(true)
    try {
      const res = await fetch('/api/triage/unmute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, keys }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(triageBodyErrorText(body, res.status, t('graph.mutedNodes.unmuteFailed')))
      const n = Number(body.unmuted ?? 0)
      // The graph and every cached table hide muted nodes: an unmute changes them as a mute does.
      if (n > 0) notifyMuted()
      if (n === 0) {
        // The node was replaced (a rescan or an activation) since this page loaded.
        toast.warning(t('graph.mutedNodes.nothingUnmuted'))
      } else if (body.exemptionError) {
        toast.warning(String(body.exemptionError))
      } else {
        toast.success(n === 1 ? t('graph.mutedNodes.unmutedOne') : t('graph.mutedNodes.unmutedMany').replace('{count}', String(n)))
      }
      await load()
    } catch (e) {
      await alertError(failureMessage(e, t('graph.mutedNodes.unmuteFailed')), t('graph.mutedNodes.unmute'))
    } finally {
      setBusy(false)
    }
  }, [projectId, toast, alertError, load, notifyMuted, t])

  const runExport = useCallback(async (format: 'csv' | 'json') => {
    if (!projectId) return
    setExportOpen(false)
    setExporting(true)
    try {
      const res = await fetch(mutedQuery(projectId, filters, { offset: 0, limit: EXPORT_MAX }))
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(triageBodyErrorText(body, res.status, t('graph.mutedNodes.exportFailed')))
      const all: MutedRow[] = body.findings ?? []
      const out = exportRows(all, userId)
      const name = `muted-nodes-${timestampSlug()}`
      if (format === 'csv') {
        // Finding names and hosts are scanner-controlled, so every cell is
        // guarded against spreadsheet formula injection.
        downloadBlob(toGuardedCsv([...EXPORT_COLUMNS], out), `${name}.csv`, CSV_MIME)
      } else {
        downloadBlob(JSON.stringify(out, null, 2), `${name}.json`, 'application/json')
      }
      if ((body.total ?? all.length) > all.length) {
        toast.warning(t('graph.mutedNodes.exportPartial').replace('{shown}', all.length.toLocaleString()).replace('{total}', Number(body.total).toLocaleString()))
      }
    } catch (e) {
      await alertError(failureMessage(e, t('graph.mutedNodes.exportFailed')), t('graph.mutedNodes.export'))
    } finally {
      setExporting(false)
    }
  }, [projectId, filters, userId, toast, alertError, t])

  const labelOptions = useMemo(
    () => Object.entries(facets?.labels ?? {}).sort((a, b) => b[1] - a[1]), [facets])
  const ruleOptions = facets?.rules ?? []
  const tokenOptions = facets?.tokens ?? []
  const batchOptions = facets?.batches ?? []
  // A batch opened from Multi mute may be missing from the facets (all of it
  // unmuted since); it stays selectable so the filter still reads right.
  const unlistedToken = filters.token
    && !tokenOptions.some(t => t.token === filters.token)
    && !batchOptions.some(b => b.batch === filters.token)

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const page = Math.floor(offset / PAGE_SIZE) + 1
  const allSelected = rows.length > 0 && rows.every(r => selected.has(r.id))
  const filtered = hasFilters(filters)

  const unmuteTitle = t('graph.mutedNodes.unmuteTitle')
  const mutedByLabel = (row: MutedRow) => {
    if (row.muted_via === 'rule') return row.rule_deleted
      ? `${t('graph.mutedNodes.deletedRule')}: ${row.muted_reason || row.muted_by}`
      : `${t('graph.mutedNodes.rule')}: ${row.rule_name ?? row.muted_by}`
    if (row.muted_via === 'mcp') return row.muted_token
      ? `${t('graph.mutedNodes.agentMcp')} · ${row.muted_token}` : t('graph.mutedNodes.agentMcp')
    const who = userId && row.muted_by === userId ? t('graph.mutedNodes.you') : row.muted_by || '-'
    if (row.muted_via === 'multi') return row.muted_token
      ? `${who} · ${t('graph.mutedNodes.multiMute')} ${row.muted_token}` : `${who} · ${t('graph.mutedNodes.multiMute')}`
    return who
  }

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  if (!projectId) {
    return <div className={styles.empty}>{t('graph.mutedNodes.selectProject')}</div>
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <h3 className={styles.heading}>
          {t('graph.mutedNodes.title')} <span className={styles.count}>· {total.toLocaleString()}</span>
        </h3>
        <p className={styles.note}>
          {t('graph.mutedNodes.description')}
        </p>
      </div>

      <div className={styles.toolbar}>
        <select
          className={styles.select}
          value={filters.label}
          onChange={e => setFilter('label', e.target.value)}
          aria-label={t('graph.mutedNodes.kind')}
        >
          <option value="">{t('graph.mutedNodes.allKinds')}</option>
          {labelOptions.map(([label, count]) => (
            <option key={label} value={label}>{label} ({count})</option>
          ))}
        </select>
        <select
          className={styles.select}
          value={filters.mutedVia}
          onChange={e => setFilter('mutedVia', e.target.value as MutedVia)}
          aria-label={t('graph.mutedNodes.mutedBy')}
        >
          <option value="all">{t('graph.mutedNodes.allMuters')}</option>
          <option value="person">{t('graph.mutedNodes.people')}</option>
          <option value="multi">{t('graph.mutedNodes.multiMute')}{facets?.by_multi !== undefined ? ` (${facets.by_multi})` : ''}</option>
          <option value="mcp">{t('graph.mutedNodes.agentMcp')}{facets?.by_mcp !== undefined ? ` (${facets.by_mcp})` : ''}</option>
          <option value="rule">{t('graph.mutedNodes.rules')}</option>
          <option value="deleted_rule">{t('graph.mutedNodes.deletedRules')}</option>
        </select>
        <select
          className={styles.select}
          value={filters.rule}
          onChange={e => setFilter('rule', e.target.value)}
          aria-label={t('graph.mutedNodes.rule')}
          disabled={ruleOptions.length === 0}
        >
          <option value="">{t('graph.mutedNodes.anyRule')}</option>
          {ruleOptions.map(r => (
            <option key={r.muted_by} value={r.muted_by}>
              {r.rule_deleted ? `(deleted) ${r.reason || r.muted_by}` : r.rule_name ?? r.muted_by} ({r.count})
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={filters.token}
          onChange={e => setFilter('token', e.target.value)}
          aria-label={t('graph.mutedNodes.token')}
          disabled={tokenOptions.length === 0 && batchOptions.length === 0 && !filters.token}
          title={t('graph.mutedNodes.tokenHint')}
        >
          <option value="">{t('graph.mutedNodes.anyToken')}</option>
          {tokenOptions.length > 0 && (
            <optgroup label={t('graph.mutedNodes.accessTokens')}>
              {tokenOptions.map(t => (
                <option key={t.token} value={t.token}>{t.token} ({t.count})</option>
              ))}
            </optgroup>
          )}
          {batchOptions.length > 0 && (
            <optgroup label={t('graph.mutedNodes.multiMuteBatches')}>
              {batchOptions.map(b => (
                <option key={b.batch} value={b.batch}>{b.batch} ({b.count})</option>
              ))}
            </optgroup>
          )}
          {unlistedToken && <option value={filters.token}>{filters.token}</option>}
        </select>
        <input
          className={styles.search}
          type="search"
          placeholder={t('graph.mutedNodes.search')}
          value={searchDraft}
          onChange={e => setSearchDraft(e.target.value)}
          aria-label={t('graph.mutedNodes.search')}
        />
        <div className={styles.spacer} />
        <div className={styles.exportWrap}>
          <button
            className={styles.button}
            onClick={() => setExportOpen(o => !o)}
            disabled={exporting || total === 0}
            aria-haspopup="menu"
            aria-expanded={exportOpen}
          >
            {exporting ? <Loader2 size={12} className={styles.spin} /> : <Download size={12} />}
            {t('graph.mutedNodes.export')}
          </button>
          {exportOpen && (
            <div className={styles.exportMenu} role="menu">
              <button className={styles.exportItem} role="menuitem" onClick={() => void runExport('csv')}>CSV</button>
              <button className={styles.exportItem} role="menuitem" onClick={() => void runExport('json')}>JSON</button>
            </div>
          )}
        </div>
        <button
          className={styles.button}
          disabled={busy || selected.size === 0}
          onClick={() => void unmute([...selected])}
          title={unmuteTitle}
        >
          <Eye size={12} /> {t('graph.mutedNodes.unmuteSelected')}{selected.size > 0 ? ` (${selected.size})` : ''}
        </button>
      </div>

      {error ? (
        <div className={styles.error} role="alert">
          <p>{error}</p>
          <button className={styles.button} onClick={() => void load()}>
            <RotateCcw size={12} /> {t('graph.mutedNodes.retry')}
          </button>
        </div>
      ) : loading && rows.length === 0 ? (
        <div className={styles.tableScroll} aria-busy="true">
          <table className={styles.table}>
            <tbody>
              {Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className={styles.skeletonRow}>
                  {Array.from({ length: 8 }, (__, j) => (
                    <td key={j}><div className={styles.skeletonBar} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : rows.length === 0 ? (
        <div className={styles.empty}>
          {filtered ? (
            <>
              <p>{t('graph.mutedNodes.noMatches')}</p>
              <button className={styles.button} onClick={clearFilters}>{t('graph.mutedNodes.clearFilters')}</button>
            </>
          ) : (
            <p>{t('graph.mutedNodes.nothingMuted')}</p>
          )}
        </div>
      ) : (
        <>
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.checkCell}>
                    <input
                      type="checkbox"
                      aria-label={t('graph.mutedNodes.selectAllPage')}
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map(r => r.id)))}
                    />
                  </th>
                  <NodeIdTh />
                  <th>{t('graph.mutedNodes.kind')}</th>
                  <th>{t('graph.mutedNodes.name')}</th>
                  <th>{t('graph.mutedNodes.severity')}</th>
                  <th>{t('graph.mutedNodes.mutedBy')}</th>
                  <th>{t('graph.mutedNodes.when')}</th>
                  <th>{t('graph.mutedNodes.state')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={`${row.label}:${row.id}`}>
                    <td className={styles.checkCell}>
                      <input
                        type="checkbox"
                        aria-label={t('graph.mutedNodes.selectRow').replace('{name}', row.name || row.id)}
                        checked={selected.has(row.id)}
                        onChange={() => toggle(row.id)}
                      />
                    </td>
                    <td><NodeIdCell value={row.node_id} /></td>
                    <td className={styles.nowrap}>{kindLabel(row)}</td>
                    <td className={styles.name}>
                      {row.name || row.id}
                      {row.host && <span className={styles.kindSource}>{row.host}</span>}
                    </td>
                    <td>
                      <span className={`${styles.sev} ${styles[(row.severity || '').toLowerCase()] ?? ''}`}>
                        {row.severity || '-'}
                      </span>
                    </td>
                    <td className={styles.mutedBy}>
                      {row.muted_via === 'rule' && !row.rule_deleted && onOpenRule && row.rule_kind && row.rule_id ? (
                        <button
                          className={styles.ruleLink}
                          onClick={() => onOpenRule(row.rule_kind!, row.rule_id!)}
                          title={t('graph.mutedNodes.openRule')}
                        >
                          {mutedByLabel(row)}
                        </button>
                      ) : row.muted_via === 'mcp' ? (
                        <>
                          <span
                            className={styles.agentBadge}
                            title={t('graph.mutedNodes.mcpHint')}
                          >
                            {mutedByLabel(row)}
                          </span>
                          {row.muted_reason && <span className={styles.mutedReason}>{row.muted_reason}</span>}
                        </>
                      ) : row.muted_via === 'multi' ? (
                        <>
                          <span
                            className={styles.multiBadge}
                            title={t('graph.mutedNodes.multiHint')}
                          >
                            {mutedByLabel(row)}
                          </span>
                          {row.muted_reason && <span className={styles.mutedReason}>{row.muted_reason}</span>}
                        </>
                      ) : (
                        <span className={row.rule_deleted ? styles.ruleDeleted : undefined}>
                          {mutedByLabel(row)}
                        </span>
                      )}
                    </td>
                    <td className={styles.nowrap}>{fmtWhen(row.muted_at)}</td>
                    <td>
                      {row.stale_since ? <span className={styles.resolved}>{t('graph.mutedNodes.resolvedState')}</span> : '-'}
                    </td>
                    <td>
                      <button
                        className={styles.unmuteButton}
                        disabled={busy}
                        onClick={() => void unmute([row.id])}
                        title={unmuteTitle}
                      >
                        <Eye size={12} /> {t('graph.mutedNodes.unmute')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.pager}>
            {loading && <Loader2 size={12} className={styles.spin} />}
            <span>{t('graph.mutedNodes.pageSummary').replace('{size}', String(PAGE_SIZE)).replace('{page}', String(page)).replace('{pages}', String(pageCount))}</span>
            <button
              className={styles.button}
              disabled={offset === 0 || loading}
              onClick={() => setOffset(o => Math.max(0, o - PAGE_SIZE))}
              aria-label={t('graph.mutedNodes.previousPage')}
            >
              <ChevronLeft size={12} />
            </button>
            <button
              className={styles.button}
              disabled={page >= pageCount || loading}
              onClick={() => setOffset(o => o + PAGE_SIZE)}
              aria-label={t('graph.mutedNodes.nextPage')}
            >
              <ChevronRight size={12} />
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default MutedNodesTable
