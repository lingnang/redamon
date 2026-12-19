'use client'

import { Gauge, History, Loader2 } from 'lucide-react'
import type { ApiUsageController } from './useApiUsageReport'
import { formatDateTime } from './format'
import styles from './ApiUsageReportModal.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface Props {
  controller: ApiUsageController
  /** The page's header-button class, so these sit with Download Template / Import Keys. */
  buttonClassName: string
}

function timeOf(iso: string | null, locale: 'en' | 'zh-CN'): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' })
}

/**
 * "Check API usage" and "Last report". A disabled state keeps the button
 * focusable and hoverable (aria-disabled, not `disabled`) so its reason stays
 * readable in the tooltip.
 */
export function ApiUsageControls({ controller, buttonClassName }: Props) {
  const { t, locale } = useI18n()
  const { meta, running, runStartedAt, startCheck, openReport } = controller
  const keyCount = controller.summary.keys
  const disabledReason = !meta
    ? null
    : !meta.enabled
      ? t('settings.apiUsage.disabledHost')
      : keyCount === 0 && !running
        ? t('settings.apiUsage.noKey')
        : null
  const loading = !meta

  const onCheck = () => {
    if (loading || disabledReason) return
    if (running) openReport()
    else void startCheck()
  }

  const label = running
    ? t('settings.apiUsage.checkingSince').replace('{time}', timeOf(runStartedAt, locale))
    : meta ? t('settings.apiUsage.checkCount').replace('{count}', String(keyCount)).replace('{unit}', keyCount === 1 ? t('settings.apiUsage.key') : t('settings.apiUsage.keys')) : t('settings.apiUsage.check')

  return (
    <>
      <button
        type="button"
        className={`${buttonClassName} ${disabledReason || loading ? styles.controlDisabled : ''}`}
        onClick={onCheck}
        aria-disabled={!!disabledReason || loading}
        title={disabledReason ?? (running
          ? t('settings.apiUsage.running')
          : t('settings.apiUsage.checkAll'))}
      >
        {running ? <Loader2 size={13} className={styles.spin} /> : <Gauge size={13} />}
        {label}
      </button>
      {meta?.report && (
        <button type="button" className={buttonClassName} onClick={openReport} title={t('settings.apiUsage.openReport')}>
          <History size={13} /> {t('settings.apiUsage.lastReport')} · {formatDateTime(meta.report.finishedAt, false, locale)}
        </button>
      )}
    </>
  )
}
