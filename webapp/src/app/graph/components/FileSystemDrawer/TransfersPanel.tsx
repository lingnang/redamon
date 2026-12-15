'use client'

import type { MessageKey } from '@/i18n/messages'
import { useI18n } from '@/i18n/I18nProvider'
import {
  File as FileIcon,
  Folder as FolderIcon,
  FileArchive as ArchiveIcon,
  Link2 as LinkIcon,
  X,
  XCircle,
} from 'lucide-react'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import { isGithubFamilyHost } from '@/lib/workspaceImport/githubHosts'
import { isActive, type Transfer, type TransferKind } from './useTransfers'
import { formatBytes } from './transferMessages'
import styles from './FileSystemDrawer.module.css'

export interface TransfersPanelProps {
  transfers: readonly Transfer[]
  onCancel: (t: Transfer) => void
  onDismiss: (t: Transfer) => void
  /** Called when the user clicks "Saved as …" on a finished transfer. */
  onOpen: (t: Transfer) => void
}

function KindIcon({ kind }: { kind: TransferKind }) {
  if (kind === 'folder') return <FolderIcon size={12} />
  if (kind === 'archive') return <ArchiveIcon size={12} />
  if (kind === 'import') return <LinkIcon size={12} />
  return <FileIcon size={12} />
}

// The GitHub failures a token can fix: a private repository, the hourly limit, a refused token.
const TOKEN_FAILURES = new Set(['not_found', 'rate_limited', 'auth_failed'])

function needsGithubToken(t: Transfer): boolean {
  if (t.kind !== 'import' || !t.errorCode || !TOKEN_FAILURES.has(t.errorCode)) return false
  return isGithubFamilyHost(t.sourceHost) || (t.sourceKind ?? '').startsWith('github-')
}

/**
 * The GitHub Access Token field on a failed import it can fix. Its own component so the saved
 * keys are read only when a row needs them, not once per transfer.
 */
function GithubTokenFix() {
  const keys = useCredentialKeys()
  return (
    <div className={styles.transferTokenFix} data-testid="transfer-token-fix">
      <CredentialShortcut settingsKey="githubAccessToken" keys={keys} optional compact />
    </div>
  )
}

function stateLabel(transfer: Transfer, t: (key: MessageKey) => string): string {
  if (transfer.waiting) return t('graph.fs.transfer.waiting')
  if (transfer.status === 'queued') return t('graph.fs.transfer.queued')
  if (transfer.status === 'uploading') return t('graph.fs.transfer.uploading')
  const phase = transfer.phase
  const phases: Record<string, () => string> = {
    queued: () => t('graph.fs.transfer.phase.starting'),
    resolving: () => t('graph.fs.transfer.phase.resolving'),
    downloading: () => t('graph.fs.transfer.phase.downloading'),
    crawling: () => t('graph.fs.transfer.phase.crawling'),
    extracting: () => t('graph.fs.transfer.phase.extracting'),
    placing: () => t('graph.fs.transfer.phase.placing'),
    done: () => t('graph.fs.transfer.phase.finishing'),
  }
  return phase && phases[phase] ? phases[phase]() : t('graph.fs.transfer.processing')
}

function stopReasonText(reason: string | undefined, t: (key: MessageKey) => string): string {
  switch (reason) {
    case 'max_pages': return t('graph.fs.transfer.stop.maxPages')
    case 'max_depth': return t('graph.fs.transfer.stop.maxDepth')
    case 'max_bytes': return t('graph.fs.transfer.stop.maxBytes')
    case 'time_budget': return t('graph.fs.transfer.stop.timeBudget')
    case 'roe_window': return t('graph.fs.transfer.stop.roeWindow')
    default: return ''
  }
}

/** Fraction done (null when unknown) and the numbers beside the bar. */
function progressOf(t: Transfer, tr: (key: MessageKey) => string): { fraction: number | null; detail: string } {
  if (t.status !== 'processing') {
    const fraction = t.totalBytes > 0 ? t.sentBytes / t.totalBytes : null
    return { fraction, detail: `${formatBytes(t.sentBytes)} / ${formatBytes(t.totalBytes)}` }
  }
  const parts: string[] = []
  if (typeof t.pages === 'number') {
    // A crawl has no known total: counts only.
    parts.push(`${t.pages} ${tr('graph.fs.transfer.pages')}`, `${t.assets ?? 0} ${tr('graph.fs.transfer.assets')}`)
    if (typeof t.bytes === 'number') parts.push(formatBytes(t.bytes))
    return { fraction: null, detail: parts.join(' · ') }
  }
  if (typeof t.files === 'number') parts.push(`${t.files} ${tr('graph.fs.transfer.files')}`)
  if (typeof t.bytes === 'number') {
    parts.push(t.jobTotalBytes ? `${formatBytes(t.bytes)} / ${formatBytes(t.jobTotalBytes)}` : formatBytes(t.bytes))
  }
  const fraction = typeof t.bytes === 'number' && t.jobTotalBytes ? t.bytes / t.jobTotalBytes : null
  return { fraction, detail: parts.join(' · ') }
}

function TransferRow({ t: transfer, onCancel, onDismiss, onOpen }: { t: Transfer } & Omit<TransfersPanelProps, 'transfers'>) {
  const { t } = useI18n()
  const active = isActive(transfer.status)
  const { fraction, detail } = active ? progressOf(transfer, t) : { fraction: null, detail: '' }
  const percent = fraction === null ? null : Math.round(Math.min(Math.max(fraction, 0), 1) * 100)

  return (
    <li className={styles.transfer}>
      <div className={styles.transferHead}>
        <KindIcon kind={transfer.kind} />
        <span className={styles.transferName} title={transfer.name}>{transfer.name}</span>
        {active && <span className={styles.transferState}>{stateLabel(transfer, t)}</span>}
        {active ? (
          <button
            className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
            onClick={() => onCancel(transfer)}
            title={t('graph.fs.transfer.cancel')}
            aria-label={t('graph.fs.transfer.cancelNamed').replace('{name}', transfer.name)}
          >
            <XCircle size={12} />
          </button>
        ) : (
          <button
            className={styles.actionBtn}
            onClick={() => onDismiss(transfer)}
            title={t('graph.fs.transfer.dismiss')}
            aria-label={t('graph.fs.transfer.dismissNamed').replace('{name}', transfer.name)}
          >
            <X size={12} />
          </button>
        )}
      </div>

      {active && (
        <div className={styles.transferProgress}>
          <div
            className={styles.transferBar}
            role="progressbar"
            aria-label={`${transfer.name}: ${stateLabel(transfer, t)}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent ?? undefined}
          >
            <div
              className={`${styles.transferBarFill} ${percent === null ? styles.transferBarBusy : ''}`}
              style={{ width: `${percent ?? 100}%` }}
            />
          </div>
          {detail && <span className={styles.transferDetail}>{detail}</span>}
        </div>
      )}

      {transfer.status === 'done' && transfer.savedPath && (
        <button className={styles.transferLink} onClick={() => onOpen(transfer)} title={transfer.savedPath}>
          {t('graph.fs.transfer.savedAs')} <code>{transfer.savedPath}</code>
        </button>
      )}
      {transfer.status === 'done' && stopReasonText(transfer.stoppedBecause, t) && (
        <div className={styles.transferNote}>{stopReasonText(transfer.stoppedBecause, t)}</div>
      )}
      {transfer.status === 'failed' && (
        <div className={styles.transferError} role="alert">
          {transfer.error}
          {needsGithubToken(transfer) && ` ${t('graph.fs.transfer.githubTokenHint')}`}
        </div>
      )}
      {transfer.status === 'failed' && needsGithubToken(transfer) && <GithubTokenFix />}
      {transfer.status === 'cancelled' && (
        <div className={styles.transferNote}>{transfer.cancelReason ? `${t('graph.fs.transfer.cancelled')}: ${transfer.cancelReason}` : t('graph.fs.transfer.cancelled')}</div>
      )}
    </li>
  )
}

export function TransfersPanel({ transfers, onCancel, onDismiss, onOpen }: TransfersPanelProps) {
  const { t } = useI18n()
  if (transfers.length === 0) return null
  return (
    <ul className={styles.transferList} aria-label={t('graph.fs.transfer.transfers')}>
      {transfers.map((t) => (
        <TransferRow key={t.id} t={t} onCancel={onCancel} onDismiss={onDismiss} onOpen={onOpen} />
      ))}
    </ul>
  )
}
