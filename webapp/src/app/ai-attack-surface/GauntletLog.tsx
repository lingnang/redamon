'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useStreamBufferView, type StreamBuffer } from '@/lib/streamBuffer'
import { useI18n } from '@/i18n/I18nProvider'
import type { AiAttackLogLine } from '@/hooks/useAiAttackSurface'
import styles from './page.module.css'

/** Lines added per "Show earlier lines" click. */
const EARLIER_STEP = 1_000

/**
 * The run's log (AAS-1). It renders from the hook's stream buffer, so a line re-renders this list
 * once per frame at most and never the page or the findings table. The buffer keeps the newest
 * 5,000 lines on screen; older ones stay readable through "Show earlier lines".
 */
export const GauntletLog = memo(function GauntletLog({ buffer }: { buffer: StreamBuffer<AiAttackLogLine> }) {
  const { t } = useI18n()
  const { items, earlierCount, droppedCount, loadEarlier } = useStreamBufferView(buffer)
  const [earlierWanted, setEarlierWanted] = useState(0)
  // Read during render, just before the current items[0], so the two never overlap or leave a gap.
  const earlier = useMemo(() => (earlierWanted > 0 ? loadEarlier(earlierWanted) : []), [loadEarlier, earlierWanted])
  const hiddenEarlier = earlierCount - earlier.length

  // Keep the viewport pinned to the bottom as new lines stream in.
  const logsRef = useRef<HTMLPreElement>(null)
  useEffect(() => {
    const el = logsRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [items])

  if (items.length === 0) return null
  // Every line keeps its position since the last clear as its key, so the window sliding at the cap
  // re-renders only the lines that enter it.
  const firstLive = earlierCount + droppedCount
  const firstShown = firstLive - earlier.length
  return (
    <pre className={styles.logs} ref={logsRef}>
      {hiddenEarlier > 0 && (
        <button type="button" className={styles.log_info} onClick={() => setEarlierWanted(n => n + EARLIER_STEP)}>
          {t('graph.logLines.showEarlier').replace('{shown}', String(Math.min(hiddenEarlier, EARLIER_STEP))).replace('{hidden}', String(Math.max(0, hiddenEarlier - EARLIER_STEP)))}
        </button>
      )}
      {hiddenEarlier === 0 && droppedCount > 0 && (
        <div className={styles.log_info}>{t('graph.logLines.earlierDropped').replace('{count}', droppedCount.toLocaleString())}</div>
      )}
      {earlier.map((l, i) => (
        <div key={firstShown + i} className={styles[`log_${l.level}`] || styles.log_info}>{l.log}</div>
      ))}
      {items.map((l, i) => (
        <div key={firstLive + i} className={styles[`log_${l.level}`] || styles.log_info}>{l.log}</div>
      ))}
    </pre>
  )
})
