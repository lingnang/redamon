'use client'

/**
 * The saved logs of a project, newest first, with a selection that feeds the zip download and the
 * delete. The delete buttons say why they are refused up front (`useRefusal('logs:delete')`), and
 * an entry still being written cannot be deleted. Both are cosmetic: the delete route decides.
 */
import { useMemo, useState } from 'react'
import { Download, Eye, Loader2, Trash2 } from 'lucide-react'
import { useRefusal } from '@/hooks/useRefusal'
import { useI18n } from '@/i18n/I18nProvider'
import { MAX_LOG_IDS, type LogEntry, type LogStatus } from '@/lib/logs/types'
import {
  compareNewestFirst, entryDuration, formatBytes, formatStarted, runLabel,
} from './logsDisplay'
import { logGroupLabel, logStatusLabel } from './logsI18n'
import styles from './LogsTable.module.css'

export const STILL_RUNNING = 'Still running: it can be deleted once it ends'

const STATUS_CLASS: Readonly<Record<LogStatus, string>> = {
  running: styles.statusRunning,
  completed: styles.statusDone,
  failed: styles.statusFailed,
  stopped: styles.statusStopped,
  interrupted: styles.statusStopped,
  unavailable: styles.statusFailed,
}

interface LogsTableProps {
  projectId: string
  /** The entries the filters let through; the table orders them itself. */
  entries: readonly LogEntry[]
  viewingId: string | null
  /** A zip or a delete is going on: the bulk buttons wait for it to end. */
  busy?: 'zip' | 'delete' | null
  /** Shown in place of rows when `entries` is empty. */
  emptyText?: string
  onView: (entry: LogEntry) => void
  onDownload: (entry: LogEntry) => void
  onZip: (ids: string[]) => void
  onDelete: (entries: LogEntry[]) => void
}

export function LogsTable({
  projectId, entries, viewingId, busy = null, emptyText,
  onView, onDownload, onZip, onDelete,
}: LogsTableProps) {
  const { t } = useI18n()
  const emptyLabel = emptyText ?? t('graph.logsTable.empty')
  const deleteRefusal = useRefusal('logs:delete', projectId)?.text ?? null
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())

  const rows = useMemo(() => [...entries].sort(compareNewestFirst), [entries])
  // A selected entry the filters now hide, or one deleted since, takes part in nothing.
  const chosen = rows.filter((e) => selected.has(e.id))
  const deletable = chosen.filter((e) => !e.inUse)
  const allChosen = rows.length > 0 && chosen.length === rows.length
  const tooMany = chosen.length > MAX_LOG_IDS ? t('graph.logsTable.tooMany').replace('{count}', String(MAX_LOG_IDS)) : null

  const toggle = (id: string) => setSelected((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const toggleAll = () => setSelected(allChosen ? new Set() : new Set(rows.map((e) => e.id)))

  const running = chosen.length - deletable.length
  let bulkDeleteTitle = t('graph.logsTable.deleteSelected')
  if (deleteRefusal) bulkDeleteTitle = deleteRefusal
  else if (tooMany) bulkDeleteTitle = tooMany
  else if (chosen.length > 0 && deletable.length === 0) bulkDeleteTitle = t('graph.logsTable.allRunning')
  else if (running > 0) bulkDeleteTitle = t('graph.logsTable.someRunning').replace('{count}', String(running))

  return (
    <div className={styles.wrap}>
      <div className={styles.bulkBar} role="toolbar" aria-label={t('graph.logsTable.selectedLogs')}>
        <span className={styles.selectionNote}>
          {chosen.length > 0 ? t('graph.logsTable.selectedCount').replace('{count}', String(chosen.length)) : t('graph.logsTable.selectHint')}
        </span>
        <button
          type="button"
          className={styles.bulkButton}
          disabled={chosen.length === 0 || !!tooMany || busy !== null}
          title={tooMany ?? t('graph.logsTable.downloadSelectedHint')}
          onClick={() => onZip(chosen.map((e) => e.id))}
        >
          {busy === 'zip' ? <Loader2 size={12} className={styles.spinner} /> : <Download size={12} />}
          <span>{t('graph.logsTable.downloadSelected')}</span>
        </button>
        <button
          type="button"
          className={`${styles.bulkButton} ${styles.bulkDanger}`}
          disabled={!!deleteRefusal || !!tooMany || deletable.length === 0 || busy !== null}
          title={bulkDeleteTitle}
          onClick={() => onDelete(deletable)}
        >
          {busy === 'delete' ? <Loader2 size={12} className={styles.spinner} /> : <Trash2 size={12} />}
          <span>{t('graph.logsTable.deleteSelected')}</span>
        </button>
      </div>

      <div className={styles.scroll}>
        <table className={styles.table} aria-label={t('graph.logsTable.savedLogs')}>
          <thead>
            <tr>
              <th className={styles.checkCol}>
                <input
                  type="checkbox"
                  aria-label={t('graph.logsTable.selectEveryLog')}
                  checked={allChosen}
                  disabled={rows.length === 0}
                  ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !allChosen }}
                  onChange={toggleAll}
                />
              </th>
              <th scope="col">{t('graph.logsTable.started')}</th>
              <th scope="col">{t('graph.logsTable.group')}</th>
              <th scope="col">{t('graph.logsTable.runChat')}</th>
              <th scope="col">{t('graph.logsTable.by')}</th>
              <th scope="col">{t('graph.logsTable.status')}</th>
              <th scope="col" className={styles.num}>{t('graph.logsTable.duration')}</th>
              <th scope="col" className={styles.num}>{t('graph.logsTable.size')}</th>
              <th scope="col" className={styles.num}>{t('graph.logsTable.lines')}</th>
              <th scope="col"><span className={styles.srOnly}>{t('graph.logsTable.actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className={styles.empty}>{emptyLabel}</td>
              </tr>
            ) : rows.map((entry) => {
              const label = runLabel(entry)
              const groupLabel = logGroupLabel(entry.group, t)
              const deleteTitle = deleteRefusal ?? (entry.inUse ? t('graph.logsTable.stillRunning') : t('graph.logsTable.deleteThisLog'))
              return (
                <tr
                  key={entry.id}
                  data-log-id={entry.id}
                  className={`${selected.has(entry.id) ? styles.rowSelected : ''} ${entry.id === viewingId ? styles.rowViewing : ''}`}
                >
                  <td className={styles.checkCol}>
                    <input
                      type="checkbox"
                      aria-label={t('graph.logsTable.selectEntry').replace('{group}', logGroupLabel(entry.group, t)).replace('{label}', label)}
                      checked={selected.has(entry.id)}
                      onChange={() => toggle(entry.id)}
                    />
                  </td>
                  <td className={styles.muted}>{formatStarted(entry.startedAt)}</td>
                  <td>{groupLabel}</td>
                  <td className={styles.runCell} title={entry.stem}>{label}</td>
                  <td>{entry.by ?? <span className={styles.muted}>—</span>}</td>
                  <td>
                    {entry.status
                      ? <span className={`${styles.status} ${STATUS_CLASS[entry.status]}`}>{logStatusLabel(entry.status, t)}</span>
                      : <span className={styles.muted}>—</span>}
                    {entry.truncated && (
                      <span className={styles.capped} title={t('graph.logsTable.cappedHint')}>{t('graph.logsTable.capped')}</span>
                    )}
                  </td>
                  <td className={`${styles.num} ${styles.muted}`}>{entryDuration(entry)}</td>
                  <td className={styles.num}>{formatBytes(entry.bytes)}</td>
                  <td className={styles.num}>{entry.lines === null ? <span className={styles.muted}>—</span> : entry.lines.toLocaleString()}</td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={t('graph.logsTable.viewEntry').replace('{group}', groupLabel).replace('{label}', label)}
                        aria-pressed={entry.id === viewingId}
                        title={t('graph.logsTable.view')}
                        onClick={() => onView(entry)}
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={t('graph.logsTable.downloadEntry').replace('{group}', GROUP_LABELS[entry.group]).replace('{label}', label)}
                        title={t('graph.logsTable.downloadLogFile')}
                        onClick={() => onDownload(entry)}
                      >
                        <Download size={13} />
                      </button>
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${styles.dangerBtn}`}
                        aria-label={t('graph.logsTable.deleteEntry').replace('{group}', GROUP_LABELS[entry.group]).replace('{label}', label)}
                        title={deleteTitle}
                        disabled={!!deleteRefusal || entry.inUse || busy !== null}
                        onClick={() => onDelete([entry])}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
