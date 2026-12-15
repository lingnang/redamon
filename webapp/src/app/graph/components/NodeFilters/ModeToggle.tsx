'use client'

import type { NodeFilterMode } from '@/lib/nodeFilters/model'
import styles from './NodeFilters.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface ModeToggleProps {
  mode: NodeFilterMode
  onChange: (mode: NodeFilterMode) => void
  disabled?: boolean
}

export function ModeToggle({ mode, onChange, disabled }: ModeToggleProps) {
  const { t } = useI18n()
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={t('graph.nodeFilters.filterMode')}>
      {(['denylist', 'allowlist'] as const).map(m => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          className={`${styles.segment} ${mode === m ? styles.segmentActive : ''}`}
          onClick={() => mode !== m && onChange(m)}
          disabled={disabled}
        >
          {m === 'denylist' ? t('graph.nodeFilters.denylistMode') : t('graph.nodeFilters.allowlistMode')}
        </button>
      ))}
    </div>
  )
}
