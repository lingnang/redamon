'use client'

import { Fragment, memo, useCallback, useMemo, useState } from 'react'
import { RedZoneTableShell } from './RedZoneTableShell'
import { useRedZoneRoute } from './useRedZoneTable'
import { useRedZoneFilters } from './useRedZoneFilters'
import { UPDATED_AT_COLUMN, UpdatedAtCell, UpdatedAtTh, useUpdatedAtSort } from './updatedAt'
import { NODE_ID_COLUMN, NodeIdCell, NodeIdTh } from './nodeId'
import { MuteNodeButton } from '../MuteNode'
import type { RedZoneExportConfig } from './exportCsv'
import {
  SeverityBadge, Mono, Truncated, NumCell, ListCell, LinkedListCell, filterRowsByText,
} from './formatters'
import { normalizeSeverity, SEVERITY_RANK, type Severity } from './types'
import { isHttpUrl } from '@/lib/url-utils'
import rowStyles from './RedZoneTableRow.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

/**
 * Supply-Chain SCA: the Package / MalPackageFinding / Vulnerability model that
 * L1 (SBOM or repo scan) and L2 (live-target recon harvest) both MERGE into,
 * deduped on the purl so all layers converge on the same rows.
 *
 * Not to be confused with the JS Dep Signals table, which reads JsReconFinding
 * nodes (source maps, dev comments, dependency confusion).
 */

type SheetKey = 'verdicts' | 'packages' | 'advisories'

interface VerdictRow {
  nodeId: string | null
  findingId: string
  verdict: string
  severity: string
  sourceTool: string | null
  advisoryId: string | null
  title: string | null
  detail: string | null
  confidence: string | null
  softError: boolean
  aliases: string[]
  firstSeen: string | null
  lastSeen: string | null
  purl: string
  name: string | null
  version: string | null
  ecosystem: string | null
  harvestSource: string | null
  sourcePath: string | null
  baseUrls: string[]
  repos: string[]
  sboms: string[]
  // Incident context from the supplychainattack.org catalog (feature B). All
  // null when the intel volume was never synced; the detail row is rendered
  // conditionally so a never-synced deploy shows nothing rather than an empty
  // panel that reads as "no incident is known about this package".
  incidentId: string | null
  incidentUrl: string | null
  incidentSummary: string | null
  incidentBlastRadius: string | null
  incidentRemediation: string[]
  incidentStatus: string | null
  incidentFeedRevised: string | null
  /** Newest of the finding's last_seen / first_seen. */
  updatedAt: string | null
}

interface PackageRow {
  nodeId: string | null
  purl: string
  name: string | null
  version: string | null
  ecosystem: string | null
  harvestSource: string | null
  sourcePath: string | null
  firstSeen: string | null
  lastSeen: string | null
  baseUrls: string[]
  repos: string[]
  sboms: string[]
  maliciousCount: number
  suspiciousCount: number
  notAnalysedCount: number
  advisoryCount: number
  advisorySeverities: string[]
  updatedAt: string | null
}

interface AdvisoryRow {
  nodeId: string | null
  advisoryId: string
  severity: string
  cvss: string | null
  title: string | null
  description: string | null
  purl: string
  name: string | null
  version: string | null
  ecosystem: string | null
  harvestSource: string | null
  sourcePath: string | null
  firstSeen: string | null
  updatedAt: string | null
  baseUrls: string[]
  repos: string[]
  sboms: string[]
}

interface ScaMeta {
  totalPackages: number
  unversioned: number
  malicious: number
  suspicious: number
  notAnalysed: number
  advisories: number
  byEcosystem?: { ecosystem: string; count: number; unversioned: number }[]
  truncated?: Record<SheetKey, boolean>
}

interface ScaResponse {
  sheets: { verdicts: VerdictRow[]; packages: PackageRow[]; advisories: AdvisoryRow[] }
  meta: ScaMeta
}

const PAGE_SIZE = 100

// --------------------------------------------------------------------------
// Chips
// --------------------------------------------------------------------------

/**
 * A verdict is one of three things, and conflating the third with the second is
 * the failure mode the whole feature is built to avoid: "GuardDog ran and found
 * something" and "GuardDog never ran" must not look alike.
 */
/**
 * What a non-malicious verdict actually means depends on WHICH tool produced it.
 * This used to hardcode GuardDog for every `verdict !== 'malicious'` row, so a
 * finding from any other tool was mislabelled as a behavioural hit.
 */
export function suspiciousVerdictTitle(sourceTool: string | null, translate?: ReturnType<typeof useI18n>['t']): string {
  const label = (key: MessageKey, fallback: string) => translate ? translate(key) : fallback
  switch ((sourceTool || '').toLowerCase()) {
    case 'guarddog':
      return label('graph.supplyChainSca.verdictTitles.guarddog', 'GuardDog behavioural hit, not a terminal verdict')
    case 'typosquat':
      return label('graph.supplyChainSca.verdictTitles.typosquat', 'Name is a near-miss of a popular package, not a terminal verdict')
    case 'retirejs':
      return label('graph.supplyChainSca.verdictTitles.retirejs', 'retire.js matched a known-vulnerable library version')
    default:
      return label('graph.supplyChainSca.verdictTitles.default', 'Non-terminal verdict: flagged, but not confirmed malicious')
  }
}

function VerdictChip({ row }: { row: Pick<VerdictRow, 'verdict' | 'softError' | 'advisoryId' | 'sourceTool'> }) {
  const { t } = useI18n()
  const notAnalysed = row.softError || row.advisoryId === 'guarddog-not-run'
  if (notAnalysed) {
    return <span className={`${rowStyles.sevBadge} ${rowStyles.sevInfo}`} title={t('graph.supplyChainSca.verdictTitles.notAnalysed')}>{t('graph.supplyChainSca.status.notAnalysed')}</span>
  }
  if (row.verdict === 'malicious') {
    return <span className={`${rowStyles.sevBadge} ${rowStyles.sevCritical}`} title={t('graph.supplyChainSca.verdictTitles.malicious')}>{t('graph.supplyChainSca.status.malicious')}</span>
  }
  return <span className={`${rowStyles.sevBadge} ${rowStyles.sevMedium}`} title={suspiciousVerdictTitle(row.sourceTool, t)}>{row.verdict}</span>
}

export function hasIncident(row: Pick<VerdictRow, 'incidentId' | 'incidentSummary'>): boolean {
  return !!(row.incidentId || row.incidentSummary)
}

/**
 * The incident column is EMPTY, not "none", when the catalog was never synced.
 * "None" would assert that no incident is known, which is a claim the product
 * cannot make without the data.
 */
function IncidentToggle({ row, open, onToggle }: {
  row: VerdictRow
  open: boolean
  onToggle: (findingId: string) => void
}) {
  const { t } = useI18n()
  if (!hasIncident(row)) return <span className={rowStyles.nullCell}>-</span>
  return (
    <button
      type="button"
      onClick={() => onToggle(row.findingId)}
      aria-expanded={open}
      style={{
        cursor: 'pointer', background: 'transparent', fontSize: 11,
        border: '1px solid rgba(255,255,255,0.25)', borderRadius: 4,
        padding: '1px 6px', color: 'inherit',
      }}
    >
      {open ? '▾' : '▸'} {row.incidentId || t('graph.supplyChainSca.incident')}
    </button>
  )
}

function IncidentDetailRow({ row }: { row: VerdictRow }) {
  const { t } = useI18n()
  return (
    <tr>
      <td colSpan={15} style={{ padding: '8px 14px', fontSize: 12, opacity: 0.92 }}>
        {row.incidentSummary && <p style={{ margin: '0 0 6px' }}>{row.incidentSummary}</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 6 }}>
          {row.incidentStatus && <span><strong>{t('graph.supplyChainSca.detail.status')}:</strong> {row.incidentStatus}</span>}
          {row.incidentBlastRadius && <span><strong>{t('graph.supplyChainSca.detail.blastRadius')}:</strong> {row.incidentBlastRadius}</span>}
          {row.incidentFeedRevised && (
            // The feed revision is what makes a finding interpretable later: a
            // restored Scan Timeline snapshot carries the enrichment it had when
            // it was taken, not today's.
            <span><strong>{t('graph.supplyChainSca.detail.feedRevision')}:</strong> {row.incidentFeedRevised}</span>
          )}
        </div>
        {row.incidentRemediation.length > 0 && (
          <>
            <strong>{t('graph.supplyChainSca.detail.remediation')}</strong>
            <ol style={{ margin: '4px 0 6px 18px' }}>
              {row.incidentRemediation.map((step, i) => <li key={i}>{step}</li>)}
            </ol>
          </>
        )}
        {isHttpUrl(row.incidentUrl) && (
          // isHttpUrl, not a truthiness check: this URL comes from a public feed
          // anyone can publish to, and React renders a `javascript:` href
          // happily. The sync gates it too; this covers rows an earlier sync
          // stored before that gate existed.
          <a href={row.incidentUrl!} target="_blank" rel="noopener noreferrer">
            {t('graph.supplyChainSca.detail.incidentLink')} ↗
          </a>
        )}
        <div style={{ marginTop: 6, opacity: 0.6, fontSize: 11 }}>
          {t('graph.supplyChainSca.detail.incidentData')}: supplychainattack.org
        </div>
      </td>
    </tr>
  )
}

type PkgStatus = 'malicious' | 'vulnerable' | 'suspicious' | 'not analysed' | 'unverdictable' | 'clean'

const STATUS_CLASS: Record<PkgStatus, string> = {
  malicious: rowStyles.sevCritical,
  vulnerable: rowStyles.sevHigh,
  suspicious: rowStyles.sevMedium,
  'not analysed': rowStyles.sevInfo,
  unverdictable: rowStyles.sevInfo,
  clean: rowStyles.sevLow,
}

export function packageStatus(r: Pick<PackageRow, 'maliciousCount' | 'advisoryCount' | 'suspiciousCount' | 'notAnalysedCount' | 'version'>): PkgStatus {
  if (r.maliciousCount > 0) return 'malicious'
  if (r.advisoryCount > 0) return 'vulnerable'
  if (r.suspiciousCount > 0) return 'suspicious'
  if (r.notAnalysedCount > 0) return 'not analysed'
  if (!r.version) return 'unverdictable'
  return 'clean'
}

function StatusChip({ status }: { status: PkgStatus }) {
  const { t } = useI18n()
  const key = status === 'not analysed' ? 'notAnalysed' : status
  return <span className={`${rowStyles.sevBadge} ${STATUS_CLASS[status]}`} title={t(`graph.supplyChainSca.statusTitles.${key}` as MessageKey)}>{t(`graph.supplyChainSca.status.${key}` as MessageKey)}</span>
}

/**
 * Which layer put this package in the graph. Derived rather than stored: the
 * anchor label is the discriminator (L1 repo scans anchor to GithubRepository,
 * L1 uploads to the SbomDocument for the file, L2 to every served BaseURL).
 *
 * harvestSource stays only as a fallback for packages written before uploads
 * were anchored - it is a guess, the anchors are evidence.
 */
export function originOf(r: { repos: string[]; baseUrls: string[]; sboms: string[]; harvestSource: string | null }): string {
  if (r.repos.length > 0) return 'L1 repo'
  if (r.baseUrls.length > 0) return 'L2 live'
  if (r.sboms.length > 0) return 'L1 SBOM'
  if (r.harvestSource === 'osv') return 'L1 SBOM'
  if (r.harvestSource === 'finding') return 'from finding'
  return 'unanchored'
}

function AnchorCell({ row }: { row: { repos: string[]; baseUrls: string[]; sboms: string[] } }) {
  const { t } = useI18n()
  if (row.repos.length > 0) return <ListCell items={row.repos} max={2} />
  if (row.baseUrls.length > 0) return <LinkedListCell items={row.baseUrls} max={2} />
  if (row.sboms.length > 0) return <ListCell items={row.sboms} max={2} />
  return <span className={rowStyles.nullCell}>{t('graph.supplyChainSca.floating')}</span>
}

function VersionCell({ version }: { version: string | null }) {
  const { t } = useI18n()
  if (version) return <Mono>{version}</Mono>
  return (
    <span className={`${rowStyles.listChip}`} title={t('graph.supplyChainSca.noVersionHint')}>
      no version
    </span>
  )
}

export function worstSeverity(list: string[]): Severity {
  let worst: Severity = 'unknown'
  for (const s of list) {
    const n = normalizeSeverity(s)
    if (SEVERITY_RANK[n] < SEVERITY_RANK[worst]) worst = n
  }
  return worst
}

// --------------------------------------------------------------------------

const EXPORT_COLUMNS: Record<SheetKey, { key: string; header: string }[]> = {
  verdicts: [
    NODE_ID_COLUMN,
    { key: 'verdict', header: 'Verdict' },
    { key: 'severity', header: 'Severity' },
    { key: 'advisoryId', header: 'Advisory / Rule' },
    { key: 'aliases', header: 'Aliases' },
    { key: 'name', header: 'Package' },
    { key: 'version', header: 'Version' },
    { key: 'ecosystem', header: 'Ecosystem' },
    { key: 'purl', header: 'purl' },
    { key: 'sourceTool', header: 'Tool' },
    { key: 'confidence', header: 'Confidence' },
    { key: 'softError', header: 'Not Analysed' },
    { key: 'title', header: 'Title' },
    { key: 'detail', header: 'Detail' },
    { key: 'harvestSource', header: 'Harvest Source' },
    { key: 'sourcePath', header: 'Manifest Path' },
    { key: 'baseUrls', header: 'Served By' },
    { key: 'repos', header: 'Repository' },
    { key: 'sboms', header: 'SBOM File' },
    { key: 'firstSeen', header: 'First Seen' },
    { key: 'lastSeen', header: 'Last Seen' },
    // Incident context (B). Declared here so the per-column filter engine and
    // the CSV export both pick them up; without this the columns exist in the
    // UI but cannot be filtered or exported.
    { key: 'incidentId', header: 'Incident' },
    { key: 'incidentStatus', header: 'Incident Status' },
    { key: 'incidentSummary', header: 'Incident Summary' },
    { key: 'incidentBlastRadius', header: 'Blast Radius' },
    { key: 'incidentRemediation', header: 'Remediation' },
    { key: 'incidentUrl', header: 'Incident URL' },
    { key: 'incidentFeedRevised', header: 'Feed Revision' },
    UPDATED_AT_COLUMN,
  ],
  packages: [
    NODE_ID_COLUMN,
    { key: 'name', header: 'Package' },
    { key: 'version', header: 'Version' },
    { key: 'ecosystem', header: 'Ecosystem' },
    { key: 'purl', header: 'purl' },
    { key: 'harvestSource', header: 'Harvest Source' },
    { key: 'sourcePath', header: 'Manifest Path' },
    { key: 'maliciousCount', header: 'Malicious' },
    { key: 'suspiciousCount', header: 'Suspicious' },
    { key: 'notAnalysedCount', header: 'Not Analysed' },
    { key: 'advisoryCount', header: 'Advisories' },
    { key: 'baseUrls', header: 'Served By' },
    { key: 'repos', header: 'Repository' },
    { key: 'sboms', header: 'SBOM File' },
    { key: 'firstSeen', header: 'First Seen' },
    { key: 'lastSeen', header: 'Last Seen' },
    UPDATED_AT_COLUMN,
  ],
  advisories: [
    NODE_ID_COLUMN,
    { key: 'advisoryId', header: 'Advisory' },
    { key: 'severity', header: 'Severity' },
    { key: 'cvss', header: 'CVSS' },
    { key: 'name', header: 'Package' },
    { key: 'version', header: 'Version' },
    { key: 'ecosystem', header: 'Ecosystem' },
    { key: 'purl', header: 'purl' },
    { key: 'title', header: 'Title' },
    { key: 'description', header: 'Description' },
    { key: 'harvestSource', header: 'Harvest Source' },
    { key: 'sourcePath', header: 'Manifest Path' },
    { key: 'baseUrls', header: 'Served By' },
    { key: 'repos', header: 'Repository' },
    { key: 'sboms', header: 'SBOM File' },
    { key: 'firstSeen', header: 'First Seen' },
    UPDATED_AT_COLUMN,
  ],
}

const SCA_COLUMN_KEYS: Record<string, MessageKey> = {
  nodeId: 'graph.nodeId.header', updatedAt: 'graph.secretsTable.columns.updated',
  Verdict: 'graph.supplyChainSca.columns.verdict',
  Severity: 'graph.supplyChainSca.columns.severity',
  'Advisory / Rule': 'graph.supplyChainSca.columns.advisoryRule',
  Aliases: 'graph.supplyChainSca.columns.aliases',
  Package: 'graph.supplyChainSca.columns.package',
  Version: 'graph.supplyChainSca.columns.version',
  Ecosystem: 'graph.supplyChainSca.columns.ecosystem',
  Tool: 'graph.supplyChainSca.columns.tool',
  Confidence: 'graph.supplyChainSca.columns.confidence',
  'Not Analysed': 'graph.supplyChainSca.columns.unchecked',
  Title: 'graph.supplyChainSca.columns.title',
  Detail: 'graph.supplyChainSca.columns.detail',
  'Harvest Source': 'graph.supplyChainSca.columns.harvest',
  'Manifest Path': 'graph.supplyChainSca.columns.manifestPath',
  'Served By': 'graph.supplyChainSca.columns.servedBy',
  Repository: 'graph.supplyChainSca.columns.repository',
  'SBOM File': 'graph.supplyChainSca.columns.sbomFile',
  'First Seen': 'graph.supplyChainSca.columns.firstSeen',
  'Last Seen': 'graph.supplyChainSca.columns.lastSeen',
  Incident: 'graph.supplyChainSca.columns.incident',
  'Incident Status': 'graph.supplyChainSca.columns.incidentStatus',
  'Incident Summary': 'graph.supplyChainSca.columns.incidentSummary',
  'Blast Radius': 'graph.supplyChainSca.columns.blastRadius',
  Remediation: 'graph.supplyChainSca.columns.remediation',
  'Incident URL': 'graph.supplyChainSca.columns.incidentUrl',
  'Feed Revision': 'graph.supplyChainSca.columns.feedRevision',
  Malicious: 'graph.supplyChainSca.status.malicious',
  Suspicious: 'graph.supplyChainSca.status.suspicious',
  Advisories: 'graph.supplyChainSca.columns.advisories',
  Advisory: 'graph.supplyChainSca.columns.advisory',
  Description: 'graph.supplyChainSca.columns.description',
}

const SHEET_LABEL: Record<SheetKey, MessageKey> = {
  verdicts: 'graph.supplyChainSca.tabs.verdicts',
  packages: 'graph.supplyChainSca.tabs.packages',
  advisories: 'graph.supplyChainSca.tabs.advisories',
}

const SHEET_EMPTY: Record<SheetKey, MessageKey> = {
  verdicts: 'graph.supplyChainSca.empty.verdicts',
  packages: 'graph.supplyChainSca.empty.packages',
  advisories: 'graph.supplyChainSca.empty.advisories',
}

interface Props {
  projectId: string | null
  /** Sheet to pre-select, e.g. from `/graph?table=supplyChainSca&sheet=advisories`. */
  initialSheet?: string | null
}

function isSheetKey(v: string | null | undefined): v is SheetKey {
  return v === 'verdicts' || v === 'packages' || v === 'advisories'
}

export const SupplyChainScaTable = memo(function SupplyChainScaTable({ projectId, initialSheet }: Props) {
  const { t } = useI18n()
  const { data, isLoading, error, refetch } = useRedZoneRoute<ScaResponse>('supplyChainSca', projectId)
  const [active, setActive] = useState<SheetKey>(isSheetKey(initialSheet) ? initialSheet : 'verdicts')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  // Per-finding incident detail disclosure (feature B). Keyed by findingId so a
  // re-sort or a filter change does not move the open panel to another row.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const toggleIncident = useCallback((findingId: string) => {
    setExpanded(prev => ({ ...prev, [findingId]: !prev[findingId] }))
  }, [])

  // The three sheets have disjoint row shapes; the shell + text filter work on
  // plain records, and each table body narrows back to its own row type.
  const rows = useMemo(
    () => (data?.sheets?.[active] ?? []) as unknown as Record<string, unknown>[],
    [data, active])
  const searched = useMemo(() => filterRowsByText(rows, search), [rows, search])
  const localizedColumns = useMemo(() => EXPORT_COLUMNS[active].map(column => ({
    ...column, header: SCA_COLUMN_KEYS[column.header] ? t(SCA_COLUMN_KEYS[column.header]) : column.header,
  })), [active, t])
  // The three sheets filter independently: their columns do not overlap, so a
  // verdict filter would be meaningless on the packages sheet.
  const { filteredRows: filtered, filterUi } = useRedZoneFilters({
    rows: searched, columns: localizedColumns, projectId, slug: 'supplyChainSca', sheet: active,
  })
  const { sortedRows, sortDir, toggleSort } = useUpdatedAtSort(filtered)
  const sliced = useMemo(() => sortedRows.slice(0, limit), [sortedRows, limit])

  const selectSheet = useCallback((key: SheetKey) => {
    setActive(key); setSearch(''); setLimit(PAGE_SIZE)
  }, [])

  const exportConfig = useMemo<RedZoneExportConfig | undefined>(() =>
    filtered.length > 0
      ? { rows: sortedRows, sheetName: t(SHEET_LABEL[active]), fileSlug: `supply-chain-sca-${active}`, columns: localizedColumns }
      : undefined,
    [filtered.length, sortedRows, active, t, localizedColumns])

  const originLabel = (row: { repos: string[]; baseUrls: string[]; sboms: string[]; harvestSource: string | null }) => {
    const key = originOf(row)
    const keys: Record<string, MessageKey> = {
      'L1 repo': 'graph.supplyChainSca.origin.l1Repo', 'L2 live': 'graph.supplyChainSca.origin.l2Live',
      'L1 SBOM': 'graph.supplyChainSca.origin.l1Sbom', 'from finding': 'graph.supplyChainSca.origin.fromFinding',
      unanchored: 'graph.supplyChainSca.origin.unanchored',
    }
    return t(keys[key] ?? 'graph.supplyChainSca.origin.unanchored')
  }

  const m = data?.meta
  // The unversioned count is deliberately loud: those packages were inventoried
  // but never verdicted, so a short verdict list next to a big unversioned count
  // means "mostly unchecked", not "mostly clean".
  const meta = m
    ? [
        t('graph.supplyChainSca.meta.packages').replace('{count}', String(m.totalPackages)),
        m.unversioned ? t('graph.supplyChainSca.meta.unversioned').replace('{count}', String(m.unversioned)) : null,
        t('graph.supplyChainSca.meta.malicious').replace('{count}', String(m.malicious)),
        t('graph.supplyChainSca.meta.suspicious').replace('{count}', String(m.suspicious)),
        m.notAnalysed ? t('graph.supplyChainSca.meta.notAnalysed').replace('{count}', String(m.notAnalysed)) : null,
        t('graph.supplyChainSca.meta.advisories').replace('{count}', String(m.advisories)),
        m.byEcosystem?.length ? m.byEcosystem.map(e => `${e.ecosystem} ${e.count}`).join(', ') : null,
        m.truncated?.[active] ? t('graph.supplyChainSca.meta.sheetCapped').replace('{count}', String(rows.length)) : null,
      ].filter(Boolean).join(' · ')
    : undefined

  const counts: Record<SheetKey, number> = {
    verdicts: data?.sheets?.verdicts?.length ?? 0,
    packages: data?.sheets?.packages?.length ?? 0,
    advisories: data?.sheets?.advisories?.length ?? 0,
  }

  return (
    <RedZoneTableShell
      title={t('graph.supplyChainSca.title')}
      meta={meta}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('graph.supplyChainSca.search').replace('{sheet}', t(SHEET_LABEL[active]))}
      exportConfig={exportConfig}
      filterUi={filterUi}
      onRefresh={refetch}
      isLoading={isLoading}
      error={error}
      rowCount={rows.length}
      filteredRowCount={filtered.length}
      emptyLabel={t(SHEET_EMPTY[active])}
      toolbar={(
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '8px 4px' }}>
          {(Object.keys(SHEET_LABEL) as SheetKey[]).map(key => {
            const isActive = key === active
            return (
              <button
                key={key}
                onClick={() => selectSheet(key)}
                style={{
                  fontSize: 12, padding: '4px 10px', borderRadius: 6, cursor: 'pointer',
                  border: '1px solid ' + (isActive ? '#f59e0b' : 'rgba(255,255,255,0.15)'),
                  background: isActive ? 'rgba(245,158,11,0.15)' : 'transparent',
                  color: isActive ? '#f59e0b' : 'inherit', fontWeight: isActive ? 600 : 400,
                }}
              >
                {t(SHEET_LABEL[key])} <span style={{ opacity: 0.6 }}>({counts[key]})</span>
              </button>
            )
          })}
        </div>
      )}
    >
      {active === 'verdicts' ? (
        <table className={rowStyles.table}>
          <thead>
            <tr>
              <NodeIdTh />
              <th>{t('graph.supplyChainSca.columns.verdict')}</th><th>{t('graph.supplyChainSca.columns.severity')}</th><th>{t('graph.supplyChainSca.columns.advisoryRule')}</th><th>{t('graph.supplyChainSca.columns.package')}</th>
              <th>{t('graph.supplyChainSca.columns.version')}</th><th>{t('graph.supplyChainSca.columns.ecosystemShort')}</th><th>{t('graph.supplyChainSca.columns.tool')}</th><th>{t('graph.supplyChainSca.columns.origin')}</th>
              <th>{t('graph.supplyChainSca.columns.anchor')}</th><th>{t('graph.supplyChainSca.columns.title')}</th><th>{t('graph.supplyChainSca.columns.detail')}</th><th>{t('graph.supplyChainSca.columns.incident')}</th>
              <UpdatedAtTh dir={sortDir} onToggle={toggleSort} />
              <th />
            </tr>
          </thead>
          <tbody>
            {(sliced as unknown as VerdictRow[]).map((r, i) => (
              <Fragment key={r.findingId || `${r.purl}-${i}`}>
                <tr>
                  <td><NodeIdCell value={r.nodeId} /></td>
                  <td><VerdictChip row={r} /></td>
                  <td><SeverityBadge severity={normalizeSeverity(r.severity)} /></td>
                  <td>
                    <Mono>{r.advisoryId || '-'}</Mono>
                    {r.aliases.length > 0 && <ListCell items={r.aliases} max={2} />}
                  </td>
                  <td>{r.name ? <Mono>{r.name}</Mono> : <span className={rowStyles.nullCell}>-</span>}</td>
                  <td><VersionCell version={r.version} /></td>
                  <td>{r.ecosystem || '-'}</td>
                  <td>{r.sourceTool || '-'}</td>
                  <td><span className={rowStyles.listChip}>{originLabel(r)}</span></td>
                  <td><AnchorCell row={r} /></td>
                  <td><Truncated text={r.title} max={240} /></td>
                  <td><Truncated text={r.detail} max={240} /></td>
                  <td><IncidentToggle row={r} open={!!expanded[r.findingId]} onToggle={toggleIncident} /></td>
                  <td><UpdatedAtCell value={r.updatedAt} /></td>
                  <td><MuteNodeButton name={r.name || r.purl} graphId={r.nodeId} nodeId={r.findingId} label={t('graph.supplyChainSca.node.maliciousFinding')} /></td>
                </tr>
                {expanded[r.findingId] && <IncidentDetailRow row={r} />}
              </Fragment>
            ))}
          </tbody>
        </table>
      ) : active === 'packages' ? (
        <table className={rowStyles.table}>
          <thead>
            <tr>
              <NodeIdTh />
              <th>{t('graph.supplyChainSca.columns.status')}</th><th>{t('graph.supplyChainSca.columns.package')}</th><th>{t('graph.supplyChainSca.columns.version')}</th><th>{t('graph.supplyChainSca.columns.ecosystemShort')}</th>
              <th>{t('graph.supplyChainSca.columns.harvest')}</th><th>{t('graph.supplyChainSca.columns.origin')}</th><th>{t('graph.supplyChainSca.columns.anchor')}</th>
              <th>{t('graph.supplyChainSca.columns.maliciousShort')}</th><th>{t('graph.supplyChainSca.columns.suspiciousShort')}</th><th>{t('graph.supplyChainSca.columns.unchecked')}</th><th>{t('graph.supplyChainSca.columns.advisories')}</th><th>{t('graph.supplyChainSca.columns.worst')}</th>
              <UpdatedAtTh dir={sortDir} onToggle={toggleSort} />
              <th />
            </tr>
          </thead>
          <tbody>
            {(sliced as unknown as PackageRow[]).map((r, i) => (
              <tr key={r.purl || i}>
                <td><NodeIdCell value={r.nodeId} /></td>
                <td><StatusChip status={packageStatus(r)} /></td>
                <td>{r.name ? <Mono>{r.name}</Mono> : <Truncated text={r.purl} max={200} />}</td>
                <td><VersionCell version={r.version} /></td>
                <td>{r.ecosystem || '-'}</td>
                <td><span className={rowStyles.listChip}>{r.harvestSource || t('graph.supplyChainSca.unknown')}</span></td>
                <td><span className={rowStyles.listChip}>{originOf(r)}</span></td>
                <td><AnchorCell row={r} /></td>
                <td><NumCell value={r.maliciousCount} /></td>
                <td><NumCell value={r.suspiciousCount} /></td>
                <td><NumCell value={r.notAnalysedCount} /></td>
                <td><NumCell value={r.advisoryCount} /></td>
                <td>
                  {r.advisorySeverities.length > 0
                    ? <SeverityBadge severity={worstSeverity(r.advisorySeverities)} />
                    : <span className={rowStyles.nullCell}>-</span>}
                </td>
                <td><UpdatedAtCell value={r.updatedAt} /></td>
                <td><MuteNodeButton name={r.name || r.purl} graphId={r.nodeId} label={t('graph.supplyChainSca.node.package')} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table className={rowStyles.table}>
          <thead>
            <tr>
              <NodeIdTh />
              <th>{t('graph.supplyChainSca.columns.advisory')}</th><th>{t('graph.supplyChainSca.columns.severity')}</th><th>{t('graph.supplyChainSca.columns.cvss')}</th><th>{t('graph.supplyChainSca.columns.package')}</th>
              <th>{t('graph.supplyChainSca.columns.version')}</th><th>{t('graph.supplyChainSca.columns.ecosystemShort')}</th><th>{t('graph.supplyChainSca.columns.origin')}</th><th>{t('graph.supplyChainSca.columns.anchor')}</th>
              <th>{t('graph.supplyChainSca.columns.title')}</th><th>{t('graph.supplyChainSca.columns.description')}</th>
              <UpdatedAtTh dir={sortDir} onToggle={toggleSort} />
              <th />
            </tr>
          </thead>
          <tbody>
            {(sliced as unknown as AdvisoryRow[]).map((r, i) => (
              <tr key={`${r.advisoryId}-${r.purl}-${i}`}>
                <td><NodeIdCell value={r.nodeId} /></td>
                <td><Mono>{r.advisoryId}</Mono></td>
                <td><SeverityBadge severity={normalizeSeverity(r.severity)} /></td>
                <td>{r.cvss ? <Truncated text={r.cvss} max={200} /> : <span className={rowStyles.nullCell}>-</span>}</td>
                <td>{r.name ? <Mono>{r.name}</Mono> : <Truncated text={r.purl} max={200} />}</td>
                <td><VersionCell version={r.version} /></td>
                <td>{r.ecosystem || '-'}</td>
                <td><span className={rowStyles.listChip}>{originOf(r)}</span></td>
                <td><AnchorCell row={r} /></td>
                <td><Truncated text={r.title} max={240} /></td>
                <td><Truncated text={r.description} max={280} /></td>
                <td><UpdatedAtCell value={r.updatedAt} /></td>
                <td><MuteNodeButton name={r.advisoryId} graphId={r.nodeId} nodeId={r.advisoryId} label={t('graph.supplyChainSca.node.vulnerability')} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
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
