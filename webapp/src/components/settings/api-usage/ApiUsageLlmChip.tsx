'use client'

import { llmInventoryKey } from '@/lib/apiUsage/inventory'
import { useI18n } from '@/i18n/I18nProvider'
import type { ApiUsageReportV1, KeyResult } from '@/lib/apiUsage/types'
import { errorText, formatAmount, formatRelative, meterFigure, notCheckedText } from './format'
import styles from './ApiUsageReportModal.module.css'

function chipText(r: KeyResult, t: ReturnType<typeof useI18n>['t']): { text: string; tone: string } {
  if (r.outcome === 'usage') {
    const m = r.meters.find(x => x.primary) ?? r.meters[0]
    if (!m) return { text: t('settings.apiUsageKeyValid'), tone: 'var(--status-success-text)' }
    const text = m.window === 'balance' && m.remaining != null ? `${t('settings.apiUsageBalance')} ${formatAmount(m.remaining, m.unit)}` : meterFigure(m, t)
    const tone = r.health === 'exhausted' ? 'var(--status-error-text)' : r.health === 'low' ? 'var(--status-warning-text)' : 'var(--status-success-text)'
    return { text, tone }
  }
  if (r.outcome === 'valid_no_usage') return { text: t('settings.apiUsageKeyValid'), tone: 'var(--status-success-text)' }
  if (r.outcome === 'error') return { text: errorText(r.error?.kind, t).title, tone: 'var(--status-error-text)' }
  return { text: notCheckedText(r.notCheckedReason, t), tone: 'var(--text-secondary)' }
}

/**
 * The last report's verdict on one LLM provider row: "Balance $12.40 · 2 hours ago".
 * `hint` is the row's current inventory hint (llmInventoryHint): once the key,
 * region or base URL changed, the verdict was about another credential.
 */
export function ApiUsageLlmChip({ report, providerId, hint }: {
  report: ApiUsageReportV1 | null | undefined
  providerId: string
  hint: string
}) {
  const { t, locale } = useI18n()
  const field = llmInventoryKey(providerId)
  const r = report?.results?.find(x => x.field === field)
  if (!r || !report) return null
  const checkedHint = report.inventory?.[field]?.hint
  if (checkedHint !== undefined && checkedHint !== hint) {
    return (
      <span className={styles.llmChip} style={{ color: 'var(--text-secondary)' }} title={t('settings.apiUsageKeyChangedSinceCheck')}>
        {t('settings.apiUsageKeyChangedSinceCheck')}
      </span>
    )
  }
  const { text, tone } = chipText(r, t)
  return (
    <span className={styles.llmChip} style={{ color: tone }} title={t('settings.apiUsageFromLastReport')}>
      {text} · {formatRelative(report.finishedAt, Date.now(), locale)}
    </span>
  )
}
