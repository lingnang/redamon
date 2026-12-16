'use client'

import styles from './NodeFilters.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface ArmedStatusProps {
  armed: boolean
  rules: number
  kinds: number
  mode: string
  onTurnOff: () => void
  busy?: boolean
}

/** Whether new scans apply the saved rules, and the one-click way to stop that. */
export function ArmedStatus({ armed, rules, kinds, mode, onTurnOff, busy }: ArmedStatusProps) {
  const { t } = useI18n()
  if (!armed) {
    return <span className={styles.notArmed}>{t('graph.nodeFilters.notApplied')}</span>
  }
  return (
    <>
      <span className={styles.armed} title={t('graph.nodeFilters.armedHint')}>
        <span className={styles.armedDot} aria-hidden="true" />
        {t('graph.nodeFilters.activeOnScans')
          .replace('{rules}', String(rules))
          .replace('{ruleWord}', t(rules === 1 ? 'graph.nodeFilters.ruleUnit' : 'graph.nodeFilters.rulesUnit'))
          .replace('{kinds}', String(kinds))
          .replace('{kindWord}', t(kinds === 1 ? 'graph.nodeFilters.kindUnit' : 'graph.nodeFilters.kindsUnit'))
          .replace('{mode}', mode === 'denylist' ? t('graph.nodeFilters.denylistShort') : t('graph.nodeFilters.allowlistShort'))}
      </span>
      <button type="button" className={styles.button} onClick={onTurnOff} disabled={busy}>
        Turn off
      </button>
    </>
  )
}
