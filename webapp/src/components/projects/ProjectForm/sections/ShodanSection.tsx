'use client'

import { useState } from 'react'
import { ChevronDown, Radar, AlertTriangle, Info, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import { ipHostnameOverrides } from '@/lib/ipHostnameOverrides'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { IP_HOSTNAME_SECTION_LABEL, ipHostnameModeLabel } from '../ipHostnameModes'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface ShodanSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function ShodanSection({ data, updateField, onRun }: ShodanSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  // In a collaborator's form these are the project owner's keys, whose scans these are (step 5.7).
  const keys = useCredentialKeys()
  // Unknown while loading counts as no key, so nothing offers what may be unavailable.
  const noKey = !keys.isSet('shodanApiKey')
  // An IP-mode project's hostname mode can force Reverse DNS off at scan start
  // (apply_ip_hostname_overrides); the stored value is kept but never used, so
  // the toggle shows the forced value and cannot be flipped.
  const reverseDnsForced = ipHostnameOverrides(data).find(o => o.key === 'shodanReverseDns')

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Radar size={16} />
          {t('projects.shodan.title')}
          <NodeInfoTooltip section="Shodan" />
          <WikiInfoButton target="Shodan" />
          <span className={styles.badgePassive}>{t('projects.shodan.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.shodanEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.shodan.run')}
            >
              <Play size={10} /> {t('projects.shodan.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.shodanEnabled}
              onChange={(checked) => updateField('shodanEnabled', checked)}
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
            {t('projects.shodan.description')}
          </p>

          {data.shodanEnabled && (
          <>
          {noKey && (
            <div className={`${styles.callout} ${styles.calloutInfo}`}>
              <Info size={16} />
              {t('projects.shodan.noKeyNotice')}
            </div>
          )}
          <CredentialShortcut settingsKey="shodanApiKey" keys={keys} optional />

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.shodan.workers')}</label>
              <input
                type="number"
                className="textInput"
                value={data.shodanWorkers ?? 5}
                onChange={(e) => updateField('shodanWorkers', parseInt(e.target.value) || 5)}
                min={1}
                max={20}
              />
              <span className={styles.fieldHint}>{t('projects.shodan.workersHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.shodan.pipelineFeatures')}</h3>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.shodan.hostLookup')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.shodan.hostLookupHint')}
                  {noKey && <em> ({t('projects.shodan.internetDbFallback')})</em>}
                </p>
              </div>
              <Toggle
                checked={data.shodanHostLookup}
                onChange={(checked) => updateField('shodanHostLookup', checked)}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.shodan.reverseDns')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.shodan.reverseDnsHint')}
                  {data.ipMode === true && !reverseDnsForced && (
                    <> {t('projects.shodan.ipProjectNamesHint').replace('{section}', t('projects.hostnamesOnTargetIps'))}</>
                  )}
                  {noKey && <em> ({t('projects.shodan.internetDbFallbackShort')})</em>}
                  {reverseDnsForced && (
                    <> {t('projects.shodan.forcedOffHint').replace('{section}', t('projects.hostnamesOnTargetIps')).replace('{mode}', t(`projects.ipHostname.mode.${data.ipHostnameMode === 'record_only' ? 'recordOnly' : data.ipHostnameMode === 'record_filter' ? 'recordFilter' : data.ipHostnameMode === 'scan_all' ? 'scanAll' : 'ipOnly'}.label` as MessageKey))}</>
                  )}
                </p>
              </div>
              <Toggle
                checked={reverseDnsForced ? reverseDnsForced.value : data.shodanReverseDns}
                onChange={(checked) => updateField('shodanReverseDns', checked)}
                disabled={!!reverseDnsForced}
                aria-label={t('projects.shodan.reverseDnsAria')}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.shodan.domainDns')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.shodan.domainDnsHint')} <em>({t('projects.shodan.requiresPaid')})</em>
                </p>
              </div>
              <Toggle
                checked={data.shodanDomainDns}
                onChange={(checked) => updateField('shodanDomainDns', checked)}
                disabled={noKey}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.shodan.passiveCves')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.shodan.passiveCvesHint')}
                  {noKey && <em> (InternetDB fallback)</em>}
                </p>
              </div>
              <Toggle
                checked={data.shodanPassiveCves}
                onChange={(checked) => updateField('shodanPassiveCves', checked)}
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
