'use client'

import { memo, useCallback, useMemo, useState, type ReactNode } from 'react'
import { Loader2, AlertTriangle, Database, Search, Download, RefreshCw, SearchX } from 'lucide-react'
import styles from './RedZoneTableShell.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import { ColumnFilterButton, ActiveFilterChips } from '../ColumnFilterPanel'
import { localizeRedZoneColumnHeader, type RedZoneFilterUi } from './useRedZoneFilters'
import {
  exportRedZoneCsv,
  exportRedZoneJson,
  exportRedZoneMarkdown,
  type RedZoneExportConfig,
} from './exportCsv'

interface RedZoneTableShellProps {
  /** Per-column filtering, from `useRedZoneFilters`. Omit for an unfilterable sheet. */
  filterUi?: RedZoneFilterUi<unknown>
  title: string
  meta?: string
  search: string
  onSearchChange: (value: string) => void
  searchPlaceholder?: string
  /** Provide rows + columns to render CSV/JSON/MD export buttons. */
  exportConfig?: RedZoneExportConfig
  /** Legacy single-button CSV callback (kept for back-compat). */
  onExport?: () => void
  onRefresh?: () => void
  isLoading: boolean
  error: string | null
  rowCount: number
  filteredRowCount: number
  emptyLabel?: string
  noMatchLabel?: string
  /** Always-visible controls (e.g. a sheet/tab selector) shown above the body
   * in every state, so navigation never disappears when a sheet is empty. */
  toolbar?: ReactNode
  children: ReactNode
}

export const RedZoneTableShell = memo(function RedZoneTableShell({
  filterUi,
  title,
  meta,
  search,
  onSearchChange,
  searchPlaceholder,
  exportConfig,
  onExport,
  onRefresh,
  isLoading,
  error,
  rowCount,
  filteredRowCount,
  emptyLabel,
  noMatchLabel,
  toolbar,
  children,
}: RedZoneTableShellProps) {
  const { t } = useI18n()
  const searchLabel = searchPlaceholder ?? t('redzone.search')
  const emptyText = emptyLabel ?? t('redzone.emptyDefault')
  const noMatchText = noMatchLabel ?? t('redzone.noMatch')
  const localizedExportConfig = useMemo(() => exportConfig ? ({
    ...exportConfig,
    sheetName: title,
    columns: exportConfig.columns.map(column => ({
      ...column,
      header: localizeRedZoneColumnHeader(column, t),
    })),
  }) : undefined, [exportConfig, title, t])
  const [exporting, setExporting] = useState<'csv' | 'json' | 'md' | null>(null)
  const runExport = useCallback(
    async (format: 'csv' | 'json' | 'md', fn: () => Promise<void>) => {
      if (exporting) return
      setExporting(format)
      try { await fn() } finally { setExporting(null) }
    },
    [exporting],
  )
  const handleCsv = useCallback(() => {
    if (!localizedExportConfig) return
    runExport('csv', () =>
      exportRedZoneCsv(localizedExportConfig.rows, localizedExportConfig.sheetName, localizedExportConfig.columns, localizedExportConfig.fileSlug),
    )
  }, [localizedExportConfig, runExport])
  const handleJson = useCallback(() => {
    if (!localizedExportConfig) return
    runExport('json', () =>
      exportRedZoneJson(localizedExportConfig.rows, localizedExportConfig.sheetName, localizedExportConfig.columns, localizedExportConfig.fileSlug),
    )
  }, [localizedExportConfig, runExport])
  const handleMd = useCallback(() => {
    if (!localizedExportConfig) return
    runExport('md', () =>
      exportRedZoneMarkdown(localizedExportConfig.rows, localizedExportConfig.sheetName, localizedExportConfig.columns, localizedExportConfig.fileSlug),
    )
  }, [localizedExportConfig, runExport])

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.title}>{title}</span>
          {meta && <span className={styles.meta}>{meta}</span>}
          <span className={styles.rowCount}>
            {filteredRowCount === rowCount ? `${rowCount}` : `${filteredRowCount}/${rowCount}`} {t('redzone.rows')}
          </span>
        </div>
        <div className={styles.headerRight}>
          <div className={styles.searchWrapper}>
            <Search size={12} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder={searchLabel}
              value={search}
              onChange={e => onSearchChange(e.target.value)}
              aria-label={`${t('redzone.search')} ${title}`}
            />
          </div>
          {onRefresh && (
            <button className={styles.iconBtn} onClick={onRefresh} aria-label={t('redzone.refresh')} title={t('redzone.refresh')}>
              <RefreshCw size={12} />
            </button>
          )}
          {exportConfig ? (
            <>
              <button className={styles.exportBtn} onClick={handleCsv} disabled={!!exporting} aria-label={t('redzone.exportCsv')} title={t('redzone.exportCsv')}>
                {exporting === 'csv'
                  ? <Loader2 size={12} className={styles.spinner} />
                  : <Download size={12} />}
                <span>CSV</span>
              </button>
              <button className={styles.exportBtn} onClick={handleJson} disabled={!!exporting} aria-label={t('redzone.exportJson')} title={t('redzone.exportJson')}>
                {exporting === 'json'
                  ? <Loader2 size={12} className={styles.spinner} />
                  : <Download size={12} />}
                <span>JSON</span>
              </button>
              <button className={styles.exportBtn} onClick={handleMd} disabled={!!exporting} aria-label={t('redzone.exportMarkdown')} title={t('redzone.exportMarkdown')}>
                {exporting === 'md'
                  ? <Loader2 size={12} className={styles.spinner} />
                  : <Download size={12} />}
                <span>MD</span>
              </button>
            </>
          ) : onExport ? (
            <button className={styles.exportBtn} onClick={onExport} aria-label={t('redzone.exportCsv')}>
              <Download size={12} />
              <span>CSV</span>
            </button>
          ) : null}

          {filterUi && (
            <ColumnFilterButton
              profiles={filterUi.profiles}
              filters={filterUi.filters}
              kinds={filterUi.kinds}
              rows={filterUi.rows}
              accessor={filterUi.accessor}
              activeCount={filterUi.chips.length}
              onChange={filterUi.onChange}
              onClearColumn={filterUi.onClearColumn}
              onClearAll={filterUi.onClearAll}
              onArm={filterUi.onArm}
              disabled={rowCount === 0}
            />
          )}
        </div>
      </div>

      {filterUi && filterUi.chips.length > 0 && (
        <div className={styles.chipRow}>
          <ActiveFilterChips
            chips={filterUi.chips}
            onRemove={filterUi.onClearColumn}
            onClearAll={filterUi.onClearAll}
          />
        </div>
      )}

      <div className={styles.body}>
        {toolbar}
        {isLoading ? (
          <div className={styles.stateContainer}>
            <Loader2 size={24} className={styles.spinner} />
            <p className={styles.stateText}>{t('redzone.loading')}</p>
          </div>
        ) : error ? (
          <div className={styles.stateContainer}>
            <AlertTriangle size={24} className={styles.errorIcon} />
            <p className={styles.stateText}>{t('redzone.loadFailed')}</p>
            <p className={styles.stateSubtext}>{error}</p>
          </div>
        ) : rowCount === 0 ? (
          <div className={styles.stateContainer}>
            <Database size={24} className={styles.emptyIcon} />
            <p className={styles.stateText}>{emptyText}</p>
          </div>
        ) : filteredRowCount === 0 ? (
          <div className={styles.stateContainer}>
            <SearchX size={24} className={styles.emptyIcon} />
            <p className={styles.stateText}>{noMatchText}</p>
            <p className={styles.stateSubtext}>
              {rowCount} {t('redzone.totalRows')} — {t('redzone.clearSearch')}{filterUi && filterUi.chips.length > 0 ? ` ${t('redzone.orActiveFilters')}` : ''} {t('redzone.toSeeRows')}
            </p>
          </div>
        ) : (
          <div className={styles.tableScroll}>{children}</div>
        )}
      </div>
    </div>
  )
})
