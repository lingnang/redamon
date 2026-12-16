'use client'

import { useState } from 'react'
import { ChevronDown, Network } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface MitreSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

export function MitreSection({ data, updateField }: MitreSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Network size={16} />
          MITRE ATT&CK / CWE / CAPEC
          <WikiInfoButton target="Mitre" />
          <span className={styles.badgePassive}>{t('projects.mitre.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.mitreEnabled}
              onChange={(checked) => updateField('mitreEnabled', checked)}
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
            {t('projects.mitre.description')}
          </p>
          {data.mitreEnabled && (
          <>
          <div className={styles.toggleRow}>
            <div>
              <span className={styles.toggleLabel}>{t('projects.mitre.autoUpdate')}</span>
              <p className={styles.toggleDescription}>{t('projects.mitre.autoUpdateDescription')}</p>
            </div>
            <Toggle
              checked={data.mitreAutoUpdateDb}
              onChange={(checked) => updateField('mitreAutoUpdateDb', checked)}
            />
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.mitre.dataSources')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.mitre.includeCwe')}</span>
                <p className={styles.toggleDescription}>{t('projects.mitre.includeCweDescription')}</p>
              </div>
              <Toggle
                checked={data.mitreIncludeCwe}
                onChange={(checked) => updateField('mitreIncludeCwe', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.mitre.includeCapec')}</span>
                <p className={styles.toggleDescription}>{t('projects.mitre.includeCapecDescription')}</p>
              </div>
              <Toggle
                checked={data.mitreIncludeCapec}
                onChange={(checked) => updateField('mitreIncludeCapec', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.mitre.enrichment')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.mitre.enrichRecon')}</span>
                <p className={styles.toggleDescription}>{t('projects.mitre.enrichReconDescription')}</p>
              </div>
              <Toggle
                checked={data.mitreEnrichRecon}
                onChange={(checked) => updateField('mitreEnrichRecon', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.mitre.enrichGvm')}</span>
                <p className={styles.toggleDescription}>{t('projects.mitre.enrichGvmDescription')}</p>
              </div>
              <Toggle
                checked={data.mitreEnrichGvm}
                onChange={(checked) => updateField('mitreEnrichGvm', checked)}
              />
            </div>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>{t('projects.mitre.cacheTtl')}</label>
            <input
              type="number"
              className="textInput"
              value={data.mitreCacheTtlHours}
              onChange={(e) => updateField('mitreCacheTtlHours', parseInt(e.target.value) || 24)}
              min={1}
              max={168}
            />
          </div>
          </>
          )}
        </div>
      )}
    </div>
  )
}
