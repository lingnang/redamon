'use client'

import { useState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal/Modal'
import { extractPresetSettings, PRESET_FIELD_KEYS } from '@/lib/project-preset-utils'
import { useQueryClient } from '@tanstack/react-query'
import { useToast, WikiInfoButton } from '@/components/ui'
import { presetsChanged } from '@/hooks/useUserPresets'
import { readApiError, toApiError } from '@/lib/apiError'
import styles from './ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface SavePresetModalProps {
  isOpen: boolean
  onClose: () => void
  formData: Record<string, unknown>
  userId: string | null | undefined
}

export function SavePresetModal({ isOpen, onClose, formData, userId }: SavePresetModalProps) {
  const { t } = useI18n()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  // Reset fields when modal opens
  useEffect(() => {
    if (isOpen) {
      setName('')
      setDescription('')
    }
  }, [isOpen])

  const handleSave = async () => {
    if (!name.trim()) return
    if (!userId) {
      toast.error(t('projects.presets.userNotFound'))
      return
    }

    setIsSaving(true)
    try {
      const settings = extractPresetSettings(formData)

      const res = await fetch('/api/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, name, description, settings }),
      })

      if (!res.ok) throw await readApiError(res, t('projects.presets.saveFailed'))

      void presetsChanged(queryClient, userId)
      toast.success(t('projects.presets.saved').replace('{name}', name.trim()), t('projects.presets.savedTitle'))
      onClose()
    } catch (error) {
      toast.error(toApiError(error, t('projects.presets.saveFailed')).message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('projects.presets.saveAsPreset')}
      closeOnOverlayClick={false}
      closeOnEscape={false}
      headerActions={<WikiInfoButton target="ReconPreset" title={t('projects.presets.openWiki')} />}
      footer={
        <>
          <button
            type="button"
            className="secondaryButton"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="primaryButton"
            onClick={handleSave}
            disabled={isSaving || !name.trim()}
          >
            {isSaving ? (
              <>
                <Loader2 size={14} className={styles.spinner} />
                {t('projects.saving')}
              </>
            ) : (
              t('projects.presets.savePreset')
            )}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
          {t('projects.presets.saveDescription').replace('{count}', String(PRESET_FIELD_KEYS.length))}
        </p>
        <div>
          <label className={`${styles.fieldLabel} ${styles.fieldLabelRequired}`}>
            {t('projects.presets.name')}
          </label>
          <input
            type="text"
            className="textInput"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('projects.presets.namePlaceholder')}
            autoFocus
          />
        </div>
        <div>
          <label className={styles.fieldLabel}>
            {t('projects.presets.description')}
          </label>
          <textarea
            className="textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('projects.presets.descriptionPlaceholder')}
            rows={3}
          />
        </div>
      </div>
    </Modal>
  )
}
