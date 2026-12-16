'use client'

import { memo, useMemo } from 'react'
import { Check, CircleDashed, History, X } from 'lucide-react'
import { DiffLine } from '../DiffViewer/DiffLine'
import { FileHeader } from '../DiffViewer/FileHeader'
import {
  fileChangesOf,
  type FileChangeBlock,
  type FileChangeBlockStatus,
  type Remediation,
} from '@/lib/cypherfix-types'
import styles from './RemediationDetail.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface ReviewHistorySectionProps {
  remediation: Remediation
}

/** `pending` reads "Not reviewed": the run ended before anyone decided, or approval was off. */
const STATUS_LABELS: Record<FileChangeBlockStatus, 'cypherfix.accepted' | 'cypherfix.rejected' | 'cypherfix.notReviewed'> = {
  accepted: 'cypherfix.accepted',
  rejected: 'cypherfix.rejected',
  pending: 'cypherfix.notReviewed',
}

const STATUS_CLASSES: Record<FileChangeBlockStatus, string> = {
  accepted: styles.historyAccepted,
  rejected: styles.historyRejected,
  pending: styles.historyPending,
}

function StatusIcon({ status }: { status: FileChangeBlockStatus }) {
  if (status === 'accepted') return <Check size={12} />
  if (status === 'rejected') return <X size={12} />
  return <CircleDashed size={12} />
}

function codeLines(code: string): string[] {
  return code === '' ? [] : code.split('\n')
}

const HistoryBlock = memo(function HistoryBlock({ block }: { block: FileChangeBlock }) {
  const { t } = useI18n()
  const first = block.startLine ?? 1
  const range = block.startLine !== undefined
    ? t('cypherfix.diffLines').replace('{start}', String(block.startLine)).replace('{end}', String(block.endLine ?? block.startLine))
    : null
  return (
    <div className={styles.historyBlock}>
      <div className={styles.historyBlockBar}>
        <span className={`${styles.historyStatus} ${STATUS_CLASSES[block.status]}`}>
          <StatusIcon status={block.status} />
          {t(STATUS_LABELS[block.status])}
        </span>
        {range && <span className={styles.historyLines}>{range}</span>}
        {block.description && <span className={styles.historyDescription}>{block.description}</span>}
      </div>
      <div className={styles.historyDiff}>
        {codeLines(block.oldCode).map((line, i) => (
          <DiffLine key={`old-${i}`} lineNumber={first + i} content={line} type="deletion" />
        ))}
        {codeLines(block.newCode).map((line, i) => (
          <DiffLine key={`new-${i}`} lineNumber={first + i} content={line} type="addition" />
        ))}
      </div>
    </div>
  )
})

/**
 * What the last CodeFix run proposed and what became of each block, read-only.
 * Written on every ending of a run (CypherFix bug 8), so it survives a reload.
 */
export const ReviewHistorySection = memo(function ReviewHistorySection({ remediation }: ReviewHistorySectionProps) {
  const { t } = useI18n()
  const files = useMemo(() => fileChangesOf(remediation.fileChanges), [remediation.fileChanges])
  if (files.length === 0) return null

  const blocks = files.flatMap((file) => file.blocks)
  const omitted = files.reduce((sum, file) => sum + (file.omittedBlocks ?? 0), 0)
  const proposed = blocks.length + omitted
  const count = (status: FileChangeBlockStatus) => blocks.filter((b) => b.status === status).length

  return (
    <div className={styles.section}>
      <h4 className={styles.sectionTitle}>
        <History size={14} />
        {t('cypherfix.reviewHistory')}
      </h4>
      <p className={styles.historySummary}>
        {t('cypherfix.reviewSummary')
          .replace('{proposed}', String(proposed))
          .replace('{files}', String(files.length))
          .replace('{accepted}', String(count('accepted')))
          .replace('{rejected}', String(count('rejected')))
          .replace('{pending}', String(count('pending')))
          .replace('{blockWord}', t(proposed === 1 ? 'cypherfix.blockOne' : 'cypherfix.blockMany'))
          .replace('{fileWord}', t(files.length === 1 ? 'cypherfix.fileOne' : 'cypherfix.fileMany'))}
        {omitted > 0 && `, ${t('cypherfix.omittedHistoryNote').replace('{count}', String(omitted))}`}
      </p>
      {files.map((file, i) => (
        <div key={`${file.filePath}-${i}`} className={styles.historyFile}>
          <FileHeader filePath={file.filePath || 'Unnamed file'} language={file.language || 'text'} />
          {file.blocks.map((block, j) => (
            // Two blocks may share an id (an old row, a provider's reuse): the position keeps keys unique.
            <HistoryBlock key={`${block.id}-${j}`} block={block} />
          ))}
          {(file.omittedBlocks ?? 0) > 0 && (
            <p className={styles.historyOmitted}>
              {file.omittedBlocks === 1
                ? t('cypherfix.omittedOneBlock')
                : t('cypherfix.omittedManyBlocks').replace('{count}', String(file.omittedBlocks))}
            </p>
          )}
        </div>
      ))}
    </div>
  )
})
