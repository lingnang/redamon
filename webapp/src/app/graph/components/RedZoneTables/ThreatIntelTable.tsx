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
import { ExternalLink } from '@/components/ui'
import { isHttpUrl, resolveLinkable } from '@/lib/url-utils'
import {
  Mono,
  Truncated,
  ListCell,
  NumCell,
  BoolChip,
  filterRowsByText,
} from './formatters'
import rowStyles from './RedZoneTableRow.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

interface ThreatIntelRow {
  nodeId: string | null
  assetType: 'Domain' | 'IP' | string
  asset: string
  vtMaliciousCount: number | null
  vtSuspiciousCount: number | null
  vtReputation: number | null
  vtTags: string[]
  vtLastAnalysisDate: number | null
  vtJarm: string | null
  otxPulseCount: number
  otxUrlCount: number | null
  otxAdversaries: string[]
  otxMalwareFamilies: string[]
  otxTlp: string | null
  otxAttackIds: string[]
  criminalipRiskGrade: string | null
  criminalipAbuseCount: number | null
  criminalipCurrentService: string | null
  criminalipScoreInbound: number | null
  criminalipIsTor: boolean | null
  criminalipIsProxy: boolean | null
  criminalipIsVpn: boolean | null
  criminalipIsDarkweb: boolean | null
  criminalipIsHosting: boolean | null
  criminalipIsScanner: boolean | null
  criminalipCountry: string | null
  subdomains: string[]
  pulseNames: string[]
  pulseAdversaries: string[]
  pulseCount: number
  malwareHashes: string[]
  malwareCount: number
  // Supply-chain incident correlation (A2). Present only on BaseURL rows: the
  // target was observed contacting a third-party host that a published incident
  // names. Distinct from the OTX arms above, where the asset itself is the
  // indicator.
  contactedHost?: string | null
  contactEvidence?: string | null
  incidentId?: string | null
  incidentUrl?: string | null
  incidentStatus?: string | null
  incidentSummary?: string | null
  incidentFeedRevised?: string | null
  incidentVectors?: string[]
  /** Graph `updated_at` of the node this row is built from. */
  updatedAt: unknown
}

const PAGE_SIZE = 100

const GRADE_CLASS: Record<string, string> = {
  A: rowStyles.sevLow,
  B: rowStyles.sevLow,
  C: rowStyles.sevMedium,
  D: rowStyles.sevHigh,
  F: rowStyles.sevCritical,
}

function GradeChip({ grade }: { grade: string | null }) {
  if (!grade) return <span className={rowStyles.nullCell}>-</span>
  const cls = GRADE_CLASS[grade] || rowStyles.sevInfo
  return <span className={`${rowStyles.sevBadge} ${cls}`}>{grade}</span>
}

/** Module-level: the filter profiles are keyed off these, and a fresh array
 *  literal per render would re-profile every row. */
const THREAT_INTEL_COLUMN_KEYS: Record<string, MessageKey> = {
  nodeId: 'graph.nodeId.header', updatedAt: 'graph.secretsTable.columns.updated',
  assetType: 'graph.redZone.threatIntel.header1', asset: 'graph.redZone.threatIntel.header2',
  vtMaliciousCount: 'graph.redZone.threatIntel.header3', vtSuspiciousCount: 'graph.redZone.threatIntel.header3',
  vtReputation: 'graph.redZone.threatIntel.header4', vtTags: 'graph.redZone.threatIntel.header10',
  vtJarm: 'graph.redZone.threatIntel.header3', otxPulseCount: 'graph.redZone.threatIntel.header5',
  otxUrlCount: 'graph.redZone.threatIntel.header5', otxAdversaries: 'graph.redZone.threatIntel.header6',
  otxMalwareFamilies: 'graph.redZone.threatIntel.header7', otxTlp: 'graph.redZone.threatIntel.header10',
  otxAttackIds: 'graph.redZone.threatIntel.header6', criminalipRiskGrade: 'graph.redZone.threatIntel.header8',
  criminalipAbuseCount: 'graph.redZone.threatIntel.header8', criminalipCurrentService: 'graph.redZone.threatIntel.header8',
  criminalipScoreInbound: 'graph.redZone.threatIntel.header8', criminalipIsTor: 'graph.redZone.threatIntel.header9',
  criminalipIsProxy: 'graph.redZone.threatIntel.header9', criminalipIsVpn: 'graph.redZone.threatIntel.header9',
  criminalipIsDarkweb: 'graph.redZone.threatIntel.header9', criminalipCountry: 'graph.redZone.threatIntel.header8',
  subdomains: 'graph.redZone.threatIntel.header2', pulseNames: 'graph.redZone.threatIntel.header5',
  pulseAdversaries: 'graph.redZone.threatIntel.header6', pulseCount: 'graph.redZone.threatIntel.header5',
  malwareHashes: 'graph.redZone.threatIntel.header7', malwareCount: 'graph.redZone.threatIntel.header7',
  contactedHost: 'graph.redZone.threatIntel.header11', contactEvidence: 'graph.redZone.threatIntel.header11',
  incidentId: 'graph.redZone.threatIntel.header11', incidentStatus: 'graph.redZone.threatIntel.header8',
  incidentSummary: 'graph.redZone.threatIntel.header8', incidentVectors: 'graph.redZone.threatIntel.header9',
  incidentUrl: 'graph.redZone.threatIntel.header11', incidentFeedRevised: 'graph.redZone.threatIntel.header8',
}

const COLUMNS: RedZoneFilterColumn[] = [
  NODE_ID_COLUMN,
  { key: 'assetType', header: 'Type' },
  { key: 'asset', header: 'Asset' },
  { key: 'vtMaliciousCount', header: 'VT Malicious' },
  { key: 'vtSuspiciousCount', header: 'VT Suspicious' },
  { key: 'vtReputation', header: 'VT Reputation' },
  { key: 'vtTags', header: 'VT Tags' },
  { key: 'vtJarm', header: 'VT JARM' },
  { key: 'otxPulseCount', header: 'OTX Pulses' },
  { key: 'otxUrlCount', header: 'OTX URLs' },
  { key: 'otxAdversaries', header: 'OTX Adversaries' },
  { key: 'otxMalwareFamilies', header: 'OTX Malware Families' },
  { key: 'otxTlp', header: 'OTX TLP' },
  { key: 'otxAttackIds', header: 'MITRE ATT&CK' },
  { key: 'criminalipRiskGrade', header: 'CriminalIP Grade' },
  { key: 'criminalipAbuseCount', header: 'CriminalIP Abuse' },
  { key: 'criminalipCurrentService', header: 'CriminalIP Service' },
  { key: 'criminalipScoreInbound', header: 'CriminalIP Score Inbound' },
  { key: 'criminalipIsTor', header: 'Is Tor' },
  { key: 'criminalipIsProxy', header: 'Is Proxy' },
  { key: 'criminalipIsVpn', header: 'Is VPN' },
  { key: 'criminalipIsDarkweb', header: 'Is Darkweb' },
  { key: 'criminalipCountry', header: 'Country' },
  { key: 'subdomains', header: 'Subdomains' },
  { key: 'pulseNames', header: 'Pulse Names' },
  { key: 'pulseAdversaries', header: 'Pulse Adversaries' },
  { key: 'pulseCount', header: 'Pulse Count' },
  { key: 'malwareHashes', header: 'Malware Hashes' },
  { key: 'malwareCount', header: 'Malware Count' },
  // Supply-chain incident correlation (A2), BaseURL rows only. Declared here so
  // the per-column filter engine and the CSV export both see them.
  { key: 'contactedHost', header: 'Contacted Host' },
  { key: 'contactEvidence', header: 'Contact Evidence' },
  { key: 'incidentId', header: 'Incident' },
  { key: 'incidentStatus', header: 'Incident Status' },
  { key: 'incidentSummary', header: 'Incident Summary' },
  { key: 'incidentVectors', header: 'Attack Vectors' },
  { key: 'incidentUrl', header: 'Incident URL' },
  { key: 'incidentFeedRevised', header: 'Feed Revision' },
  UPDATED_AT_COLUMN,
]

interface Props { projectId: string | null }

export const ThreatIntelTable = memo(function ThreatIntelTable({ projectId }: Props) {
  const { t } = useI18n()
  const { data, isLoading, error, refetch } = useRedZoneTable<ThreatIntelRow>('threatIntel', projectId)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)

  const rows = useMemo(() => data?.rows ?? [], [data])
  const searched = useMemo(() => filterRowsByText(rows, search), [rows, search])
  const localizedColumns = useMemo(() => COLUMNS.map(column => ({
    ...column, header: THREAT_INTEL_COLUMN_KEYS[column.key] ? t(THREAT_INTEL_COLUMN_KEYS[column.key]) : column.header,
  })), [t])
  const { filteredRows: filtered, filterUi } = useRedZoneFilters({
    rows: searched, columns: localizedColumns, projectId, slug: 'threatIntel',
  })
  const { sortedRows, sortDir, toggleSort } = useUpdatedAtSort(filtered)
  const sliced = useMemo(() => sortedRows.slice(0, limit), [sortedRows, limit])

  const exportConfig = useMemo<RedZoneExportConfig | undefined>(() =>
    rows.length > 0
      ? {
          rows: sortedRows,
          sheetName: t('graph.redZone.threatIntel.title'),
          fileSlug: 'redzone-threat-intel',
          columns: localizedColumns,
        }
      : undefined,
    [sortedRows, rows.length, localizedColumns, t],
  )

  return (
    <RedZoneTableShell
      title={t('graph.redZone.threatIntel.title')}
      meta={rows.length ? t('graph.redZone.threatIntel.meta').replace('{domains}', String(data?.meta?.domainCount ?? 0)).replace('{ips}', String(data?.meta?.ipCount ?? 0)) : undefined}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('graph.redZone.threatIntel.search')}
      exportConfig={exportConfig}
      filterUi={filterUi}
      onRefresh={refetch}
      isLoading={isLoading}
      error={error}
      rowCount={rows.length}
      filteredRowCount={filtered.length}
      emptyLabel={t('graph.redZone.threatIntel.empty')}
    >
      <table className={rowStyles.table}>
        <thead>
          <tr>
            <NodeIdTh />
            <th>{t('graph.redZone.threatIntel.header1')}</th>
            <th>{t('graph.redZone.threatIntel.header2')}</th>
            <th>{t('graph.redZone.threatIntel.header3')}</th>
            <th>{t('graph.redZone.threatIntel.header4')}</th>
            <th>{t('graph.redZone.threatIntel.header5')}</th>
            <th>{t('graph.redZone.threatIntel.header6')}</th>
            <th>{t('graph.redZone.threatIntel.header7')}</th>
            <th>ATT&amp;CK</th>
            <th>{t('graph.redZone.threatIntel.header8')}</th>
            <th>{t('graph.redZone.threatIntel.header9')}</th>
            <th>{t('graph.redZone.threatIntel.header10')}</th>
            <th>{t('graph.redZone.threatIntel.header11')}</th>
            <UpdatedAtTh dir={sortDir} onToggle={toggleSort} />
            <th />
          </tr>
        </thead>
        <tbody>
          {sliced.map((r, i) => (
            <tr key={`${r.assetType}-${r.asset}-${i}`}>
              <td><NodeIdCell value={r.nodeId} /></td>
              <td><span className={rowStyles.listChip}>{r.assetType}</span></td>
              <td><Mono>{(() => {
                const href = resolveLinkable(r.asset)
                return href ? <ExternalLink href={href}>{r.asset}</ExternalLink> : r.asset
              })()}</Mono></td>
              <td><NumCell value={r.vtMaliciousCount} /></td>
              <td>
                {r.vtReputation != null ? (
                  <span className={r.vtReputation < 0 ? rowStyles.sevBadge + ' ' + rowStyles.sevHigh : rowStyles.numCell}>
                    {r.vtReputation}
                  </span>
                ) : <span className={rowStyles.nullCell}>-</span>}
              </td>
              <td><NumCell value={r.otxPulseCount} /></td>
              <td><ListCell items={r.otxAdversaries} max={2} /></td>
              <td><ListCell items={r.otxMalwareFamilies} max={2} /></td>
              <td><ListCell items={r.otxAttackIds} max={3} /></td>
              <td>
                {r.assetType === 'Domain'
                  ? <GradeChip grade={r.criminalipRiskGrade} />
                  : (r.criminalipScoreInbound != null ? <span className={rowStyles.numCell}>{r.criminalipScoreInbound}</span> : <span className={rowStyles.nullCell}>-</span>)}
              </td>
              <td>
                <span className={rowStyles.listCell}>
                  {r.criminalipIsProxy && <span className={rowStyles.listChip}>{t('graph.redZone.threatIntel.proxy')}</span>}
                  {r.criminalipIsTor && <span className={rowStyles.listChip}>{t('graph.redZone.threatIntel.tor')}</span>}
                  {r.criminalipIsVpn && <span className={rowStyles.listChip}>{t('graph.redZone.threatIntel.vpn')}</span>}
                  {r.criminalipIsDarkweb && <span className={rowStyles.listChip}>{t('graph.redZone.threatIntel.darkWeb')}</span>}
                  {!r.criminalipIsProxy && !r.criminalipIsTor && !r.criminalipIsVpn && !r.criminalipIsDarkweb && <span className={rowStyles.nullCell}>-</span>}
                </span>
              </td>
              <td><ListCell items={r.vtTags} max={2} /></td>
              <td>
                {r.contactedHost ? (
                  // The host itself is NOT a node in the graph: it is a third
                  // party the target contacted, carried on the relationship.
                  <span title={r.incidentSummary || undefined}>
                    <Mono>{r.contactedHost}</Mono>
                    {/* isHttpUrl, not truthiness: the URL comes from a public
                        feed and React renders a `javascript:` href happily. */}
                    {isHttpUrl(r.incidentUrl)
                      ? <> <ExternalLink href={r.incidentUrl!}>{r.incidentId || 'incident'}</ExternalLink></>
                      : (r.incidentId ? <> <span className={rowStyles.listChip}>{r.incidentId}</span></> : null)}
                  </span>
                ) : <span className={rowStyles.nullCell}>-</span>}
              </td>
              <td><UpdatedAtCell value={r.updatedAt} /></td>
              <td><MuteNodeButton name={r.asset} graphId={r.nodeId} label={r.assetType} /></td>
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
