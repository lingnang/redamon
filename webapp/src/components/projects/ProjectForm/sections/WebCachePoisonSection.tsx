'use client'

import { useState } from 'react'
import { ChevronDown, DatabaseZap, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { useI18n } from '@/i18n/I18nProvider'
import { RegistryFields } from '../RegistryFields'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface WebCachePoisonSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function WebCachePoisonSection({ data, updateField, onRun }: WebCachePoisonSectionProps) {
  const [isOpen, setIsOpen] = useState(true)
  const { t } = useI18n()

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <DatabaseZap size={16} />
          {t('projects.webCachePoison.title')}
          <NodeInfoTooltip section="WebCachePoison" />
          <WikiInfoButton target="WebCachePoison" />
          <span className={styles.badgeActive}>{t('projects.webCachePoison.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.webCachePoisonEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.webCachePoison.title')}
            >
              <Play size={10} /> {t('projects.webCachePoison.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.webCachePoisonEnabled}
              onChange={(checked) => updateField('webCachePoisonEnabled', checked)}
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
          <p className={styles.sectionDescription}>{t('projects.webCachePoison.description')}</p>

          {data.webCachePoisonEnabled && (
            <>
              {/* Scan profile */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.webCachePoison.scanProfile')}</label>
                <select
                  className="textInput"
                  value={data.webCachePoisonScanProfile || 'safe-confirm'}
                  onChange={(e) => updateField('webCachePoisonScanProfile', e.target.value)}
                >
                  <option value="safe-confirm">{t('projects.webCachePoison.safeConfirm')}</option>
                  <option value="extended">{t('projects.webCachePoison.extended')}</option>
                  <option value="research">{t('projects.webCachePoison.research')}</option>
                </select>
                <span className={styles.fieldHint}>
                  {t('projects.webCachePoison.safeConfirmHint')}
                </span>
              </div>

              {/* Technique toggles */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.webCachePoison.techniques')}</label>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.webCachePoison.frameworkPacks')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.webCachePoison.frameworkPacksDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.webCachePoisonAllowFrameworkPacks}
                    onChange={(c) => updateField('webCachePoisonAllowFrameworkPacks', c)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.webCachePoison.silentCache')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.webCachePoison.silentCacheDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.webCachePoisonBehavioralOracle}
                    onChange={(c) => updateField('webCachePoisonBehavioralOracle', c)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.webCachePoison.differential')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.webCachePoison.differentialDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.webCachePoisonDifferential ?? true}
                    onChange={(c) => updateField('webCachePoisonDifferential', c)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.webCachePoison.deception')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.webCachePoison.deceptionDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.webCachePoisonAllowDeception}
                    onChange={(c) => updateField('webCachePoisonAllowDeception', c)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.webCachePoison.allowCpdos')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.webCachePoison.allowCpdosDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.webCachePoisonAllowCpdos}
                    onChange={(c) => updateField('webCachePoisonAllowCpdos', c)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.webCachePoison.crossVantage')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.webCachePoison.crossVantageDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.webCachePoisonCrossVantage}
                    onChange={(c) => updateField('webCachePoisonCrossVantage', c)}
                  />
                </div>
              </div>

              {/* Performance */}
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.webCachePoison.minConfidence')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.webCachePoisonMinConfidence ?? 0.8}
                    onChange={(e) => updateField('webCachePoisonMinConfidence', parseFloat(e.target.value) || 0.8)}
                    min={0}
                    max={1}
                    step={0.05}
                  />
                  <span className={styles.fieldHint}>{t('projects.webCachePoison.minConfidenceHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.webCachePoison.wcvsThreads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.webCachePoisonConcurrency ?? 10}
                    onChange={(e) => updateField('webCachePoisonConcurrency', parseInt(e.target.value, 10) || 10)}
                    min={1}
                    max={50}
                  />
                  <span className={styles.fieldHint}>{t('projects.webCachePoison.wcvsThreadsHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.webCachePoison.confirmationWorkers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.webCachePoisonConfirmWorkers ?? 6}
                    onChange={(e) => updateField('webCachePoisonConfirmWorkers', parseInt(e.target.value, 10) || 6)}
                    min={1}
                    max={16}
                  />
                  <span className={styles.fieldHint}>{t('projects.webCachePoison.confirmationWorkersHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.webCachePoison.maxRps')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.webCachePoisonMaxRpsPerHost ?? 0}
                    onChange={(e) => updateField('webCachePoisonMaxRpsPerHost', parseFloat(e.target.value) || 0)}
                    min={0}
                    max={1000}
                    step={0.5}
                  />
                  <span className={styles.fieldHint}>{t('projects.webCachePoison.maxRpsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.webCachePoison.customCacheHeader')}</label>
                  <input
                    type="text"
                    className="textInput"
                    placeholder={t('projects.webCachePoison.cacheHeaderPlaceholder')}
                    value={data.webCachePoisonCacheHeader || ''}
                    onChange={(e) => updateField('webCachePoisonCacheHeader', e.target.value)}
                  />
                  <span className={styles.fieldHint}>{t('projects.webCachePoison.customCacheHeaderHint')}</span>
                </div>
              </div>

              {data.webCachePoisonBehavioralOracle && (
                <div className={styles.fieldRow}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.webCachePoison.silentDelay')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.webCachePoisonBehavioralDelay ?? 1.1}
                      onChange={(e) => updateField('webCachePoisonBehavioralDelay', parseFloat(e.target.value) || 1.1)}
                      min={0.5}
                      max={10}
                      step={0.1}
                    />
                    <span className={styles.fieldHint}>{t('projects.webCachePoison.silentDelayHint')}</span>
                  </div>
                </div>
              )}
            </>
          )}

          <RegistryFields
            keys={['webCachePoisonCacheBusterParam', 'webCachePoisonTimeout', 'webCachePoisonTimeoutPerReq', 'webCachePoisonVerifySsl']}
            data={data}
            updateField={updateField}
            title={t('projects.webCachePoison.advanced')}
            description={t('projects.webCachePoison.advancedDescription')}
          />
        </div>
      )}
    </div>
  )
}
