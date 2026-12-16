'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Modal, useToast, WikiInfoButton } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import type { NodeFilterDoc, NodeFilterMode } from '@/lib/nodeFilters/model'
import { PRESET_LIMITS } from '@/lib/nodeFilters/presets'
import { readApiError, toApiError } from '@/lib/apiError'
import styles from './NodeFilters.module.css'

interface PresetSaveModalProps {
  isOpen: boolean
  onClose: () => void
  mode: NodeFilterMode
  rules: NodeFilterDoc
  counts: { rules: number; kinds: number }
}

export function PresetSaveModal({ isOpen, onClose, mode, rules, counts }: PresetSaveModalProps) {
  const { t } = useI18n()
  const toast = useToast()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  useEffect(() => {
    if (!isOpen) return
    setName('')
    setDescription('')
    setErrors([])
  }, [isOpen])

  const save = async () => {
    if (!name.trim()) return
    setSaving(true)
    setErrors([])
    try {
      const res = await fetch('/api/mute-rule-presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, mode, rules }),
      })
      if (!res.ok) {
        const err = await readApiError(res, t('graph.nodeFilters.saveFailed'))
        // Every rule error, as before: ApiError.details keeps only the first ten.
        const ruleErrors = Array.isArray(err.body?.errors) ? err.body.errors as string[] : []
        setErrors([err.message, ...ruleErrors])
        return
      }
      toast.success(t('graph.nodeFilters.presetSaved').replace('{name}', name.trim()), t('graph.nodeFilters.title'))
      onClose()
    } catch (e) {
      setErrors([toApiError(e, t('graph.nodeFilters.saveNetworkFailed')).message])
    } finally {
      setSaving(false)
    }
  }

  const ruleWord = t('graph.nodeFilters.activeRules')
  const kindWord = t('graph.nodeFilters.kinds')

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('graph.nodeFilters.saveAsPreset')}
      // As the recon Save as Preset dialog: a stray click must not lose what was typed.
      closeOnOverlayClick={false}
      closeOnEscape={false}
      headerActions={<WikiInfoButton target="NodeFilters" />}
      footer={
        <>
          <button type="button" className="secondaryButton" onClick={onClose} disabled={saving}>{t('graph.nodeFilters.cancel')}</button>
          <button type="button" className="primaryButton" onClick={() => void save()} disabled={saving || !name.trim()}>
            {saving ? <><Loader2 size={14} className={styles.spin} /> {t('graph.nodeFilters.saving')}</> : t('graph.nodeFilters.savePreset')}
          </button>
        </>
      }
    >
      <div className={styles.presetForm}>
        <p className={styles.presetSummary}>
          {t('graph.nodeFilters.presetSummary').replace('{mode}', mode === 'denylist' ? t('graph.nodeFilters.denylistShort') : t('graph.nodeFilters.allowlistShort')).replace('{rules}', String(counts.rules)).replace('{kinds}', String(counts.kinds))}
        </p>
        <label className={styles.presetField}>
          <span className={styles.presetFieldLabel}>{t('graph.nodeFilters.name')}</span>
          <input
            type="text"
            className="textInput"
            value={name}
            maxLength={PRESET_LIMITS.name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && name.trim() && !saving) void save() }}
            placeholder={t('graph.nodeFilters.presetNameExample')}
            autoFocus
          />
        </label>
        <label className={styles.presetField}>
          <span className={styles.presetFieldLabel}>{t('graph.nodeFilters.description')}</span>
          <textarea
            className="textarea"
            value={description}
            maxLength={PRESET_LIMITS.description}
            onChange={e => setDescription(e.target.value)}
            placeholder={t('graph.nodeFilters.presetDescriptionPlaceholder')}
            rows={3}
          />
        </label>
        {errors.length > 0 && (
          <div className={`${styles.banner} ${styles.bannerWarn}`} role="alert">
            <ul className={styles.errorList}>{errors.map(e => <li key={e}>{e}</li>)}</ul>
          </div>
        )}
      </div>
    </Modal>
  )
}
