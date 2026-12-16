'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, Database } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface CveLookupSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

export function CveLookupSection({ data, updateField }: CveLookupSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const keys = useCredentialKeys()

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Database size={16} />
          {t('projects.cveLookup.title')}
          <NodeInfoTooltip section="CveLookup" />
          <WikiInfoButton target="CveLookup" />
          <span className={styles.badgePassive}>{t('projects.toolStatus.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.cveLookupEnabled}
              onChange={(checked) => updateField('cveLookupEnabled', checked)}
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
            {t('projects.cveLookup.description')}
          </p>

          {data.cveLookupEnabled && (
            <>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.cveLookup.source')}</label>
                <select
                  className="select"
                  value={data.cveLookupSource}
                  onChange={(e) => updateField('cveLookupSource', e.target.value)}
                >
                  <option value="nvd">{t('projects.cveLookup.nvd')}</option>
                  <option value="vulners">{t('projects.cveLookup.vulners')}</option>
                </select>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.cveLookup.maxCves')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.cveLookupMaxCves}
                    onChange={(e) => updateField('cveLookupMaxCves', parseInt(e.target.value) || 20)}
                    min={1}
                    max={100}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.cveLookup.minCvss')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.cveLookupMinCvss}
                    onChange={(e) => updateField('cveLookupMinCvss', parseFloat(e.target.value) || 0)}
                    min={0}
                    max={10}
                    step={0.1}
                  />
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.cveLookup.apiKeys')}</h3>
                <p className={styles.fieldHint} style={{ marginTop: 0 }}>
                  {t('projects.cveLookup.apiKeysHint')}
                </p>
                <div className={styles.credentialStack}>
                  <CredentialShortcut settingsKey="nvdApiKey" keys={keys} optional />
                  <CredentialShortcut settingsKey="vulnersApiKey" keys={keys} optional />
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
