'use client'

import type { MessageKey } from '@/i18n/messages'
import { useState, useCallback } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { Loader2, Pin, PinOff, Trash2, Pencil, Play, Save, Check, X } from 'lucide-react'
import { Modal, useAlertModal, useToast, WikiInfoButton } from '@/components/ui'
import type { ReconStatus } from '@/lib/recon-types'
import { readApiError, toApiError, type ApiError } from '@/lib/apiError'
import { markProjectsStale } from '@/lib/projectStale'
import type { ScanVersionSummary } from '../../hooks/useScanVersions'
import styles from './VersionManager.module.css'
import { useRefusal } from '@/hooks/useRefusal'
import { UpdatedAtCell } from '../RedZoneTables/updatedAt'

interface VersionManagerProps {
  isOpen: boolean
  onClose: () => void
  projectId: string
  versions: ScanVersionSummary[]
  /** Re-fetch the version list after any mutation. */
  onChanged: () => void
  /** Called after a successful activation so the page can reload the live graph. */
  onActivated?: (versionId: string) => void
  /** Currently viewed version (null = the active one). */
  selectedVersionId: string | null
  onSelectVersion: (versionId: string | null) => void
  /** Live recon status, so the active row says whether a scan is writing to it. */
  liveScanStatus?: ReconStatus
}

/** What a running/paused recon means for the row that is the live graph. */
function liveScanBadge(status: ReconStatus | undefined, t: (key: MessageKey) => string): { text: string; busy: boolean } | null {
  switch (status) {
    case 'starting':
      return { text: t('graph.versions.starting'), busy: true }
    case 'running':
      return { text: t('graph.versions.running'), busy: true }
    case 'pausing':
      return { text: t('graph.versions.pausing'), busy: false }
    case 'paused':
      return { text: t('graph.versions.paused'), busy: false }
    case 'stopping':
      return { text: t('graph.versions.stopping'), busy: false }
    default:
      return null
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
}

/**
 * A lost answer or a gateway timeout says nothing about whether the server
 * finished: an activation in particular can still be swapping the graph.
 */
function outcomeUnknown(err: ApiError): boolean {
  return err.status === 0 || err.status === 502 || err.status === 504
}

function formatBytes(n: number): string {
  if (!n) return '-'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Scan Timeline - Version Manager (Section 5 + 4A.5).
 *
 * The one place that distinguishes VIEW (just look at a snapshot) from ACTIVATE
 * (make it the graph the agent and every analytics panel work on). Activate is a
 * destructive-confirm action, and is offered only for versions that carry
 * restorable bytes.
 */
export function VersionManager({
  isOpen,
  onClose,
  projectId,
  versions,
  onChanged,
  onActivated,
  selectedVersionId,
  onSelectVersion,
  liveScanStatus,
}: VersionManagerProps) {
  const { t } = useI18n()
  // Save, activate, rename and pin ask scan:versions; delete scan:versions_delete (route manifest). A
  // read share views versions only (step 4.11): the rest says whose read access it is.
  const versionsRefusal = useRefusal('scan:versions', projectId)?.text ?? null
  const deleteRefusal = useRefusal('scan:versions_delete', projectId)?.text ?? null
  const liveBadge = liveScanBadge(liveScanStatus, t)
  const { alertError, dangerConfirm } = useAlertModal()
  const toast = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [savingCurrent, setSavingCurrent] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftLabel, setDraftLabel] = useState('')

  const call = useCallback(async (
    path: string,
    init: RequestInit,
    failure: string,
    unknownOutcome?: string,
  ): Promise<Record<string, unknown> | null> => {
    let err: ApiError
    try {
      const res = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...init,
      })
      if (res.ok) return await res.json().catch(() => ({}))
      err = await readApiError(res, failure)
    } catch (thrown) {
      err = toApiError(thrown, failure)
    }
    if (unknownOutcome && outcomeUnknown(err)) {
      // The list may already show the result; reload it before the person retries.
      onChanged()
      alertError(`${err.message}\n\n${unknownOutcome}`, failure)
    } else {
      alertError(err.message, failure)
    }
    return null
  }, [alertError, onChanged])

  const startRename = (v: ScanVersionSummary) => {
    setEditingId(v.id)
    setDraftLabel(v.label)
  }

  const commitRename = async (v: ScanVersionSummary) => {
    const label = draftLabel.trim()
    setEditingId(null)
    if (!label || label === v.label) return
    setBusyId(v.id)
    try {
      const ok = await call(
        `/api/projects/${projectId}/versions/${v.id}`,
        { method: 'PATCH', body: JSON.stringify({ label }) },
        t('graph.versions.renameFailed')
      )
      if (ok) onChanged()
    } finally {
      setBusyId(null)
    }
  }

  const togglePin = async (v: ScanVersionSummary) => {
    setBusyId(v.id)
    try {
      const ok = await call(
        `/api/projects/${projectId}/versions/${v.id}`,
        { method: 'PATCH', body: JSON.stringify({ pinned: !v.pinned }) },
        t('graph.versions.updateFailed')
      )
      if (ok) onChanged()
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (v: ScanVersionSummary) => {
    const confirmed = await dangerConfirm(
      t('graph.versions.deleteConfirm').replace('{label}', v.label).replace('{size}', formatBytes(v.snapshotBytes)),
      t('graph.versions.deleteVersion')
    )
    if (!confirmed) return
    setBusyId(v.id)
    try {
      const ok = await call(
        `/api/projects/${projectId}/versions/${v.id}`,
        { method: 'DELETE' },
        t('graph.versions.deleteFailed')
      )
      if (ok) {
        if (selectedVersionId === v.id) onSelectVersion(null)
        toast.info(t('graph.versions.deleted'))
        onChanged()
      }
    } finally {
      setBusyId(null)
    }
  }

  const activate = async (v: ScanVersionSummary) => {
    const confirmed = await dangerConfirm(
      t('graph.versions.activateConfirm').replace('{label}', v.label),
      t('graph.versions.activateVersion')
    )
    if (!confirmed) return
    setBusyId(v.id)
    try {
      const ok = await call(
        `/api/projects/${projectId}/versions/${v.id}/activate`,
        { method: 'POST', body: '{}' },
        t('graph.versions.activateFailed'),
        t('graph.versions.activateUnknown'),
      )
      if (ok) {
        // The activation's hold moved the project row's version: the page's summary is read again now,
        // or the graph header's next save would be refused as someone else's change.
        markProjectsStale(projectId)
        toast.info(`“${v.label}” is now the active version`)
        onSelectVersion(null)
        onChanged()
        onActivated?.(v.id)
      }
    } finally {
      setBusyId(null)
    }
  }

  const saveCurrent = async () => {
    setSavingCurrent(true)
    try {
      const ok = await call(
        `/api/projects/${projectId}/versions`,
        { method: 'POST', body: '{}' },
        t('graph.versions.saveFailed')
      )
      if (ok) {
        toast.info(t('graph.versions.saved'))
        onChanged()
      }
    } finally {
      setSavingCurrent(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('graph.versions.scanVersions')}
      size="full"
      className={styles.modal}
      headerActions={<WikiInfoButton target="VersionManager" title={t('graph.versions.openManagerWiki')} />}
    >
      <div className={styles.content}>
        <div className={styles.intro}>
          <p>
            {t('graph.versions.introSnapshot')}
            {t('graph.versions.introViewActivate')}
            <span className={styles.agentNote} data-testid="agent-findings-kept">
              {' '}{t('graph.versions.agentFindingsKept')}
            </span>
          </p>
          <button className={styles.saveCurrent} onClick={saveCurrent} disabled={savingCurrent || !!versionsRefusal}
            title={versionsRefusal ?? undefined}>
            {savingCurrent ? <Loader2 size={13} className={styles.spinner} /> : <Save size={13} />}
            <span>{t('graph.versions.saveCurrent')}</span>
          </button>
        </div>

        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>{t('graph.versions.label')}</th>
                <th className={styles.num}>{t('graph.versions.nodes')}</th>
                <th className={styles.num}>{t('graph.versions.snapshot')}</th>
                <th>{t('graph.versions.created')}</th>
                <th>{t('graph.versions.state')}</th>
                <th className={styles.actionsCol}>{t('graph.versions.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {versions.map(v => {
                const busy = busyId === v.id
                const viewing = selectedVersionId ? selectedVersionId === v.id : v.isCurrent
                return (
                  <tr key={v.id} className={viewing ? styles.rowViewing : undefined}>
                    <td>v{v.seq}</td>
                    <td className={styles.labelCell}>
                      {editingId === v.id ? (
                        <span className={styles.renameRow}>
                          <input
                            className={styles.renameInput}
                            value={draftLabel}
                            autoFocus
                            maxLength={120}
                            onChange={e => setDraftLabel(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') commitRename(v)
                              if (e.key === 'Escape') setEditingId(null)
                            }}
                          />
                          <button className={styles.iconBtn} title={t('graph.versions.save')} onClick={() => commitRename(v)}>
                            <Check size={13} />
                          </button>
                          <button className={styles.iconBtn} title={t('graph.versions.cancel')} onClick={() => setEditingId(null)}>
                            <X size={13} />
                          </button>
                        </span>
                      ) : (
                        <span className={styles.labelStack}>
                          <span className={styles.label}>{v.label}</span>
                          <span className={styles.created}>{formatDate(v.createdAt)}</span>
                        </span>
                      )}
                    </td>
                    <td className={styles.num}>{v.nodeCount?.toLocaleString() ?? '-'}</td>
                    <td className={`${styles.num} ${styles.muted}`}>
                      {v.isCurrent ? t('graph.versions.live') : formatBytes(v.snapshotBytes)}
                    </td>
                    <td><UpdatedAtCell value={v.createdAt} /></td>
                    <td>
                      {v.isCurrent && liveBadge && (
                        <span
                          className={liveBadge.busy ? styles.runningBadge : styles.busyBadge}
                          title={`A recon scan is ${liveBadge.text.toLowerCase()} on this version`}
                        >
                          {liveBadge.busy && <span className={styles.runningDot} />}
                          {liveBadge.text}
                        </span>
                      )}
                      {v.isCurrent && <span className={styles.activeBadge}>{t('graph.versions.active')}</span>}
                      {v.pinned && <span className={styles.pinBadge}>{t('graph.versions.pinned')}</span>}
                      {!v.isCurrent && !v.activatable && (
                        <span className={styles.warnBadge} title={t('graph.versions.noStoredSnapshot')}>
                          {t('graph.versions.noSnapshot')}
                        </span>
                      )}
                      {typeof v.degradedSources === 'number' && v.degradedSources > 0 && (
                        <span className={styles.warnBadge}
                          title={t('graph.versions.degradedHint')}>
                          {t('graph.versions.partialSources').replace('{count}', String(v.degradedSources))}
                        </span>
                      )}
                    </td>
                    <td className={styles.actionsCol}>
                      <div className={styles.actions}>
                        <button
                          className={styles.actionBtn}
                          onClick={() => onSelectVersion(v.isCurrent ? null : v.id)}
                          disabled={busy || (!v.isCurrent && !v.activatable)}
                          title={!v.isCurrent && !v.activatable ? t('graph.versions.noSnapshotToView') : t('graph.versions.viewReadOnly')}
                        >
                          View
                        </button>
                        <button
                          className={styles.actionBtn}
                          onClick={() => activate(v)}
                          disabled={busy || v.isCurrent || !v.activatable || !!versionsRefusal}
                          title={
                            versionsRefusal ? versionsRefusal
                              : v.isCurrent ? t('graph.versions.alreadyActive')
                              : !v.activatable ? t('graph.versions.cannotActivateNoSnapshot')
                              : t('graph.versions.makeLive')
                          }
                        >
                          {busy ? <Loader2 size={12} className={styles.spinner} /> : <Play size={12} />}
                          <span>{t('graph.versions.activate')}</span>
                        </button>
                        <button
                          className={styles.actionBtn}
                          onClick={() => startRename(v)}
                          disabled={busy || !!versionsRefusal}
                          title={versionsRefusal ?? t('graph.versions.rename')}
                        >
                          <Pencil size={12} />
                          <span>{t('graph.versions.rename')}</span>
                        </button>
                        <button
                          className={styles.actionBtn}
                          onClick={() => togglePin(v)}
                          disabled={busy || !!versionsRefusal}
                          title={versionsRefusal ? versionsRefusal : v.pinned ? t('graph.versions.unpinHint') : t('graph.versions.pinHint')}
                        >
                          {v.pinned ? <PinOff size={12} /> : <Pin size={12} />}
                          <span>{v.pinned ? t('graph.versions.unpin') : t('graph.versions.pin')}</span>
                        </button>
                        <button
                          className={`${styles.actionBtn} ${styles.dangerBtn}`}
                          onClick={() => remove(v)}
                          disabled={busy || v.isCurrent || v.pinned || !!deleteRefusal}
                          title={
                            deleteRefusal ? deleteRefusal
                              : v.isCurrent ? t('graph.versions.currentCannotDelete')
                              : v.pinned ? t('graph.versions.unpinFirst')
                              : t('graph.versions.deleteVersionHint')
                          }
                        >
                          <Trash2 size={12} />
                          <span>{t('graph.versions.delete')}</span>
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
    </Modal>
  )
}

export default VersionManager
