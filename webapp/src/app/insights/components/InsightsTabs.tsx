'use client'

import { useRef, type KeyboardEvent } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { Bug, Layers, ListFilter, Network, Route } from 'lucide-react'
import type { View } from '../insightsUrl'
import { fmt } from '../ui/primitives'
import { cx } from '../ui/cx'

export const TABS: { id: View; label: string; icon: typeof Layers }[] = [
  { id: 'overview', label: 'Overview', icon: Layers },
  { id: 'findings', label: 'Findings', icon: ListFilter },
  { id: 'cves', label: 'CVEs & exploits', icon: Bug },
  { id: 'surface', label: 'Attack surface', icon: Network },
  { id: 'chains', label: 'Agent chains', icon: Route },
]

/** The ARIA tabs pattern: one tab stop, arrow keys move and select, Home/End jump. */
export function InsightsTabs({ view, onSelect, total }: { view: View; onSelect: (v: View) => void; total: number | null }) {
  const { t } = useI18n()
  const refs = useRef<Partial<Record<View, HTMLButtonElement | null>>>({})
  const move = (e: KeyboardEvent, i: number) => {
    const n = TABS.length
    const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (to === null) return
    e.preventDefault()
    onSelect(TABS[to].id)
    refs.current[TABS[to].id]?.focus()
  }
  return (
    <div className={cx('tabs')} role="tablist" aria-label={t('insights.views')}>
      {TABS.map((tab, i) => (
        <button key={tab.id} id={`insights-tab-${tab.id}`} ref={el => { refs.current[tab.id] = el }} type="button" role="tab"
          aria-selected={view === tab.id} aria-controls={`insights-panel-${tab.id}`} tabIndex={view === tab.id ? 0 : -1}
          className={cx('tab', view === tab.id && 'on')} onClick={() => onSelect(tab.id)} onKeyDown={e => move(e, i)}>
          <tab.icon size={14} />{t(tab.id === 'overview' ? 'insights.overview' : tab.id === 'findings' ? 'insights.findings' : tab.id === 'cves' ? 'insights.cvesExploits' : tab.id === 'surface' ? 'insights.attackSurface' : 'insights.agentChains')}
          {tab.id === 'findings' && total != null && <span className={cx('badge')}>{fmt(total)}</span>}
        </button>
      ))}
    </div>
  )
}
