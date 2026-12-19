'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { Modal } from '@/components/ui'
import { errorMessage } from '@/lib/apiError'
import { downloadPluginExport } from './exportDownload'
import styles from './plugins.module.css'

interface UninstallDialogProps {
  isOpen: boolean
  pluginId: string
  pluginName: string
  busy?: boolean
  /** The plugin is already uninstalled: only its kept data can be deleted. */
  keptOnly?: boolean
  onConfirm: (mode: 'keep' | 'purge') => void
  onCancel: () => void
}

/**
 * Uninstall (README.PLUGINS.md §9.6): keeping the data is the default; deleting it is
 * instance-wide, so the export must be downloaded first and the plugin id typed. The same
 * gates guard deleting the data an earlier "keep data" left (`keptOnly`).
 */
export function UninstallDialog({ isOpen, pluginId, pluginName, busy = false, keptOnly = false, onConfirm, onCancel }: UninstallDialogProps) {
  const { t } = useI18n()
  // Mounted when it opens, so "keep" is selected and nothing is typed each time.
  const [mode, setMode] = useState<'keep' | 'purge'>(keptOnly ? 'purge' : 'keep')
  const [exported, setExported] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [typed, setTyped] = useState('')

  // Only an export that really downloaded counts: the server refuses a purge without one.
  const exportData = async () => {
    setExporting(true)
    setExportError(null)
    try {
      await downloadPluginExport(pluginId)
      setExported(true)
    } catch (e) {
      setExportError(errorMessage(e, t('plugins.exportDownloadFailed')))
    } finally {
      setExporting(false)
    }
  }

  const ready = mode === 'keep' || (exported && typed === pluginId)
  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={keptOnly ? t('plugins.deleteKeptTitle').replace('{name}', pluginName) : t('plugins.uninstallTitle').replace('{name}', pluginName)}
      footer={
        <>
          <button type="button" className="secondaryButton" onClick={onCancel} disabled={busy}>
            {t('plugins.cancel')}
          </button>
          <button
            type="button"
            className={mode === 'purge' ? `secondaryButton ${styles.danger}` : 'primaryButton'}
            disabled={!ready || busy}
            onClick={() => onConfirm(mode)}
          >
            {keptOnly ? t('plugins.deleteKept') : mode === 'purge' ? t('plugins.deleteEverythingUninstall') : t('plugins.uninstall')}
          </button>
        </>
      }
    >
      {keptOnly ? (
        <p>
          {t('plugins.keptOnlyDescription').replace('{name}', pluginName)}
        </p>
      ) : (
        <p>{t('plugins.uninstallDescription')}</p>
      )}
      {!keptOnly && (
        <div className={styles.choice} role="radiogroup" aria-label={t('plugins.pluginData')}>
          <label>
            <input type="radio" name="uninstall-mode" checked={mode === 'keep'} onChange={() => setMode('keep')} />
            <span>
              {t('plugins.keepPluginData')}
            </span>
          </label>
          <label>
            <input type="radio" name="uninstall-mode" checked={mode === 'purge'} onChange={() => setMode('purge')} />
            <span>
              {t('plugins.purgePluginData')}
            </span>
          </label>
        </div>
      )}
      {mode === 'purge' && (
        <div className={styles.choice}>
          <button type="button" className="textButton" onClick={() => void exportData()} disabled={exporting}>
            {exported ? t('plugins.exportDownloadedAgain') : t('plugins.downloadExportFirst')}
          </button>
          {exportError && (
            <span className={styles.error} role="alert">
              {exportError}
            </span>
          )}
          <span className="formHint">{t('plugins.ownSkillTextExcluded')}</span>
          <label className="formLabel" htmlFor="uninstall-confirm">
            {t('plugins.typeIdConfirm').replace('{id}', pluginId)}
          </label>
          <input
            id="uninstall-confirm"
            className="formInput"
            aria-label={t('plugins.typeIdConfirm').replace('{id}', pluginId)}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
          />
        </div>
      )}
    </Modal>
  )
}
