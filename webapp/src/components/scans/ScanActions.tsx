'use client'

import { Download, Loader2, Shield, Github, Pause, Square } from 'lucide-react'
import type { ScanControls } from '@/hooks/useScanControls'
import { useI18n } from '@/i18n/I18nProvider'
import { useToast } from '@/components/ui'
import { ScanStatusWarning } from './ScanStatusWarning'
import { useRefusal } from '@/hooks/useRefusal'
import styles from '@/app/graph/components/GraphToolbar/GraphToolbar.module.css'

/**
 * The graph toolbar's scan cluster, usable outside the graph page.
 *
 * It imports GraphToolbar.module.css on purpose rather than restyling: these
 * are meant to be the SAME buttons, and a second stylesheet would drift from
 * the original the first time either is touched.
 *
 * State comes from useScanControls, which owns the polling. This component is
 * presentational.
 */
export function ScanActions({
  scans,
  showReconDownload = true,
  disabledReason = '',
  stealthMode = false,
}: {
  scans: ScanControls
  /** The recon download; off where the surface already has its own. */
  showReconDownload?: boolean
  /** Non-empty disables every action and explains why (e.g. a past version). */
  disabledReason?: string
  /** The project's Stealth Mode, which bars GVM the same way the graph does. */
  stealthMode?: boolean
}) {
  const { t } = useI18n()
  const { gvm, githubHunt, trufflehog } = scans
  const toast = useToast()
  const blocked = Boolean(disabledReason)
  // GVM's start, resume, pause and stop ask scan:gvm on the open project, as on the graph toolbar.
  const gvmRefusal = useRefusal('scan:gvm')?.text ?? ''

  // The graph toolbar's GVM preconditions, kept in the same order so the two
  // surfaces agree on WHY the button is off, not just that it is.
  const gvmBlockedReason =
    disabledReason ? disabledReason
    : gvmRefusal ? gvmRefusal
    : !gvm.isAvailable ? gvm.unavailableReason
    : stealthMode && !gvm.isPaused ? t('graph.gvmDisabledStealth')
    : !scans.hasReconData && !gvm.isPaused ? t('graph.runReconFirst')
    : ''

  return (
    <>
      {showReconDownload && (
        <button
          type="button"
          className={styles.downloadButton}
          onClick={() => void scans.downloadReconJSON().then(error => { if (error) toast.error(error) })}
          disabled={!scans.hasReconData || blocked}
          title={disabledReason || (scans.hasReconData ? t('graph.downloadReconJson') : scans.reconDataError || t('graph.noDataAvailable'))}
        >
          <Download size={14} />
        </button>
      )}

      <div className={styles.actionGroup}>
        <button
          type="button"
          className={`${styles.gvmButton} ${gvm.isActive ? styles.gvmButtonActive : ''}`}
          onClick={() => void (gvm.isPaused ? gvm.resumeGvm() : gvm.start())}
          disabled={Boolean(gvmBlockedReason) || gvm.isRunning}
          title={
            gvmBlockedReason ||
            (gvm.isStopping ? t('graph.stopping')
              : gvm.isRunning ? t('graph.gvmInProgress')
              : gvm.isPaused ? t('graph.resumeGvmScan')
              : t('graph.startGvmScan'))
          }
        >
          {gvm.isRunning ? <Loader2 size={14} className={styles.spinner} /> : <Shield size={14} />}
          <span>
            {gvm.isStopping ? t('graph.stopping')
              : gvm.isPausing ? t('graph.pausing')
              : gvm.isBusy ? t('graph.scanning')
              : gvm.isPaused ? t('graph.resume')
              : t('graph.gvmScan')}
          </span>
        </button>

        {gvm.isBusy && (
          <button
            type="button"
            className={styles.pauseButton}
            onClick={() => void gvm.pauseGvm()}
            disabled={gvm.isPausing || !!gvmRefusal}
            title={gvmRefusal || (gvm.isPausing ? t('graph.pausing') : t('graph.pauseGvmScan'))}
          >
            <Pause size={14} />
          </button>
        )}

        {gvm.isActive && (
          <button
            type="button"
            className={styles.stopButton}
            onClick={() => void gvm.stopGvm()}
            disabled={gvm.isStopping || !!gvmRefusal}
            title={gvmRefusal || t('graph.stopGvmScan')}
          >
            <Square size={14} />
          </button>
        )}

        <button
          type="button"
          className={styles.downloadButton}
          onClick={gvm.download}
          disabled={!gvm.hasData || gvm.isRunning || blocked}
          title={disabledReason || (gvm.hasData ? t('graph.downloadGvmJson') : gvm.dataError || t('graph.noDataAvailable'))}
        >
          <Download size={14} />
        </button>
      </div>

      <div className={styles.actionGroup}>
        <button
          type="button"
          className={`${styles.githubHuntButton} ${(githubHunt.isActive || trufflehog.isActive) ? styles.githubHuntButtonActive : ''}`}
          onClick={scans.toggleOtherScans}
          title={t('graph.otherScansTitle')}
        >
          {(githubHunt.isRunning || trufflehog.isRunning)
            ? <Loader2 size={14} className={styles.spinner} />
            : <Github size={14} />}
          <span>{(githubHunt.isBusy || trufflehog.isRunning) ? t('graph.scanning') : t('graph.otherScans')}</span>
        </button>
      </div>

      <ScanStatusWarning errors={scans.statusErrors} />
    </>
  )
}
