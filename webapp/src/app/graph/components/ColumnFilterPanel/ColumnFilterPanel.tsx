'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Search, X, AlertTriangle } from 'lucide-react'
import {
  emptyFilter,
  facetCountsFor,
  isFilterActive,
  isInvalidRegex,
  type ColumnFilter,
  type ColumnKind,
  type CellAccessor,
  type ColumnProfile,
  type TextMode,
} from '../../utils/columnFilters'
import styles from './ColumnFilterPanel.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface Props<R> {
  profiles: ColumnProfile[]
  filters: Record<string, ColumnFilter>
  kinds: Record<string, ColumnKind>
  /** Rows for the current view, pre-filter. Used for live facet counts. */
  rows: readonly R[]
  /** How a row yields the value for a column id. */
  accessor: CellAccessor<R>
  onChange: (columnId: string, next: ColumnFilter) => void
  onClearColumn: (columnId: string) => void
  onClearAll: () => void
}

/**
 * A range bound from a text input. Blank and unparseable both mean "no bound":
 * a NaN would otherwise be stored, look active in the chip bar, and filter
 * nothing.
 */
function parseBound(raw: string): number | null {
  if (raw.trim() === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

/** How many facet checkboxes to render before the in-card search is the only way in. */
const FACET_VISIBLE = 12

function FacetList({ profile, filter, counts, onChange }: {
  profile: ColumnProfile
  filter: ColumnFilter
  counts: Map<string, number>
  onChange: (next: ColumnFilter) => void
}) {
  const { t } = useI18n()
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)

  // Selected values stay visible even when they fall out of the search or the
  // live counts, otherwise ticking a box can make its own checkbox disappear.
  const options = useMemo(() => {
    const seen = new Set<string>()
    const all = [
      ...filter.selected.map(value => ({ value, count: counts.get(value) ?? 0 })),
      ...profile.facets.map(f => ({ value: f.value, count: counts.get(f.value) ?? 0 })),
    ].filter(o => (seen.has(o.value) ? false : (seen.add(o.value), true)))
    const needle = q.trim().toLowerCase()
    return needle ? all.filter(o => o.value.toLowerCase().includes(needle)) : all
  }, [profile.facets, filter.selected, counts, q])

  const shown = showAll ? options : options.slice(0, FACET_VISIBLE)

  function toggle(value: string) {
    const selected = filter.selected.includes(value)
      ? filter.selected.filter(v => v !== value)
      : [...filter.selected, value]
    onChange({ ...filter, selected })
  }

  return (
    <div className={styles.facetBlock}>
      {profile.facets.length > FACET_VISIBLE && (
        <input
          className={styles.facetSearch}
          placeholder={t('redzone.searchColumnValues').replace('{column}', profile.label)}
          value={q}
          onChange={e => setQ(e.target.value)}
          aria-label={`${t('redzone.searchValuesFor')} ${profile.label}`}
        />
      )}

      {profile.kind === 'list' && (
        <div className={styles.segmented} role="group" aria-label={t('redzone.matchMode')}>
          {(['any', 'all'] as const).map(mode => (
            <button
              key={mode}
              type="button"
              className={filter.listMode === mode ? styles.segActive : styles.seg}
              onClick={() => onChange({ ...filter, listMode: mode })}
            >
              {mode === 'any' ? t('redzone.anyOf') : t('redzone.allOf')}
            </button>
          ))}
        </div>
      )}

      <div className={styles.facetList}>
        {shown.length === 0 && <span className={styles.hint} >{t('redzone.noValuesMatch')}</span>}
        {shown.map(opt => (
          <label key={opt.value} className={styles.facetRow}>
            <input
              type="checkbox"
              checked={filter.selected.includes(opt.value)}
              onChange={() => toggle(opt.value)}
            />
            <span className={styles.facetValue} title={opt.value}>{opt.value}</span>
            <span className={styles.facetCount}>{opt.count}</span>
          </label>
        ))}
      </div>

      {options.length > FACET_VISIBLE && (
        <button type="button" className={styles.linkBtn} onClick={() => setShowAll(s => !s)}>
          {showAll ? t('redzone.showFewer') : `${t('redzone.showAll')} ${options.length}`}
        </button>
      )}
    </div>
  )
}

function ColumnCard({ profile, filter, counts, expanded, onToggleExpand, onChange, onClear }: {
  profile: ColumnProfile
  filter: ColumnFilter
  counts: Map<string, number>
  expanded: boolean
  onToggleExpand: () => void
  onChange: (next: ColumnFilter) => void
  onClear: () => void
}) {
  const { t } = useI18n()
  const kindLabels: Record<ColumnKind, string> = { boolean: t('redzone.yesNo'), number: t('redzone.range'), date: t('redzone.dates'), enum: t('redzone.pick'), list: t('redzone.tags'), text: t('redzone.text') }
  const presenceOptions = [{ value: 'any', label: t('redzone.any') }, { value: 'filled', label: t('redzone.hasValue') }, { value: 'empty', label: t('redzone.empty') }] as const
  const textModes = [{ value: 'contains', label: t('redzone.contains') }, { value: 'equals', label: t('redzone.exactly') }, { value: 'startsWith', label: t('redzone.startsWith') }, { value: 'regex', label: t('redzone.regex') }] as const
  const active = isFilterActive(filter)
  const badRegex = isInvalidRegex(filter)

  return (
    <div className={`${styles.card} ${active ? styles.cardActive : ''}`}>
      {/* Explicit label: the visible children concatenate to "statuspick",
          which is what a screen reader would otherwise announce. */}
      <button
        type="button"
        className={styles.cardHeader}
        onClick={onToggleExpand}
        aria-expanded={expanded}
        aria-label={`${t('redzone.filterBy')} ${profile.label}${active ? `（${t('redzone.active')}）` : ''}`}
      >
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <span className={styles.cardLabel} title={profile.label}>{profile.label}</span>
        <span className={styles.kindBadge}>{kindLabels[profile.kind]}</span>
        {active && <span className={styles.activeDot} aria-label={t('redzone.filterActive')} />}
      </button>

      {expanded && (
        <div className={styles.cardBody}>
          <div className={styles.segmented} role="group" aria-label={t('redzone.presence')}>
            {presenceOptions.map(p => (
              <button
                key={p.value}
                type="button"
                className={filter.presence === p.value ? styles.segActive : styles.seg}
                onClick={() => onChange({ ...filter, presence: p.value })}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* An "Empty" selection makes every other control meaningless, so they
              are hidden rather than left visible and inert. */}
          {filter.presence !== 'empty' && (
            <>
              {(profile.kind === 'enum' || profile.kind === 'list' || profile.kind === 'boolean') && (
                <FacetList profile={profile} filter={filter} counts={counts} onChange={onChange} />
              )}

              {profile.kind === 'number' && (
                <div className={styles.rangeRow}>
                  <input
                    type="number"
                    className={styles.rangeInput}
                    placeholder={profile.min !== null ? `${t('redzone.min')} ${profile.min}` : t('redzone.min')}
                    value={filter.min ?? ''}
                    onChange={e => onChange({ ...filter, min: parseBound(e.target.value) })}
                    aria-label={`${t('redzone.minimum')} ${profile.label}`}
                  />
                  <span className={styles.rangeDash}>{t('redzone.to')}</span>
                  <input
                    type="number"
                    className={styles.rangeInput}
                    placeholder={profile.max !== null ? `${t('redzone.max')} ${profile.max}` : t('redzone.max')}
                    value={filter.max ?? ''}
                    onChange={e => onChange({ ...filter, max: parseBound(e.target.value) })}
                    aria-label={`${t('redzone.maximum')} ${profile.label}`}
                  />
                </div>
              )}

              {profile.kind === 'date' && (
                <div className={styles.rangeRow}>
                  <input
                    type="date"
                    className={styles.rangeInput}
                    value={filter.from}
                    onChange={e => onChange({ ...filter, from: e.target.value })}
                    aria-label={`${profile.label} ${t('redzone.from')}`}
                  />
                  <span className={styles.rangeDash}>{t('redzone.to')}</span>
                  <input
                    type="date"
                    className={styles.rangeInput}
                    value={filter.to}
                    onChange={e => onChange({ ...filter, to: e.target.value })}
                    aria-label={`${profile.label} ${t('redzone.to')}`}
                  />
                </div>
              )}

              {/* Text search is offered for EVERY kind, not just text columns:
                  narrowing a 400-value picker by typing is often faster than
                  hunting for the checkbox. */}
              <div className={styles.textRow}>
                <select
                  className={styles.modeSelect}
                  value={filter.textMode}
                  onChange={e => onChange({ ...filter, textMode: e.target.value as TextMode })}
                  aria-label={`${t('redzone.matchModeFor')} ${profile.label}`}
                >
                  {textModes.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
                <input
                  className={styles.textInput}
                  placeholder={t('redzone.valuePlaceholder')}
                  value={filter.q}
                  onChange={e => onChange({ ...filter, q: e.target.value })}
                  aria-label={`${t('redzone.textFilterFor')} ${profile.label}`}
                />
                <label className={styles.negateLabel} title={t('redzone.invertTextMatch')}>
                  <input
                    type="checkbox"
                    checked={filter.negate}
                    onChange={e => onChange({ ...filter, negate: e.target.checked })}
                  />
                  {t('redzone.not')}
                </label>
              </div>
              {badRegex && (
                <span className={styles.warn}>
                  <AlertTriangle size={11} /> {t('redzone.invalidRegex')}
                </span>
              )}
            </>
          )}

          <div className={styles.cardFooter}>
            <span className={styles.hint}>
              {profile.emptyCount > 0 && `${profile.emptyCount} ${t('redzone.emptyCount')}`}
              {profile.kind === 'text' && profile.distinctCount > 0 && (
                profile.emptyCount > 0
                  ? ` · ${profile.distinctCount} ${t('redzone.distinct')}`
                  : `${profile.distinctCount} ${t('redzone.distinct')}`
              )}
            </span>
            {active && (
              <button type="button" className={styles.linkBtn} onClick={onClear}>{t('redzone.clear')}</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function ColumnFilterPanel<R>({
  profiles, filters, kinds, rows, accessor, onChange, onClearColumn, onClearAll,
}: Props<R>) {
  const { t } = useI18n()
  const [columnQuery, setColumnQuery] = useState('')
  // Only the open card computes live facet counts, so a type with 60 properties
  // does not pay for 60 passes over the rows on every keystroke.
  const [openColumn, setOpenColumn] = useState<string | null>(
    () => profiles.find(p => isFilterActive(filters[p.columnId]))?.columnId ?? profiles[0]?.columnId ?? null,
  )

  const visible = useMemo(() => {
    const needle = columnQuery.trim().toLowerCase()
    if (!needle) return profiles
    return profiles.filter(p => p.label.toLowerCase().includes(needle))
  }, [profiles, columnQuery])

  // A pass over every row: counted at the deferred filters, so a keystroke in a text filter
  // paints before the counts follow.
  const countedFilters = useDeferredValue(filters)
  const openCounts = useMemo(() => {
    if (!openColumn) return new Map<string, number>()
    const profile = profiles.find(p => p.columnId === openColumn)
    if (!profile || (profile.kind !== 'enum' && profile.kind !== 'list' && profile.kind !== 'boolean')) {
      return new Map<string, number>()
    }
    return facetCountsFor(rows, openColumn, countedFilters, kinds, accessor)
  }, [openColumn, profiles, rows, countedFilters, kinds, accessor])

  const activeCount = profiles.filter(p => isFilterActive(filters[p.columnId])).length

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelSearch}>
          <Search size={12} className={styles.panelSearchIcon} />
          <input
            className={styles.panelSearchInput}
            placeholder={t('redzone.findColumn')}
            value={columnQuery}
            onChange={e => setColumnQuery(e.target.value)}
            aria-label={t('redzone.findColumnToFilter')}
          />
        </div>
        <button
          type="button"
          className={styles.linkBtn}
          onClick={onClearAll}
          disabled={activeCount === 0}
        >
          Clear all
        </button>
      </div>

      <div className={styles.cardList}>
        {visible.length === 0 && <span className={styles.hint} >{t('redzone.noColumnMatches')}</span>}
        {visible.map(profile => (
          <ColumnCard
            key={profile.columnId}
            profile={profile}
            filter={filters[profile.columnId] ?? emptyFilter()}
            counts={profile.columnId === openColumn ? openCounts : new Map()}
            expanded={profile.columnId === openColumn}
            onToggleExpand={() => setOpenColumn(c => (c === profile.columnId ? null : profile.columnId))}
            onChange={next => onChange(profile.columnId, next)}
            onClear={() => onClearColumn(profile.columnId)}
          />
        ))}
      </div>
    </div>
  )
}

/** Removable summary chips for whatever is currently narrowing the table. */
export function ActiveFilterChips({ chips, onRemove, onClearAll }: {
  chips: { columnId: string; text: string }[]
  onRemove: (columnId: string) => void
  onClearAll: () => void
}) {
  const { t } = useI18n()
  if (chips.length === 0) return null
  return (
    <div className={styles.chipBar}>
      {chips.map(chip => (
        <span key={chip.columnId} className={styles.chip}>
          <span className={styles.chipText} title={chip.text}>{chip.text}</span>
          <button
            type="button"
            className={styles.chipX}
            onClick={() => onRemove(chip.columnId)}
            aria-label={`${t('redzone.removeFilter')}: ${chip.text}`}
          >
            <X size={10} />
          </button>
        </span>
      ))}
      <button type="button" className={styles.linkBtn} onClick={onClearAll}>{t('redzone.clearAll')}</button>
    </div>
  )
}
