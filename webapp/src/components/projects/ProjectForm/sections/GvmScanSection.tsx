'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, Shield } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { numericDefault } from '../formDefaults'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface GvmScanSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  /** Update Settings / Start to Scan for this scan, rendered in the header. */
  actions?: React.ReactNode
}

export function GvmScanSection({ data, updateField, actions }: GvmScanSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Shield size={16} />
          {t('projects.gvm.title')}
          <NodeInfoTooltip section="GvmScan" />
          <WikiInfoButton target="GvmScan" />
          <span className={styles.badgeActive}>{t('projects.toolStatus.active')}</span>
        </h2>
        {actions}
        <ChevronDown
          size={16}
          className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`}
        />
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.gvm.description')}
          </p>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.gvm.scanConfiguration')}</h3>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.gvm.scanProfile')}</label>
                <select
                  className="select"
                  value={data.gvmScanConfig}
                  onChange={(e) => updateField('gvmScanConfig', e.target.value)}
                >
                  <option value="Full and fast">{t('projects.gvm.profile.fullFast')}</option>
                  <option value="Full and fast ultimate">{t('projects.gvm.profile.fullFastUltimate')}</option>
                  <option value="Full and very deep">{t('projects.gvm.profile.fullDeep')}</option>
                  <option value="Full and very deep ultimate">{t('projects.gvm.profile.fullDeepUltimate')}</option>
                  <option value="Discovery">{t('projects.gvm.profile.discovery')}</option>
                  <option value="Host Discovery">{t('projects.gvm.profile.hostDiscovery')}</option>
                  <option value="System Discovery">{t('projects.gvm.profile.systemDiscovery')}</option>
                </select>
                <span className={styles.fieldHint}>{t('projects.gvm.scanProfileHint')}</span>
                <TimeEstimate estimate={t('projects.gvm.scanProfileEstimate')} />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.gvm.scanTargetsStrategy')}</label>
                <select
                  className="select"
                  value={data.gvmScanTargets}
                  onChange={(e) => updateField('gvmScanTargets', e.target.value)}
                >
                  <option value="both">{t('projects.gvm.targets.both')}</option>
                  <option value="ips_only">{t('projects.gvm.targets.ipsOnly')}</option>
                  <option value="hostnames_only">{t('projects.gvm.targets.hostnamesOnly')}</option>
                </select>
                <span className={styles.fieldHint}>{t('projects.gvm.scanTargetsHint')}</span>
                <TimeEstimate estimate={t('projects.gvm.scanTargetsEstimate')} />
              </div>
            </div>

            <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.gvm.portList')}</label>
                <select
                  className="select"
                  value={data.gvmPortList}
                  onChange={(e) => updateField('gvmPortList', e.target.value || 'All TCP and Nmap top 100 UDP')}
                >
                  <option value="All TCP and Nmap top 100 UDP">{t('projects.gvm.ports.allTcpTop100Udp')}</option>
                  <option value="All IANA assigned TCP">{t('projects.gvm.ports.allIanaTcp')}</option>
                  <option value="All IANA assigned TCP and UDP">{t('projects.gvm.ports.allIanaTcpUdp')}</option>
                </select>
                <span className={styles.fieldHint}>{t('projects.gvm.portListHint')}</span>
                <TimeEstimate estimate={t('projects.gvm.portListEstimate')} />
              </div>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.gvm.timeoutsPolling')}</h3>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.gvm.taskTimeout')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.gvmTaskTimeout}
                  onChange={(e) => {
                    // Not `||`: a typed 0 is a real value here (unlimited).
                    const n = parseInt(e.target.value, 10)
                    updateField('gvmTaskTimeout', Number.isNaN(n) ? numericDefault('gvmTaskTimeout') : n)
                  }}
                  min={0}
                />
                <span className={styles.fieldHint}>{t('projects.gvm.taskTimeoutHint')}</span>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.gvm.pollInterval')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.gvmPollInterval}
                  onChange={(e) => updateField('gvmPollInterval', parseInt(e.target.value) || numericDefault('gvmPollInterval'))}
                  min={5}
                  max={300}
                />
                <span className={styles.fieldHint}>{t('projects.gvm.pollIntervalHint')}</span>
              </div>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.gvm.postScan')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.gvm.cleanupAfterScan')}</span>
                <p className={styles.toggleDescription}>{t('projects.gvm.cleanupAfterScanHint')}</p>
              </div>
              <Toggle
                checked={data.gvmCleanupAfterScan}
                onChange={(checked) => updateField('gvmCleanupAfterScan', checked)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
