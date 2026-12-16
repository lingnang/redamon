'use client'

import { useState } from 'react'
import { ChevronDown, Network, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface IpAttributionSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

const DEFAULT_TLS_MAX_PROBES = 500

/**
 * IP attribution: after the HTTP probe, every IP of the run is tagged
 * shared_edge, dedicated or unknown, and vhost/SNI, origin discovery, the
 * passive CVE writers and the Priority Board read that one tag.
 */
export function IpAttributionSection({ data, updateField, onRun }: IpAttributionSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const enabled = data.ipAttributionEnabled ?? true

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Network size={16} />
          {t('projects.ipAttribution.title')}
          <NodeInfoTooltip section="IpAttribution" />
          <WikiInfoButton target="IpAttribution" />
          <span className={styles.badgeActive}>{t('projects.ipAttribution.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && enabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.ipAttribution.runTitle')}
            >
              <Play size={10} /> {t('projects.ipAttribution.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={enabled}
              onChange={(checked) => updateField('ipAttributionEnabled', checked)}
              aria-label={t('projects.ipAttribution.enable')}
            />
          </div>
          <ChevronDown size={16} className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.ipAttribution.description')}
          </p>

          {enabled && (
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.ipAttribution.maxHandshakes')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.ipAttributionTlsMaxProbes ?? DEFAULT_TLS_MAX_PROBES}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10)
                    updateField('ipAttributionTlsMaxProbes', Number.isNaN(n) ? DEFAULT_TLS_MAX_PROBES : n)
                  }}
                  min={0}
                  max={5000}
                />
                <span className={styles.fieldHint}>
                  {t('projects.ipAttribution.handshakeHint')}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
