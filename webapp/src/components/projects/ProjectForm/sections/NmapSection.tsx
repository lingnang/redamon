'use client'

import { useState } from 'react'
import { ChevronDown, Play, Shield } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface NmapSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function NmapSection({ data, updateField, onRun }: NmapSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Shield size={16} />
          {t('projects.nmap.title')}
          <NodeInfoTooltip section="Nmap" />
          <WikiInfoButton target="Nmap" />
          <span className={styles.badgeActive}>{t('projects.nmap.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.nmapEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.nmap.runTitle')}
            >
              <Play size={10} /> {t('projects.nmap.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.nmapEnabled}
              onChange={(checked) => updateField('nmapEnabled', checked)}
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
            {t('projects.nmap.description')}
          </p>

          {data.nmapEnabled && (
            <>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.nmap.versionDetection')}</span>
                  <p className={styles.toggleDescription}>{t('projects.nmap.versionDescription')}</p>
                </div>
                <Toggle
                  checked={data.nmapVersionDetection}
                  onChange={(checked) => updateField('nmapVersionDetection', checked)}
                />
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.nmap.nseScripts')}</span>
                  <p className={styles.toggleDescription}>{t('projects.nmap.nseDescription')}</p>
                </div>
                <Toggle
                  checked={data.nmapScriptScan}
                  onChange={(checked) => updateField('nmapScriptScan', checked)}
                />
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.nmap.timingTemplate')}</label>
                  <select
                    className="textInput"
                    value={data.nmapTimingTemplate}
                    onChange={(e) => updateField('nmapTimingTemplate', e.target.value)}
                  >
                    <option value="T1">{t('projects.nmap.t1')}</option>
                    <option value="T2">{t('projects.nmap.t2')}</option>
                    <option value="T3">{t('projects.nmap.t3')}</option>
                    <option value="T4">{t('projects.nmap.t4')}</option>
                    <option value="T5">{t('projects.nmap.t5')}</option>
                  </select>
                  <span className={styles.fieldHint}>{t('projects.nmap.timingHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.nmap.totalTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.nmapTimeout}
                    onChange={(e) => updateField('nmapTimeout', parseInt(e.target.value) || 600)}
                    min={60}
                  />
                  <span className={styles.fieldHint}>{t('projects.nmap.totalTimeoutHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.nmap.hostTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.nmapHostTimeout}
                    onChange={(e) => updateField('nmapHostTimeout', parseInt(e.target.value) || 300)}
                    min={30}
                  />
                  <span className={styles.fieldHint}>{t('projects.nmap.hostTimeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.nmap.parallelism')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.nmapParallelism ?? 5}
                    onChange={(e) => updateField('nmapParallelism', parseInt(e.target.value) || 5)}
                    min={1}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.nmap.parallelismHint')}</span>
                </div>
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.nmap.aiRuntimeRegex')}</span>
                  <p className={styles.toggleDescription}>{t('projects.nmap.aiRuntimeRegexDescription')}</p>
                </div>
                <Toggle
                  checked={data.nmapAiVersionRegexEnabled ?? true}
                  onChange={(checked) => updateField('nmapAiVersionRegexEnabled', checked)}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
