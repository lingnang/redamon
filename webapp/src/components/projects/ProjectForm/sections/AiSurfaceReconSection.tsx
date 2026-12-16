'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, Radar, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface AiSurfaceReconSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function AiSurfaceReconSection({ data, updateField, onRun }: AiSurfaceReconSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const masterOn = data.aiSurfaceReconEnabled ?? true

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Radar size={16} />
          {t('projects.aiSurface.title')}
          <NodeInfoTooltip section="AiSurfaceRecon" />
          <WikiInfoButton target="AiSurfaceRecon" />
          <span className={styles.badgeActive}>{t('projects.toolStatus.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && masterOn && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.aiSurface.run')}
            >
              <Play size={10} /> {t('projects.runPartialRecon')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={masterOn}
              onChange={(checked) => updateField('aiSurfaceReconEnabled', checked)}
            />
          </div>
          <ChevronDown
            size={16}
            className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`}
          />
        </div>
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.aiSurface.description')}
          </p>

          {masterOn && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.aiSurface.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.aiSurfaceReconTimeout ?? 10}
                    onChange={(e) => updateField('aiSurfaceReconTimeout', parseInt(e.target.value) || 10)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.aiSurface.timeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.aiSurface.maxWorkers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.aiSurfaceReconMaxWorkers ?? 5}
                    onChange={(e) => updateField('aiSurfaceReconMaxWorkers', parseInt(e.target.value) || 5)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.aiSurface.maxWorkersHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.aiSurface.userAgent')}</label>
                  <input
                    type="text"
                    className="textInput"
                    value={data.aiSurfaceReconUserAgent ?? 'RedAmon-AISurfaceRecon/1.0'}
                    onChange={(e) => updateField('aiSurfaceReconUserAgent', e.target.value)}
                  />
                  <span className={styles.fieldHint}>{t('projects.aiSurface.userAgentHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.aiSurface.probePackVersion')}</label>
                  <input
                    type="text"
                    className="textInput"
                    value={data.aiSurfaceReconProbePackVersion ?? 'latest'}
                    onChange={(e) => updateField('aiSurfaceReconProbePackVersion', e.target.value)}
                  />
                  <span className={styles.fieldHint}>{t('projects.aiSurface.probePackVersionHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.aiSurface.workloads')}</h3>
                <p className={styles.fieldHint}>
                  {t('projects.aiSurface.workloadsHint')}
                </p>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.chatShape')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.chatShapeHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconChatShapeProbeEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconChatShapeProbeEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.mcpHandshake')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.mcpHandshakeHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconMcpHandshakeEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconMcpHandshakeEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.mcpToolsList')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.mcpToolsListHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconMcpListToolsEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconMcpListToolsEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.mcpPoisoning')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.mcpPoisoningHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconMcpYaraEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconMcpYaraEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.openapiDiscovery')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.openapiDiscoveryHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconOpenapiDiscoveryEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconOpenapiDiscoveryEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.modelFamilyGuess')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.modelFamilyGuessHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconModelListEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconModelListEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.juliusFingerprint')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.juliusFingerprintHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconJuliusProbePackEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconJuliusProbePackEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.vectorDbRead')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.vectorDbReadHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconVectorDbReadEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconVectorDbReadEnabled', c)} />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.aiSurface.latencyBaseline')}</span>
                    <p className={styles.toggleDescription}>{t('projects.aiSurface.latencyBaselineHint')}</p>
                  </div>
                  <Toggle checked={data.aiSurfaceReconLatencyBaselineEnabled ?? true}
                    onChange={(c) => updateField('aiSurfaceReconLatencyBaselineEnabled', c)} />
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
