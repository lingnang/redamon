'use client'

import type { IngestionReport as Report } from '@/lib/tradecraft/agentContract'
import type { MessageKey } from '@/i18n/messages'
import css from './mapView.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const SKIP_WORDS: ReadonlyArray<[keyof Report['skipped'], MessageKey]> = [
  ['excluded', 'settings.reportSkip.excluded'], ['outOfScope', 'settings.reportSkip.outOfScope'], ['tooLittleText', 'settings.reportSkip.tooLittleText'],
  ['robots', 'settings.reportSkip.robots'], ['outsideFocus', 'settings.reportSkip.outsideFocus'],
]

/** The crawl's stop codes in words; Auto's own line ("auto: robots (21 pages)") is already words. */
const STOP_WORDS: Readonly<Record<string, MessageKey>> = {
  max_pages: 'settings.reportStop.maxPages', max_llm_calls: 'settings.reportStop.maxCalls', time_budget: 'settings.reportStop.timeBudget',
  max_map_entries: 'settings.reportStop.maxEntries', frontier_empty: 'settings.reportStop.frontierEmpty', no_llm: 'settings.reportStop.noModel',
  llm_stop: 'settings.reportStop.modelStop', llm_error: 'settings.reportStop.modelError', llm_parse_error: 'settings.reportStop.modelParseError',
  cancelled: 'settings.reportStop.cancelled', sitemap: 'settings.reportStop.sitemap',
}

const READINESS_WORDS: ReadonlyArray<[string, MessageKey]> = [
  ['realTitlesPct', 'settings.reportReadiness.realTitles'], ['headingsPct', 'settings.reportReadiness.headings'], ['descriptionPct', 'settings.reportReadiness.descriptions'], ['taggedPct', 'settings.reportReadiness.tagged'],
]

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const n = (v: number, locale = 'en') => v.toLocaleString(locale)

export function stopText(code: string, t?: (key: MessageKey) => string): string {
  const word = STOP_WORDS[code]
  return word ? `${t ? t(word) : word} (${code})` : code
}

function bytesText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/**
 * The report in one line: the accordion row's "40 visited, 31 kept, 9 LLM calls, 61 s, stopped: …";
 * `short`, the card's "40 visited, 31 kept, stopped: …", its calls and time one click away.
 */
export function reportSummary(report: Partial<Report>, short = false, t?: (key: MessageKey) => string, locale = 'en'): string {
  const parts = [
    t ? t('settings.reportSummary.visited').replace('{count}', n(num(report.visited) ?? 0, locale)) : `${n(num(report.visited) ?? 0, locale)} visited`,
    t ? t('settings.reportSummary.kept').replace('{count}', n(num(report.kept) ?? 0, locale)) : `${n(num(report.kept) ?? 0, locale)} kept`,
  ]
  const calls = num(report.llmCalls)
  if (calls !== null && !short) parts.push(t ? t('settings.reportSummary.calls').replace('{count}', n(calls, locale)) : `${n(calls, locale)} LLM calls`)
  const secs = num(report.durationSec)
  if (secs !== null && !short) parts.push(t ? t('settings.reportSummary.seconds').replace('{count}', String(Math.round(secs))) : `${Math.round(secs)} s`)
  return `${parts.join(', ')}${report.stopReason ? `, ${t ? t('settings.reportSummary.stopped').replace('{reason}', stopText(report.stopReason, t)) : `stopped: ${report.stopReason}`}` : ''}`
}

/** What the focus did (§6.14 "Transparency"): "focus kept 120 of 4,800 pages". */
export function focusText(focus: Report['focus'] | undefined, t?: (key: MessageKey) => string, locale = 'en'): string {
  if (!focus || Object.keys(focus).length === 0) return ''
  const mode = focus.mode === 'tag_only' || focus.mode === 'tagOnly' ? (t ? t('settings.reportFocus.tagOnly') : 'Tag only') : focus.mode === 'focused' ? (t ? t('settings.reportFocus.focused') : 'Focused') : String(focus.mode ?? '')
  const kept = num(focus.kept)
  const dropped = num(focus.dropped)
  if (kept === null || dropped === null) return mode ? (t ? t('settings.reportFocus.nothingDropped').replace('{mode}', mode) : `${mode}: nothing dropped`) : ''
  const maybe = num(focus.maybe) ?? 0
  return t ? t('settings.reportFocus.summary').replace('{mode}', mode).replace('{kept}', n(kept, locale)).replace('{total}', n(kept + dropped, locale)).replace('{maybe}', maybe ? t('settings.reportFocus.maybeSuffix').replace('{count}', n(maybe, locale)) : '') : `${mode}: focus kept ${n(kept)} of ${n(kept + dropped)} pages${maybe ? `, ${n(maybe)} of them as maybe` : ''}`
}

/** Q4's readiness line, with the fix the agent suggests when a share is low. */
export function readinessText(readiness: Report['readiness'] | undefined, t?: (key: MessageKey) => string): { line: string; suggestion: string } {
  if (!readiness) return { line: '', suggestion: '' }
  const line = READINESS_WORDS.filter(([k]) => num(readiness[k]) !== null).map(([k, key]) => `${readiness[k]}% ${t ? t(key) : key}`).join(', ')
  const suggestion = readiness.suggestStored
    ? (t ? t('settings.reportReadiness.suggestStored') : 'Few pages have headings or a description: Stored mode keeps a copy that gives every page both.')
    : readiness.suggestContentChecks
      ? (t ? t('settings.reportReadiness.suggestContentChecks') : 'Few pages have a description: a focus with content checks writes one for each page it checks.')
      : ''
  return { line, suggestion }
}

/**
 * The full ingestion report (§3.3): the one-line summary, opening to every count the agent wrote:
 * pages visited and kept, skipped by reason, the stop reason, model calls, duration, what was
 * stored and what was not, the focus counts, readiness and errors by code. Counts and codes only:
 * the report never holds a URL or page text.
 */
export function IngestionReport({ report, testId, short = false }: { report: Partial<Report>; testId?: string; short?: boolean }) {
  const { t, locale } = useI18n()
  const skipped = report.skipped
  const skips = skipped ? SKIP_WORDS.filter(([k]) => (num(skipped[k]) ?? 0) > 0).map(([k, key]) => `${n(skipped[k], locale)} ${t(key)}`) : []
  const stored = report.stored
  const focus = focusText(report.focus, t, locale)
  const ready = readinessText(report.readiness, t)
  const errors = report.errors ?? []
  return (
    <details className={css.report}>
      <summary data-testid={testId}>{reportSummary(report, short, t, locale)}</summary>
      <dl className={css.reportList} data-testid="tc-report-full">
        <dt>{t('settings.reportPagesVisited')}</dt><dd>{n(num(report.visited) ?? 0, locale)}</dd>
        <dt>{t('settings.reportPagesKept')}</dt><dd>{n(num(report.kept) ?? 0, locale)}</dd>
        <dt>{t('settings.reportSkipped')}</dt><dd>{skips.length ? skips.join(', ') : t('settings.reportNone')}</dd>
        <dt>{t('settings.reportStopReason')}</dt><dd>{report.stopReason ? stopText(report.stopReason, t) : t('settings.reportNone')}</dd>
        <dt>{t('settings.reportModelCalls')}</dt><dd>{n(num(report.llmCalls) ?? 0, locale)}</dd>
        <dt>{t('settings.reportDuration')}</dt><dd>{t('settings.reportSummary.seconds').replace('{count}', String(Math.round(num(report.durationSec) ?? 0)))}</dd>
        <dt>{t('settings.reportStoredCopy')}</dt>
        <dd>
          {stored && (num(stored.pages) ?? 0) > 0 ? `${n(stored.pages, locale)} ${t('settings.reportPages')}, ${bytesText(num(stored.bytes) ?? 0)}` : t('settings.reportNoPageStored')}
          {stored && (num(stored.notStoredQuota) ?? 0) > 0 ? `; ${n(stored.notStoredQuota, locale)} ${t('settings.reportNotStoredQuota')}` : ''}
          {stored && (num(stored.notStoredSize) ?? 0) > 0 ? `; ${n(stored.notStoredSize, locale)} ${t('settings.reportNotStoredLarge')}` : ''}
        </dd>
        {focus && <><dt>{t('settings.reportFocus')}</dt><dd>{focus}</dd></>}
        {ready.line && <><dt>{t('settings.reportReadiness')}</dt><dd>{ready.line}{ready.suggestion && <span className={css.hint}> {ready.suggestion}</span>}</dd></>}
        {errors.length > 0 && <><dt>{t('settings.reportErrors')}</dt><dd>{errors.map(e => `${e.code} × ${n(e.count)}`).join(', ')}</dd></>}
      </dl>
    </details>
  )
}
