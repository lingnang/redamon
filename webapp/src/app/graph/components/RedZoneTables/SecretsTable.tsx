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
  UrlCell,
  HostCell,
  filterRowsByText,
} from './formatters'
import { normalizeSeverity } from './types'
import { SecretValue } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import rowStyles from './RedZoneTableRow.module.css'
import { type ValidationTone, validationLabel, validationTone } from '@/lib/secrets/validationStatus'

interface SecretRow {
  nodeId: string | null
  origin: 'Secret' | 'JsReconFinding' | 'MultiscannerFinding'
    | 'GithubSecret' | 'GithubSensitiveFile' | 'ChainFinding' | string
  id: string
  secretType: string
  /** A stored partial value (TruffleHog's and the GitHub hunt's redacted form). */
  valueSample: string | null
  matchedText: string | null
  /** The full secret, shown as its last four characters with a copy button. */
  secretValue?: string | null
  /** The other half of a key pair (an AWS secret access key). */
  pairedSecret?: string | null
  /** The full link it was seen in, secret included (urlscan, web archives). */
  unmaskedUrl?: string | null
  entropy: number | null
  confidence: string | number | null
  severity: string
  sourceModule: string | null
  sourceUrl: string | null
  secretBaseUrl: string | null
  /** Where a urlscan or archive secret was seen, masked. Absent on other rows. */
  maskedUrl?: string | null
  valueLength?: number | null
  keyType: string | null
  detectionMethod: string | null
  validationStatus: string | null
  /** A key that is public by design (a browser, publishable or analytics key),
   *  shown at info. Absent on rows from an older server. */
  publicClientKey?: boolean
  baseUrl: string | null
  subdomain: string | null
  jsFileUrl: string | null
  /** TruffleHog rows only: which of the 14 sources found it, and where. */
  trufflehogSource: string | null
  asset: string | null
  location: string | null
  /** Graph `updated_at` of the node this row is built from. */
  updatedAt: unknown
}

/** The row node's label. A `JsReconFinding` origin is still a Secret node,
 *  one the route reached through a JS file. */
const SECRET_ORIGIN_KEYS: Partial<Record<string, MessageKey>> = {
  Secret: 'graph.secretsTable.origin.secret',
  JsReconFinding: 'graph.secretsTable.origin.jsReconFinding',
  MultiscannerFinding: 'graph.secretsTable.origin.multiscannerFinding',
  GithubSecret: 'graph.secretsTable.origin.githubSecret',
  GithubSensitiveFile: 'graph.secretsTable.origin.githubSensitiveFile',
  ChainFinding: 'graph.secretsTable.origin.chainFinding',
}

function secretOriginLabel(origin: string, t: ReturnType<typeof useI18n>['t']): string {
  const key = SECRET_ORIGIN_KEYS[origin]
  return key ? t(key) : origin
}

function secretNodeLabel(origin: string, t: ReturnType<typeof useI18n>['t']): string {
  return secretOriginLabel(origin === 'JsReconFinding' ? 'Secret' : origin, t)
}

const VALIDATION_KEYS: Partial<Record<string, MessageKey>> = {
  validated: 'graph.secretsTable.validation.live',
  format_validated: 'graph.secretsTable.validation.formatOk',
  unknown: 'graph.secretsTable.validation.couldNotCheck',
  verify_error: 'graph.secretsTable.validation.verifyError',
  incomplete: 'graph.secretsTable.validation.incomplete',
  unvalidated: 'graph.secretsTable.validation.noValidator',
  rejected: 'graph.secretsTable.validation.rejected',
  unverified: 'graph.secretsTable.validation.notChecked',
  skipped: 'graph.secretsTable.validation.notChecked',
  invalid: 'graph.secretsTable.validation.invalid',
  error: 'graph.secretsTable.validation.error',
  format_invalid: 'graph.secretsTable.validation.malformed',
}

const PAGE_SIZE = 100

// A check that got no verdict (a failed verify call, a timeout) must not share
// the muted styling of a credential checked and dead.
const TONE_CLASS: Record<ValidationTone, string> = {
  live: rowStyles.sevCritical,
  warn: rowStyles.sevMedium,
  dead: rowStyles.sevLow,
  none: rowStyles.sevInfo,
}

function ValidationChip({ status, origin }: { status: string | null; origin: string }) {
  const { t } = useI18n()
  if (!status) return <span className={rowStyles.nullCell}>-</span>
  const effectiveStatus = status === 'unvalidated' && origin === 'MultiscannerFinding' ? 'rejected' : status
  const key = VALIDATION_KEYS[effectiveStatus]
  return (
    <span className={`${rowStyles.sevBadge} ${TONE_CLASS[validationTone(status, origin)]}`}>
      {key ? t(key) : validationLabel(status, origin)}
    </span>
  )
}

/** Module-level: the filter profiles are keyed off these, and a fresh array
 *  literal per render would re-profile every row. No secret value is a filter
 *  column: a filter lists a column's values, which would print every secret. */
const COLUMNS: RedZoneFilterColumn[] = [
  NODE_ID_COLUMN,
  { key: 'origin', header: 'Origin' },
  // TruffleHog scans 14 sources in parallel; without a per-source filter the
  // rows from a namespace-wide Docker scan bury everything else.
  { key: 'trufflehogSource', header: 'Source' },
  { key: 'asset', header: 'Asset' },
  { key: 'location', header: 'Location' },
  { key: 'secretType', header: 'Type' },
  { key: 'keyType', header: 'Category' },
  { key: 'valueSample', header: 'Stored Sample' },
  { key: 'entropy', header: 'Entropy' },
  { key: 'confidence', header: 'Confidence' },
  { key: 'severity', header: 'Severity' },
  { key: 'validationStatus', header: 'Validation' },
  { key: 'detectionMethod', header: 'Detection' },
  { key: 'sourceModule', header: 'Source Module' },
  { key: 'sourceUrl', header: 'Source URL' },
  { key: 'jsFileUrl', header: 'Parent JS File' },
  { key: 'baseUrl', header: 'BaseURL' },
  { key: 'subdomain', header: 'Subdomain' },
  UPDATED_AT_COLUMN,
]

/** The export carries every secret whole: it is the operator's own file. */
const EXPORT_COLUMNS: RedZoneFilterColumn[] = [
  ...COLUMNS.slice(0, COLUMNS.findIndex(c => c.key === 'valueSample')),
  { key: 'secretValue', header: 'Secret' },
  { key: 'pairedSecret', header: 'Paired Secret' },
  ...COLUMNS.slice(COLUMNS.findIndex(c => c.key === 'valueSample')),
]

/** The value cell: the full secret as its last four characters with a copy
 *  button; a scanner that stores only a partial value shows that, marked. */
function SecretCell({ row }: { row: SecretRow }) {
  const { t } = useI18n()
  if (row.secretValue) {
    return (
      <span className={rowStyles.secretStack}>
        <SecretValue value={row.secretValue} />
        {row.pairedSecret && <SecretValue label={t('graph.secretsTable.columns.secret')} value={row.pairedSecret} />}
      </span>
    )
  }
  if (row.valueSample) {
    return (
      <span title={t('graph.secretsTable.redactedHint')}>
        <Mono>{row.valueSample}</Mono>{' '}
        <span className={rowStyles.listChip}>{t('graph.secretsTable.partial')}</span>
      </span>
    )
  }
  if (row.maskedUrl) {
    return (
      <span title={t('graph.secretsTable.maskedHint')}>
        <span className={rowStyles.listChip}>{t('graph.secretsTable.masked')}</span>{' '}
        <Mono>{row.valueLength != null ? t('graph.secretsTable.characterCount').replace('{count}', String(row.valueLength)) : t('graph.secretsTable.valueNotStored')}</Mono>
      </span>
    )
  }
  return <span className={rowStyles.nullCell}>-</span>
}

const COLUMN_LABELS: Partial<Record<string, MessageKey>> = {
    nodeId: 'graph.nodeId.header',
    origin: 'graph.secretsTable.columns.origin', trufflehogSource: 'graph.secretsTable.columns.source',
    asset: 'graph.secretsTable.columns.asset', location: 'graph.secretsTable.columns.location',
    secretType: 'graph.secretsTable.columns.type', keyType: 'graph.secretsTable.columns.category',
    valueSample: 'graph.secretsTable.columns.storedSample', entropy: 'graph.secretsTable.columns.entropy',
    confidence: 'graph.secretsTable.columns.confidence', severity: 'graph.secretsTable.columns.severity',
    validationStatus: 'graph.secretsTable.columns.validation', detectionMethod: 'graph.secretsTable.columns.detection',
    sourceModule: 'graph.secretsTable.columns.sourceModule', sourceUrl: 'graph.secretsTable.columns.sourceUrl',
    jsFileUrl: 'graph.secretsTable.columns.parentJsFile', baseUrl: 'graph.secretsTable.columns.baseUrl',
    subdomain: 'graph.secretsTable.columns.subdomain', updatedAt: 'graph.secretsTable.columns.updated',
  }

interface Props { projectId: string | null }

export const SecretsTable = memo(function SecretsTable({ projectId }: Props) {
  const { t } = useI18n()
  const { data, isLoading, error, refetch } = useRedZoneTable<SecretRow>('secrets', projectId)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)

  const rows = useMemo(() => data?.rows ?? [], [data])
  const searched = useMemo(() => filterRowsByText(rows, search), [rows, search])
  const localizedColumns = useMemo(() => COLUMNS.map(column => ({
    ...column, header: COLUMN_LABELS[column.key] ? t(COLUMN_LABELS[column.key]!) : column.header,
  })), [t])
  const localizedExportColumns = useMemo(() => EXPORT_COLUMNS.map(column => {
    const key = column.key === 'secretValue'
      ? 'graph.secretsTable.columns.secret'
      : column.key === 'pairedSecret'
        ? 'graph.secretsTable.columns.pairedSecret'
        : COLUMN_LABELS[column.key]
    return { ...column, header: key ? t(key) : column.header }
  }), [t])
  const { filteredRows: filtered, filterUi } = useRedZoneFilters({
    rows: searched, columns: localizedColumns, projectId, slug: 'secrets',
  })
  const { sortedRows, sortDir, toggleSort } = useUpdatedAtSort(filtered)
  const sliced = useMemo(() => sortedRows.slice(0, limit), [sortedRows, limit])

  const exportConfig = useMemo<RedZoneExportConfig | undefined>(() =>
    rows.length > 0
      ? {
          rows: sortedRows,
          sheetName: t('graph.secretsTable.title'),
          fileSlug: 'redzone-secrets',
          columns: localizedExportColumns,
        }
      : undefined,
    [sortedRows, rows.length, localizedExportColumns, t],
  )

  return (
    <RedZoneTableShell
      title={t('graph.secretsTable.title')}
      meta={rows.length ? t('graph.secretsTable.credentialFindings').replace('{count}', String(rows.length)) : undefined}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('graph.secretsTable.searchPlaceholder')}
      exportConfig={exportConfig}
      filterUi={filterUi}
      onRefresh={refetch}
      isLoading={isLoading}
      error={error}
      rowCount={rows.length}
      filteredRowCount={filtered.length}
      emptyLabel={t('graph.secretsTable.empty')}
    >
      <table className={rowStyles.table}>
        <thead>
          <tr>
            <NodeIdTh />
            <th>{t('graph.secretsTable.columns.type')}</th>
            <th>{t('graph.secretsTable.columns.category')}</th>
            <th>{t('graph.secretsTable.columns.secret')}</th>
            <th>{t('graph.secretsTable.columns.entropy')}</th>
            <th>{t('graph.secretsTable.columns.confidenceShort')}</th>
            <th>{t('graph.secretsTable.columns.severityShort')}</th>
            <th>{t('graph.secretsTable.columns.validation')}</th>
            <th>{t('graph.secretsTable.columns.origin')}</th>
            <th>{t('graph.secretsTable.columns.source')}</th>
            <th>{t('graph.secretsTable.columns.asset')}</th>
            <th>{t('graph.secretsTable.columns.location')}</th>
            <th>{t('graph.secretsTable.columns.sourceUrl')}</th>
            <th>{t('graph.secretsTable.columns.subdomain')}</th>
            <UpdatedAtTh dir={sortDir} onToggle={toggleSort} />
            <th />
          </tr>
        </thead>
        <tbody>
          {sliced.map((r, i) => (
            <tr key={r.id || `${r.sourceUrl}-${i}`}>
              <td><NodeIdCell value={r.nodeId} /></td>
              <td>
                <Mono>{r.secretType}</Mono>
                {r.publicClientKey && (
                  <span className={rowStyles.listChip}
                    title={t('graph.secretsTable.publicKeyHint')}>
                    {t('graph.secretsTable.publicKey')}
                  </span>
                )}
              </td>
              <td>{r.keyType ? <span className={rowStyles.listChip}>{r.keyType}</span> : <span className={rowStyles.nullCell}>-</span>}</td>
              <td><SecretCell row={r} /></td>
              <td>{r.entropy != null ? <span className={rowStyles.numCell}>{r.entropy.toFixed(2)}</span> : <span className={rowStyles.nullCell}>-</span>}</td>
              <td>{r.confidence != null ? <span className={rowStyles.numCell}>{String(r.confidence)}</span> : <span className={rowStyles.nullCell}>-</span>}</td>
              <td><SeverityBadge severity={normalizeSeverity(r.severity)} /></td>
              <td><ValidationChip status={r.validationStatus} origin={r.origin} /></td>
              <td><span className={rowStyles.listChip}>{secretOriginLabel(r.origin, t)}</span></td>
              <td>{r.trufflehogSource || r.sourceModule
                ? <span className={rowStyles.listChip}>{r.trufflehogSource || r.sourceModule}</span>
                : <span className={rowStyles.nullCell}>-</span>}</td>
              <td><Truncated text={r.asset} max={180} /></td>
              <td><Truncated text={r.location} max={180} /></td>
              <td><UrlCell url={r.sourceUrl} max={260} /></td>
              <td>{r.subdomain ? <HostCell host={r.subdomain} /> : <Truncated text={r.subdomain} max={180} />}</td>
              <td><UpdatedAtCell value={r.updatedAt} /></td>
              <td><MuteNodeButton name={r.secretType} graphId={r.nodeId} nodeId={r.id} label={secretNodeLabel(r.origin, t)} /></td>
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
