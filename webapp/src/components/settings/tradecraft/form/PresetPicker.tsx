'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { ALPHABETICAL_PRESETS, FEATURED_PRESETS, type TradecraftPreset } from '@/lib/tradecraft/presets'
import css from './form.module.css'
import { useI18n } from '@/i18n/I18nProvider'

function matches(p: TradecraftPreset, q: string): boolean {
  return [p.name, p.url, p.description, p.type].some(s => s.toLowerCase().includes(q))
}

/** Quick add (§6.12): the Featured group first, then every preset by name; search covers both. */
export function PresetPicker({ onPick }: { onPick: (preset: TradecraftPreset) => void }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const q = query.trim().toLowerCase()
  const featured = useMemo(() => FEATURED_PRESETS.filter(p => !q || matches(p, q)), [q])
  const rest = useMemo(() => ALPHABETICAL_PRESETS.filter(p => !q || matches(p, q)), [q])
  const shown = open || q.length > 0
  const pick = (p: TradecraftPreset) => {
    onPick(p)
    setQuery('')
    setOpen(false)
  }
  const item = (p: TradecraftPreset) => (
    <button key={p.key} type="button" className={css.presetItem} onClick={() => pick(p)}>
      <span>{p.name}</span>
      <span className={css.presetDesc}>{p.description}</span>
    </button>
  )
  return (
    <div className={css.stack}>
      <span className="formLabel">{t('settings.quickAddTradecraft')}</span>
      <div className={css.inputRow}>
        <div className="inputWithIcon">
          <Search size={13} className="inputIcon" aria-hidden="true" />
          <input
            className="textInput" aria-label={t('settings.quickAddTradecraft')} placeholder={t('settings.searchPresets')} value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        <button type="button" className="secondaryButton" aria-expanded={shown} onClick={() => setOpen(o => !o)}>
          {shown ? t('settings.hidePresets') : t('settings.browsePresets').replace('{count}', String(FEATURED_PRESETS.length + ALPHABETICAL_PRESETS.length))}
        </button>
      </div>
      {shown && (
        <div className={css.presetList} role="listbox" aria-label={t('settings.presets')}>
          {featured.length > 0 && <div className={css.presetGroup}>{t('settings.featured')}</div>}
          {featured.map(item)}
          {rest.length > 0 && <div className={css.presetGroup}>{t('settings.allPresets')}</div>}
          {rest.map(item)}
          {featured.length + rest.length === 0 && <div className={css.presetEmpty}>{t('settings.noPresetMatches')}</div>}
        </div>
      )}
    </div>
  )
}
