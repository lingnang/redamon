'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { tableFilterScope } from '@/hooks/useUserPreferences'
import { useI18n } from '@/i18n/I18nProvider'
import { messages, type MessageKey } from '@/i18n/messages'
import { useColumnFilterState } from '../../hooks/useColumnFilterState'
import {
  describeFilter,
  isFilterActive,
  matchesFilter,
  profileColumn,
  regexFor,
  type CellAccessor,
  type ColumnKind,
  type ColumnProfile,
  type ColumnFilter,
} from '../../utils/columnFilters'

/** A column a Red Zone sheet can be filtered on. Same shape as its export columns. */
export interface RedZoneFilterColumn {
  key: string
  header: string
}

// Reuse table-specific headers first, then shared labels and generic Red Zone column labels.
// Exact English-label matching covers extra filterable fields without duplicating per-table maps.
const REDZONE_HEADER_KEYS = new Map<string, MessageKey>()
for (const [key, value] of Object.entries(messages.en)) {
  if (key.startsWith('graph.redZone.') && /\.header\d+$/.test(key) && !REDZONE_HEADER_KEYS.has(value)) {
    REDZONE_HEADER_KEYS.set(value, key as MessageKey)
  }
}
for (const [key, value] of Object.entries(messages.en)) {
  if ((key.startsWith('graph.redZone.common.')
    || key.startsWith('graph.secretsTable.columns.')
    || key.startsWith('graph.aiTables.columns.'))
    && !REDZONE_HEADER_KEYS.has(value)) {
    REDZONE_HEADER_KEYS.set(value, key as MessageKey)
  }
}
for (const [key, value] of Object.entries(messages.en)) {
  if (key.startsWith('graph.redZone.columns.') && !REDZONE_HEADER_KEYS.has(value)) {
    REDZONE_HEADER_KEYS.set(value, key as MessageKey)
  }
}

export function localizeRedZoneColumnHeader(column: RedZoneFilterColumn, t: (key: MessageKey) => string): string {
  const key: MessageKey | undefined = column.key === 'nodeId'
    ? 'graph.nodeId.header'
    : column.key === 'updatedAt'
      ? 'graph.secretsTable.columns.updated'
      : REDZONE_HEADER_KEYS.get(column.header)
  return key ? t(key) : column.header
}

/** Everything `RedZoneTableShell` needs to render the filter UI. */
export interface RedZoneFilterUi<T> {
  profiles: ColumnProfile[]
  filters: Record<string, ColumnFilter>
  kinds: Record<string, ColumnKind>
  rows: readonly T[]
  // Method syntax on purpose: it lets the shell take any sheet's filter UI as
  // RedZoneFilterUi<unknown>, and the shell only ever applies it to `rows`.
  accessor(row: T, columnId: string): unknown
  chips: { columnId: string; text: string }[]
  onChange: (columnId: string, next: ColumnFilter) => void
  onClearColumn: (columnId: string) => void
  onClearAll: () => void
  /** Called when the panel is first opened, to pay for column inference lazily. */
  onArm: () => void
}

interface Options<T> {
  /** Rows AFTER the free-text search, so facet counts match what is on screen. */
  rows: readonly T[]
  /**
   * Declare these as a module constant. A fresh array literal per render is
   * fine for correctness (the memos key on the column keys, not the identity)
   * but re-profiles every row on every render.
   */
  columns: readonly RedZoneFilterColumn[]
  projectId: string | null
  /** The table's API slug - `takeover`, `secrets`, ... */
  slug: string
  /** For sheeted tables (AI Risk, DNS/Email): each sheet filters separately. */
  sheet?: string | null
  /**
   * Override how a row yields a column's value. Defaults to a plain property
   * read, which is right for every Red Zone sheet; JS Recon needs it because
   * some of its columns are dotted paths (`validation.status`).
   */
  accessor?: CellAccessor<T>
}

/**
 * Per-column filtering for a Red Zone sheet.
 *
 * Red Zone rows are already plain `{ column: value }` records, so the whole
 * schema-free engine the Node Inspector uses applies unchanged - only the
 * accessor differs. What this adds on top is the sheet's scope (so filters are
 * remembered per project and per sheet) and the row pass itself.
 */
export function useRedZoneFilters<T extends object>({
  rows, columns, projectId, slug, sheet = null, accessor: accessorOverride,
}: Options<T>) {
  const { t } = useI18n()
  const scope = tableFilterScope(`redzone:${slug}`, sheet)
  const { filters, setColumnFilter, clearColumnFilter, clearAllFilters, pruneUnknown } =
    useColumnFilterState(projectId, scope)
  const localizedColumns = useMemo(
    () => columns.map(column => ({ ...column, header: localizeRedZoneColumnHeader(column, t) })),
    [columns, t],
  )

  const defaultAccessor = useCallback<CellAccessor<T>>(
    (row, columnId) => (row as Record<string, unknown>)[columnId],
    []
  )
  const accessor = accessorOverride ?? defaultAccessor

  // Column sets are static per sheet in practice; keying on the ids keeps an
  // inline `columns={[...]}` literal from re-profiling every row each render.
  const columnKey = columns.map(c => `${c.key}\u0000${c.header}`).join('\u0001')

  /**
   * Inference walks every row for every column, so it waits until the user
   * opens the panel - or until a saved filter is restored, which needs the
   * profiles anyway to render its chip and resolve its column kind.
   */
  const [panelOpened, setPanelOpened] = useState(false)
  const armed = panelOpened || Object.keys(filters).length > 0

  const profiles = useMemo(
    () => (armed ? localizedColumns.map(c => profileColumn(c.key, c.header, rows, accessor)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [armed, columnKey, rows, accessor, t]
  )

  const kinds = useMemo(() => {
    const m: Record<string, ColumnKind> = {}
    for (const p of profiles) m[p.columnId] = p.kind
    return m
  }, [profiles])

  useEffect(() => {
    pruneUnknown(localizedColumns.map(c => c.key))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnKey, pruneUnknown])

  const filteredRows = useMemo(() => {
    const active = Object.entries(filters).filter(([, f]) => isFilterActive(f))
    if (active.length === 0) return rows
    // Regexes compile once per filter, never inside the row loop.
    const compiled = active.map(([id, f]) => [id, f, regexFor(f)] as const)
    return rows.filter(row =>
      compiled.every(([id, f, rx]) => matchesFilter(accessor(row, id), f, kinds[id] ?? 'text', rx))
    )
  }, [rows, filters, kinds, accessor])

  const chips = useMemo(
    () =>
      profiles
        .filter(p => isFilterActive(filters[p.columnId]))
        .map(p => ({ columnId: p.columnId, text: describeFilter(p.label, filters[p.columnId]) })),
    [profiles, filters]
  )

  const filterUi: RedZoneFilterUi<T> = {
    profiles, filters, kinds, rows, accessor, chips,
    onChange: setColumnFilter,
    onClearColumn: clearColumnFilter,
    onClearAll: clearAllFilters,
    onArm: () => setPanelOpened(true),
  }

  return { filteredRows, filterUi, activeFilterCount: chips.length }
}
