'use client'

import { useState } from 'react'
import { ChevronDown, Play, Radio } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { FileImportButton } from '../FileImportButton'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface NaabuSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function NaabuSection({ data, updateField, onRun }: NaabuSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Radio size={16} />
          {t('projects.naabu.title')}
          <NodeInfoTooltip section="Naabu" />
          <WikiInfoButton target="Naabu" />
          <span className={styles.badgeActive}>{t('projects.naabu.active')}</span>
          {data.naabuPassiveMode && <span className={styles.badgePassive}>{t('projects.naabu.passive')}</span>}
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.naabuEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.naabu.runTitle')}
            >
              <Play size={10} /> {t('projects.naabu.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.naabuEnabled}
              onChange={(checked) => updateField('naabuEnabled', checked)}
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
            {t('projects.naabu.description')}
          </p>

          {data.naabuEnabled && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.naabu.topPorts')}</label>
                  <input
                    type="text"
                    className="textInput"
                    value={data.naabuTopPorts}
                    onChange={(e) => updateField('naabuTopPorts', e.target.value)}
                    placeholder="1000"
                  />
                  <span className={styles.fieldHint}>{t('projects.naabu.topPortsHint')}</span>
                  <TimeEstimate estimate="100: seconds | 1000: ~15 sec/host | full: minutes to hours" />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.naabu.customPorts')}</label>
                  <div className={styles.fileImportWrap}>
                    <input
                      type="text"
                      className="textInput"
                      value={data.naabuCustomPorts}
                      onChange={(e) => updateField('naabuCustomPorts', e.target.value)}
                      placeholder="80,443,8080-8090"
                    />
                    <FileImportButton
                      fieldName={t('projects.naabu.customPorts')}
                      onImport={(values) => updateField('naabuCustomPorts', values.join(','))}
                    />
                  </div>
                  {data.naabuCustomPorts ? (
                    <span className={styles.fieldHintWarning}>
                      {t('projects.naabu.customPortsSet')}
                    </span>
                  ) : (
                    <span className={styles.fieldHint}>{t('projects.naabu.customPortsHint')}</span>
                  )}
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.naabu.rateLimit')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.naabuRateLimit}
                    onChange={(e) => updateField('naabuRateLimit', parseInt(e.target.value) || 1000)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.naabu.rateHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.naabu.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.naabuThreads}
                    onChange={(e) => updateField('naabuThreads', parseInt(e.target.value) || 25)}
                    min={1}
                    max={100}
                  />
                  <span className={styles.fieldHint}>{t('projects.naabu.threadsHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.naabu.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.naabuTimeout}
                    onChange={(e) => updateField('naabuTimeout', parseInt(e.target.value) || 10000)}
                    min={1000}
                  />
                  <span className={styles.fieldHint}>{t('projects.naabu.timeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.naabu.retries')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.naabuRetries}
                    onChange={(e) => updateField('naabuRetries', parseInt(e.target.value) || 1)}
                    min={0}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.naabu.retriesHint')}</span>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.naabu.runTimeout')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.naabuRunTimeout ?? 1800}
                  onChange={(e) => updateField('naabuRunTimeout', parseInt(e.target.value) || 1800)}
                  min={1}
                  max={86400}
                />
                <span className={styles.fieldHint}>
                  {t('projects.naabu.runTimeoutHint')}
                </span>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.naabu.scanType')}</label>
                <select
                  className="select"
                  value={data.naabuScanType}
                  onChange={(e) => updateField('naabuScanType', e.target.value)}
                >
                  <option value="s">{t('projects.naabu.synScan')}</option>
                  <option value="c">{t('projects.naabu.connectScan')}</option>
                </select>
                <span className={styles.fieldHint}>{t('projects.naabu.synHint')}</span>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.naabu.options')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.naabu.excludeCdn')}</span>
                    <p className={styles.toggleDescription}>{t('projects.naabu.excludeCdnDescription')}</p>
                  </div>
                  <Toggle
                    checked={data.naabuExcludeCdn}
                    onChange={(checked) => updateField('naabuExcludeCdn', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.naabu.displayCdn')}</span>
                    <p className={styles.toggleDescription}>{t('projects.naabu.displayCdnDescription')}</p>
                  </div>
                  <Toggle
                    checked={data.naabuDisplayCdn}
                    onChange={(checked) => updateField('naabuDisplayCdn', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.naabu.skipHostDiscovery')}</span>
                    <p className={styles.toggleDescription}>{t('projects.naabu.skipHostDiscoveryDescription')}</p>
                  </div>
                  <Toggle
                    checked={data.naabuSkipHostDiscovery}
                    onChange={(checked) => updateField('naabuSkipHostDiscovery', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.naabu.verifyPorts')}</span>
                    <p className={styles.toggleDescription}>{t('projects.naabu.verifyPortsDescription')}</p>
                    <TimeEstimate estimate={t('projects.naabu.verifyPortsEstimate')} />
                  </div>
                  <Toggle
                    checked={data.naabuVerifyPorts}
                    onChange={(checked) => updateField('naabuVerifyPorts', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.naabu.passiveMode')}</span>
                    <p className={styles.toggleDescription}>{t('projects.naabu.passiveModeDescription')}</p>
                    <TimeEstimate estimate={t('projects.naabu.passiveModeEstimate')} />
                  </div>
                  <Toggle
                    checked={data.naabuPassiveMode}
                    onChange={(checked) => updateField('naabuPassiveMode', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.naabu.aiPortCatalog')}</span>
                    <p className={styles.toggleDescription}>{t('projects.naabu.aiPortCatalogDescription')}</p>
                  </div>
                  <Toggle
                    checked={data.portScanAiPortCatalogEnabled ?? true}
                    onChange={(checked) => updateField('portScanAiPortCatalogEnabled', checked)}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
