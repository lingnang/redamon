'use client'

import { AlertTriangle, ShieldAlert, Play, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './GvmConfirmModal.module.css'

interface GvmStats {
  totalGvmNodes: number
  nodesByType: Record<string, number>
}

interface GvmConfirmModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  projectName: string
  targetDomain: string
  stats: GvmStats | null
  isLoading: boolean
  error?: string | null
}

export function GvmConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  projectName,
  targetDomain,
  stats,
  isLoading,
  error,
}: GvmConfirmModalProps) {
  const { t } = useI18n()
  const hasExistingData = stats && stats.totalGvmNodes > 0

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('graph.gvm.title')}
      size="default"
    >
      <div className={styles.content}>
        <div className={styles.info}>
          <p className={styles.projectInfo}>
            <strong>{t('graph.confirm.project')}:</strong> {projectName}
          </p>
          <p className={styles.projectInfo}>
            <strong>{t('graph.confirm.target')}:</strong> {targetDomain}
          </p>
        </div>

        <div className={styles.disclaimer}>
          <ShieldAlert size={18} className={styles.disclaimerIcon} />
          <div className={styles.disclaimerContent}>
            <p className={styles.disclaimerTitle}>{t('graph.confirm.authorizationRequired')}</p>
            <p className={styles.disclaimerText}>
              {t('graph.gvm.authorization')}
            </p>
          </div>
        </div>

        {hasExistingData ? (
          <div className={styles.warning}>
            <AlertTriangle size={20} className={styles.warningIcon} />
            <div className={styles.warningContent}>
              <p className={styles.warningTitle}>{t('graph.gvm.existingData')}</p>
              <p className={styles.warningText}>
                {t('graph.gvm.existingDescription').replace('{count}', String(stats.totalGvmNodes))}
              </p>
              <div className={styles.stats}>
                {Object.entries(stats.nodesByType).map(([type, count]) => (
                  <span key={type} className={styles.statBadge}>
                    {type}: {count}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.ready}>
            <p>{t('graph.gvm.noExistingData')}</p>
            <p className={styles.readyNote}>
              {t('graph.gvm.readyDescription').replace('{target}', targetDomain)}
            </p>
          </div>
        )}

        {error && (
          <div className={styles.errorBanner}>
            <AlertTriangle size={14} />
            <span>{error}</span>
          </div>
        )}

        <div className={styles.actions}>
          <button
            className={styles.cancelButton}
            onClick={onClose}
            disabled={isLoading}
          >
            {t('graph.confirm.cancel')}
          </button>
          <button
            className={styles.confirmButton}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 size={14} className={styles.spinner} />
                <span>{t('graph.confirm.starting')}</span>
              </>
            ) : (
              <>
                <Play size={14} />
                <span>{hasExistingData ? t('graph.gvm.deleteAndScan') : t('graph.gvm.startScan')}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default GvmConfirmModal
