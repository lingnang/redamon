'use client'

import { useState, useEffect, useCallback } from 'react'
import { X, Trash2, Loader2, FolderOpen } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useAlertModal, useToast } from '@/components/ui'
import { readApiError, toApiError } from '@/lib/apiError'
import { markProjectsStale } from '@/lib/projectStale'
import { presetRemoved, PRESETS_READ_FAILED, useUserPresets } from '@/hooks/useUserPresets'
import styles from './UserPresetDrawer.module.css'
import provenanceStyles from './presetProvenance.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import {
  PRESET_FILTER_THRESHOLD,
  filterPresetsByName,
  mcpEditedLabel,
  type PresetProvenance,
} from './presetProvenance'

interface PresetListItem extends PresetProvenance {
  id: string
  name: string
  description: string
  createdAt: string
}

const NO_PRESETS: PresetListItem[] = []

interface UserPresetDrawerProps {
  isOpen: boolean
  onClose: () => void
  /** Confirms, applies and (in edit mode) saves. Settles once that is done or declined. */
  onLoad: (preset: { id: string; name: string }) => Promise<void>
  userId: string | null | undefined
}

export function UserPresetDrawer({ isOpen, onClose, onLoad, userId }: UserPresetDrawerProps) {
  const { t } = useI18n()
  const toast = useToast()
  const { dangerConfirm } = useAlertModal()
  const queryClient = useQueryClient()
  // The person's preset list, shared with the Recon Presets window.
  const list = useUserPresets<PresetListItem>(userId, { enabled: isOpen })
  const presets = list.data ?? NO_PRESETS
  const isLoading = list.isPending && list.isFetching
  const loadError = list.isError ? toApiError(list.error, PRESETS_READ_FAILED).message : null
  const [loadingPresetId, setLoadingPresetId] = useState<string | null>(null)
  const [deletingPresetId, setDeletingPresetId] = useState<string | null>(null)
  const [nameFilter, setNameFilter] = useState('')

  // Close on Escape, unless a load owns the confirmation dialog: its own Escape
  // cancels it, and closing the drawer too would lose the user's place.
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape' && !loadingPresetId) onClose()
  }, [onClose, loadingPresetId])

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
      return () => {
        document.removeEventListener('keydown', handleKeyDown)
        document.body.style.overflow = ''
      }
    }
  }, [isOpen, handleKeyDown])

  const handleLoad = async (preset: PresetListItem) => {
    setLoadingPresetId(preset.id)
    try {
      await onLoad({ id: preset.id, name: preset.name })
    } finally {
      setLoadingPresetId(null)
    }
  }

  const handleDelete = async (preset: PresetListItem) => {
    const confirmed = await dangerConfirm(t('projects.presets.deleteConfirm').replace('{name}', preset.name), t('projects.presets.deleteTitle'), {
      confirmLabel: t('projects.delete'),
    })
    if (!confirmed) return

    setDeletingPresetId(preset.id)
    try {
      const res = await fetch(`/api/presets/${preset.id}?userId=${userId}`, { method: 'DELETE' })
      if (!res.ok) throw await readApiError(res, t('projects.presets.deleteFailed'))
      // The badge naming it was cleared from every project that loaded it.
      markProjectsStale()

      if (userId) presetRemoved(queryClient, userId, preset.id)
      toast.success(t('projects.presets.deleted').replace('{name}', preset.name), t('projects.presets.deletedTitle'))
    } catch (err) {
      toast.error(toApiError(err, t('projects.presets.deleteFailed')).message)
    } finally {
      setDeletingPresetId(null)
    }
  }

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr)
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  }

  if (!isOpen) return null

  const drawer = (
    <>
      <div className={styles.drawerOverlay} onClick={() => { if (!loadingPresetId) onClose() }} />

      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <div className={styles.drawerHeader}>
          <h2 className={styles.drawerTitle}>{t('projects.presets.myPresets')}</h2>
          <button
            type="button"
            className={styles.drawerClose}
            onClick={onClose}
            aria-label={t('projects.presets.closeDrawer')}
          >
            <X size={14} />
          </button>
        </div>

        <div className={styles.drawerBody}>
          {isLoading ? (
            <div className={styles.loading}>
              <Loader2 size={20} className={styles.spinner} />
            </div>
          ) : loadError ? (
            <div className={styles.emptyState} role="alert">
              <p>{loadError}</p>
            </div>
          ) : presets.length === 0 ? (
            <div className={styles.emptyState}>
              <FolderOpen size={32} className={styles.emptyIcon} />
              <p>{t('projects.presets.noneSaved')}</p>
              <p>{t('projects.presets.useSaveAsPreset')}</p>
            </div>
          ) : (
            <>
            {presets.length > PRESET_FILTER_THRESHOLD && (
              <input
                type="search"
                className={`textInput ${provenanceStyles.filter}`}
                placeholder={t('projects.presets.filterByName')}
                aria-label={t('projects.presets.filterByName')}
                value={nameFilter}
                onChange={e => setNameFilter(e.target.value)}
              />
            )}
            {filterPresetsByName(presets, nameFilter).map(preset => (
              <div key={preset.id} className={styles.card}>
                <h3 className={styles.cardName}>{preset.name}</h3>
                {mcpEditedLabel(preset) && (
                  <span className={provenanceStyles.mcpBadge}>{mcpEditedLabel(preset)}</span>
                )}
                {preset.description && (
                  <p className={styles.cardDescription}>{preset.description}</p>
                )}
                <span className={styles.cardDate}>{formatDate(preset.createdAt)}</span>
                <div className={styles.cardActions}>
                  <button
                    type="button"
                    className={styles.deleteButton}
                    onClick={() => handleDelete(preset)}
                    disabled={deletingPresetId === preset.id}
                    aria-label={t('projects.presets.deletePreset')}
                  >
                    <Trash2 size={12} />
                  </button>
                  <button
                    type="button"
                    className={styles.loadButton}
                    onClick={() => handleLoad(preset)}
                    disabled={loadingPresetId !== null}
                  >
                    {loadingPresetId === preset.id ? (
                      <>
                        <Loader2 size={12} className={styles.spinner} />
                        {t('projects.loading')}
                      </>
                    ) : (
                      t('projects.presets.load')
                    )}
                  </button>
                </div>
              </div>
            ))}
            </>
          )}
        </div>
      </div>
    </>
  )

  if (typeof document !== 'undefined') {
    return createPortal(drawer, document.body)
  }

  return null
}
