'use client'

import { memo, useMemo, useState } from 'react'
import { RedZoneTableShell } from './RedZoneTableShell'
import { useRedZoneTable } from './useRedZoneTable'
import type { RedZoneExportConfig } from './exportCsv'
import { useRedZoneFilters, type RedZoneFilterColumn } from './useRedZoneFilters'
import {
  UPDATED_AT_COLUMN,
  UpdatedAtCell,
  UpdatedAtTh,
  useUpdatedAtSort,
} from './updatedAt'
import { NODE_ID_COLUMN, NodeIdCell, NodeIdTh } from './nodeId'
import { MuteNodeButton } from '../MuteNode'
import {
  SeverityBadge,
  Mono,
  Truncated,
  ListCell,
  NumCell,
  HostCell,
  filterRowsByText,
} from './formatters'
import { normalizeSeverity } from './types'
import rowStyles from './RedZoneTableRow.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

interface TakeoverRow {
  nodeId: string | null
  id: string
  /** "takeover scan", "urlscan history" or "live check". */
  foundBy: string
  hostname: string
  parentType: string
  cnameTarget: string | null
  provider: string
  method: string
  verdict: string
  /** The problem-page outcome (likely_takeover, possible_takeover, dangling_dns). */
  outcome: string | null
  confidence: number | null
  severity: string
  sources: string[]
  confirmationCount: number | null
  evidence: string | null
  firstSeen: string | null
  lastSeen: string | null
  detectedAt: string | null
  /** Graph `updated_at` of the node this row is built from. */
  updatedAt: unknown
}

const PAGE_SIZE = 100

/** Module-level so the filter profiles are not rebuilt on every render. */
const TAKEOVER_COLUMN_KEYS: Record<string, MessageKey> = {
  nodeId: 'graph.nodeId.header', updatedAt: 'graph.secretsTable.columns.updated',
  hostname: 'graph.redZone.takeover.header1', foundBy: 'graph.redZone.takeover.header2',
  cnameTarget: 'graph.redZone.takeover.header3', provider: 'graph.redZone.takeover.header4',
  method: 'graph.redZone.takeover.header5', verdict: 'graph.redZone.takeover.header6',
  confidence: 'graph.redZone.takeover.header7', severity: 'graph.redZone.takeover.header8',
  sources: 'graph.redZone.takeover.header9', confirmationCount: 'graph.redZone.takeover.confirmations',
  evidence: 'graph.redZone.takeover.header10',
  firstSeen: 'graph.supplyChainSca.columns.firstSeen', lastSeen: 'graph.supplyChainSca.columns.lastSeen',
}

const COLUMNS: RedZoneFilterColumn[] = [
  NODE_ID_COLUMN,
  { key: 'hostname', header: 'Hostname' },
  { key: 'foundBy', header: 'Found by' },
  { key: 'cnameTarget', header: 'CNAME Target' },
  { key: 'provider', header: 'Provider' },
  { key: 'method', header: 'Method' },
  { key: 'verdict', header: 'Verdict' },
  { key: 'confidence', header: 'Confidence' },
  { key: 'severity', header: 'Severity' },
  { key: 'sources', header: 'Sources' },
  { key: 'confirmationCount', header: '# Confirm' },
  { key: 'evidence', header: 'Evidence' },
  { key: 'firstSeen', header: 'First Seen' },
  { key: 'lastSeen', header: 'Last Seen' },
  UPDATED_AT_COLUMN,
]

const VERDICT_CLASS: Record<string, string> = {
  confirmed: rowStyles.sevCritical,
  likely: rowStyles.sevHigh,
  manual_review: rowStyles.sevInfo,
}

function VerdictChip({ verdict }: { verdict: string }) {
  const { t } = useI18n()
  const cls = VERDICT_CLASS[verdict] || rowStyles.sevInfo
  const label = verdict === 'confirmed' ? t('graph.redZone.takeover.verdict.confirmed')
    : verdict === 'likely' ? t('graph.redZone.takeover.verdict.likely')
      : verdict === 'manual_review' ? t('graph.redZone.takeover.verdict.manualReview')
        : verdict.replace('_', ' ')
  return <span className={`${rowStyles.sevBadge} ${cls}`}>{label}</span>
}

interface Props { projectId: string | null }

export const TakeoverTable = memo(function TakeoverTable({ projectId }: Props) {
  const { t } = useI18n()
  const { data, isLoading, error, refetch } = useRedZoneTable<TakeoverRow>('takeover', projectId)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)

  const rows = useMemo(() => data?.rows ?? [], [data])
  const searched = useMemo(() => filterRowsByText(rows, search), [rows, search])
  const localizedColumns = useMemo(() => COLUMNS.map(column => ({
    ...column, header: TAKEOVER_COLUMN_KEYS[column.key] ? t(TAKEOVER_COLUMN_KEYS[column.key]) : column.header,
  })), [t])
  const { filteredRows: filtered, filterUi } = useRedZoneFilters({
    rows: searched, columns: localizedColumns, projectId, slug: 'takeover',
  })
  const { sortedRows, sortDir, toggleSort } = useUpdatedAtSort(filtered)
  const sliced = useMemo(() => sortedRows.slice(0, limit), [sortedRows, limit])

  const exportConfig = useMemo<RedZoneExportConfig | undefined>(() =>
    rows.length > 0
      ? {
          rows: sortedRows,
          sheetName: t('graph.redZone.takeover.title'),
          fileSlug: 'redzone-takeover',
          columns: localizedColumns,
        }
      : undefined,
    [sortedRows, rows.length, localizedColumns, t],
  )

  const meta =
    data?.meta && rows.length
      ? t('graph.redZone.takeover.meta').replace('{confirmed}', String(data.meta.confirmed ?? 0)).replace('{likely}', String(data.meta.likely ?? 0)).replace('{manual}', String(data.meta.manualReview ?? 0))
      : undefined

  return (
    <RedZoneTableShell
      title={t('graph.redZone.takeover.title')}
      meta={meta}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('graph.redZone.takeover.search')}
      exportConfig={exportConfig}
      filterUi={filterUi}
      onRefresh={refetch}
      isLoading={isLoading}
      error={error}
      rowCount={rows.length}
      filteredRowCount={filtered.length}
      emptyLabel={t('graph.redZone.takeover.empty')}
    >
      <table className={rowStyles.table}>
        <thead>
          <tr>
            <NodeIdTh />
            <th>{t('graph.redZone.takeover.header1')}</th>
            <th>{t('graph.redZone.takeover.header2')}</th>
            <th>{t('graph.redZone.takeover.header3')}</th>
            <th>{t('graph.redZone.takeover.header4')}</th>
            <th>{t('graph.redZone.takeover.header5')}</th>
            <th>{t('graph.redZone.takeover.header6')}</th>
            <th>{t('graph.redZone.takeover.header7')}</th>
            <th>{t('graph.redZone.takeover.header8')}</th>
            <th>{t('graph.redZone.takeover.header9')}</th>
            <th>#</th>
            <th>{t('graph.redZone.takeover.header10')}</th>
            <UpdatedAtTh dir={sortDir} onToggle={toggleSort} />
            <th />
          </tr>
        </thead>
        <tbody>
          {sliced.map((r, i) => (
            <tr key={r.id || `${r.hostname}-${i}`}>
              <td><NodeIdCell value={r.nodeId} /></td>
              <td>{r.hostname ? <HostCell host={r.hostname} /> : <Truncated text={r.hostname} max={220} />}</td>
              <td><Mono>{r.foundBy}</Mono></td>
              <td>{r.cnameTarget ? <HostCell host={r.cnameTarget} /> : <Truncated text={r.cnameTarget} max={220} />}</td>
              <td><Mono>{r.provider}</Mono></td>
              <td><Mono>{r.method}</Mono></td>
              <td><VerdictChip verdict={r.verdict} /></td>
              <td>{r.confidence != null ? <span className={rowStyles.numCell}>{r.confidence}</span> : <span className={rowStyles.nullCell}>-</span>}</td>
              <td><SeverityBadge severity={normalizeSeverity(r.severity)} /></td>
              <td><ListCell items={r.sources} max={3} /></td>
              <td><NumCell value={r.confirmationCount} /></td>
              <td><Truncated text={r.evidence} max={260} /></td>
              <td><UpdatedAtCell value={r.updatedAt} /></td>
              <td><MuteNodeButton name={r.hostname} graphId={r.nodeId} nodeId={r.id} label={t('graph.aiTables.node.vulnerability')} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {limit < filtered.length && (
        <div className={rowStyles.loadMoreBar}>
          <button className={rowStyles.loadMoreBtn} onClick={() => setLimit(l => l + PAGE_SIZE)}>
            {t('graph.secretsTable.showingCount').replace('{shown}', String(sliced.length)).replace('{total}', String(filtered.length))}
          </button>
        </div>
      )}
    </RedZoneTableShell>
  )
})
