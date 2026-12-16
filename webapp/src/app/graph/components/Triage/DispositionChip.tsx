'use client'

/**
 * A finding's disposition, in the words lib/triage/disposition.ts gives every
 * surface: a chip on the board's rows, a line in the detail panel and the node
 * drawer. Neither renders anything for props it could not read, so an
 * unreadable finding never shows up as "Reportable".
 */

import type { MessageKey } from '@/i18n/messages'
import { CircleCheck, CircleHelp, CircleMinus, Info, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import {
  BLOCKER_NOT_TRIAGED, type Disposition, type DispositionResult,
} from '@/lib/triage/disposition'
import styles from './DispositionChip.module.css'

const ICONS: Record<Disposition, LucideIcon> = {
  reportable: CircleCheck,
  candidate: CircleHelp,
  info: Info,
  excluded: CircleMinus,
}

function labelFor(value: Disposition, t: (key: MessageKey) => string): string {
  switch (value) {
    case 'reportable': return t('triage.table.disposition.reportable')
    case 'candidate': return t('triage.table.disposition.candidate')
    case 'info': return t('triage.table.disposition.info')
    case 'excluded': return t('triage.table.disposition.excluded')
  }
}

function meaningFor(value: Disposition, t: (key: MessageKey) => string): string {
  switch (value) {
    case 'reportable': return t('triage.disposition.meaning.reportable')
    case 'candidate': return t('triage.disposition.meaning.candidate')
    case 'info': return t('triage.disposition.meaning.info')
    case 'excluded': return t('triage.disposition.meaning.excluded')
  }
}

function tooltip(r: DispositionResult, t: (key: MessageKey) => string): string {
  const label = labelFor(r.disposition, t)
  if (r.disposition !== 'candidate' || !r.blocker) return `${label}: ${meaningFor(r.disposition, t)}`
  return `${label}${candidateBlocker(r.blocker, t)}`
}

function candidateBlocker(blocker: string, t: (key: MessageKey) => string): string {
  if (blocker === BLOCKER_NOT_TRIAGED) return t('triage.disposition.notTriagedYet')
  return t('triage.disposition.blockedBy').replace('{blocker}', blocker)
}

export function DispositionChip({ result }: { result: DispositionResult | null }) {
  const { t } = useI18n()
  if (!result) return null
  const Icon = ICONS[result.disposition]
  const title = tooltip(result, t)
  return (
    <span
      className={`${styles.dispositionChip} ${styles[`disposition_${result.disposition}`] ?? ''}`}
      data-disposition={result.disposition}
      title={title}
      aria-label={title}
    >
      <Icon size={12} aria-hidden="true" />
      <span className={styles.dispositionText}>{labelFor(result.disposition, t)}</span>
    </span>
  )
}

export function DispositionLine({ result, className }: { result: DispositionResult | null; className?: string }) {
  const { t } = useI18n()
  if (!result) return null
  return (
    <p className={className} data-testid="disposition-line" data-disposition={result.disposition}>
      {t('triage.table.disposition')}: {labelFor(result.disposition, t)}{result.disposition === 'candidate' && result.blocker ? candidateBlocker(result.blocker, t) : ''}
    </p>
  )
}
