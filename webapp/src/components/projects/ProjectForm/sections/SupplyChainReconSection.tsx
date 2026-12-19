'use client'

import { useState } from 'react'
import { ChevronDown, PackageSearch, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import { useI18n } from '@/i18n/I18nProvider'
import {
  HARVESTED_ECOSYSTEM,
  SUPPLY_CHAIN_ECOSYSTEMS,
  SUPPLY_CHAIN_ECOSYSTEM_LABELS,
  parseEcosystems,
  toggleEcosystem,
  unknownEcosystemTokens,
} from './supplyChainEcosystems'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface SupplyChainReconSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

/**
 * L2 - Supply Chain Recon: the recon-pipeline module (GROUP 5.5, after JS Recon).
 * The standalone SBOM/lockfile scan (L1) lives in SupplyChainSection under the
 * "Other Scans" tab; this section is only the pipeline tool.
 */
export function SupplyChainReconSection({ data, updateField, onRun }: SupplyChainReconSectionProps) {
  const { t } = useI18n()
  const keys = useCredentialKeys()
  const [isOpen, setIsOpen] = useState(true)

  const d = data as unknown as {
    supplyChainReconEnabled?: boolean
    supplyChainReconEcosystems?: string
    supplyChainReconDeepAnalysisEnabled?: boolean
    scaIntelCorrelationEnabled?: boolean
    supplyChainTyposquatEnabled?: boolean
  }
  const enabled = !!d.supplyChainReconEnabled
  // Undefined only on a form that predates the field; "" is a real, empty
  // selection (no allow-filter) and must not fall back to the default.
  const storedEcosystems = d.supplyChainReconEcosystems ?? 'npm'
  const selectedEcosystems = parseEcosystems(storedEcosystems)
  const unknownTokens = unknownEcosystemTokens(storedEcosystems)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <PackageSearch size={16} />
          {t('projects.supplyChainRecon.title')}
          <NodeInfoTooltip section="SupplyChainRecon" />
          <WikiInfoButton target="SupplyChainRecon" />
          <span className={styles.badgePassive}>{t('projects.supplyChainRecon.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && enabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.supplyChainRecon.runTitle')}
            >
              <Play size={10} /> {t('projects.supplyChainRecon.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={enabled}
              onChange={(checked) => updateField('supplyChainReconEnabled' as keyof FormData, checked as never)}
              aria-label={t('projects.supplyChainRecon.enableAria')}
            />
          </div>
          <ChevronDown size={16} className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.supplyChainRecon.description')}
          </p>

          {enabled && (
            <div className={styles.subSection}>
              {/* Repository targets need a token; the recon-sourced package mining
                  above does not. Optional for that reason, and set in place so a
                  private-repo scan is not a round trip to /settings. The GHE pair
                  is inseparable: the host is also the allowlist the token may be
                  sent to, and neither half is usable alone. */}
              <div className={styles.groupHeader}>
                <h3 className={styles.subSectionTitle}>{t('projects.supplyChainRecon.credentials')}</h3>
                <p className={styles.fieldHint}>
                  {t('projects.supplyChainRecon.credentialsHint')}
                </p>
              </div>
              <div className={styles.credentialStack}>
                <CredentialShortcut settingsKey="supplyChainGithubToken" keys={keys} optional />
                <CredentialShortcut settingsKey="githubEnterpriseHost" keys={keys} optional />
                <CredentialShortcut settingsKey="githubEnterpriseToken" keys={keys} optional />
              </div>

              <h3 className={styles.subSectionTitle}>{t('projects.supplyChainRecon.configuration')}</h3>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.supplyChainRecon.ecosystems')}</label>
                <p className={styles.fieldHint}>
                  {t('projects.supplyChainRecon.ecosystemsHint')}
                </p>
                <div className={styles.checkboxGroup} role="group" aria-label={t('projects.supplyChainRecon.ecosystems')}>
                  {SUPPLY_CHAIN_ECOSYSTEMS.map((eco) => (
                    <label key={eco} className="checkboxLabel">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={selectedEcosystems.includes(eco)}
                        onChange={() => updateField(
                          'supplyChainReconEcosystems' as keyof FormData,
                          toggleEcosystem(storedEcosystems, eco) as never,
                        )}
                      />
                      {SUPPLY_CHAIN_ECOSYSTEM_LABELS[eco]}
                    </label>
                  ))}
                </div>
                {unknownTokens.length > 0 && (
                  <span className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
                    {t('projects.supplyChainRecon.unknownEcosystems').replace('{tokens}', unknownTokens.join(', '))}
                  </span>
                )}
                {selectedEcosystems.length === 0 && unknownTokens.length === 0 && (
                  <span className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
                    {t('projects.supplyChainRecon.noneSelected')}
                  </span>
                )}
                {selectedEcosystems.length > 0 && !selectedEcosystems.includes(HARVESTED_ECOSYSTEM) && (
                  <span className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
                    {t('projects.supplyChainRecon.npmNotSelected')}
                  </span>
                )}
              </div>

              <div className={styles.toggleRow}>
                <div style={{ flex: 1, paddingRight: '12px' }}>
                  <span className={styles.toggleLabel}>{t('projects.supplyChainRecon.deepAnalysis')}</span>
                  <p className={`${styles.toggleDescription} ${styles.fieldHintCaution}`}>
                    {t('projects.supplyChainRecon.deepAnalysisHint')}
                  </p>
                </div>
                <Toggle
                  checked={!!d.supplyChainReconDeepAnalysisEnabled}
                  onChange={(v) => updateField('supplyChainReconDeepAnalysisEnabled' as keyof FormData, v as never)}
                  aria-label={t('projects.supplyChainRecon.deepAnalysis')}
                />
              </div>

              <div className={styles.toggleRow}>
                <div style={{ flex: 1, paddingRight: '12px' }}>
                  <span className={styles.toggleLabel}>{t('projects.supplyChainRecon.detectMaliciousHosts')}</span>
                  <p className={styles.toggleDescription}>
                    {t('projects.supplyChainRecon.detectMaliciousHostsHint')}
                  </p>
                </div>
                <Toggle
                  // Fallback true, matching the Prisma and Python defaults, so a
                  // project saved before this field existed does not write
                  // undefined the first time the form is touched.
                  checked={d.scaIntelCorrelationEnabled ?? true}
                  onChange={(v) => updateField('scaIntelCorrelationEnabled' as keyof FormData, v as never)}
                  aria-label={t('projects.supplyChainRecon.detectMaliciousHosts')}
                />
              </div>

              <div className={styles.toggleRow}>
                <div style={{ flex: 1, paddingRight: '12px' }}>
                  <span className={styles.toggleLabel}>{t('projects.supplyChainRecon.detectTyposquatting')}</span>
                  <p className={styles.toggleDescription}>
                    {t('projects.supplyChainRecon.detectTyposquattingHint')}
                  </p>
                </div>
                <Toggle
                  checked={d.supplyChainTyposquatEnabled ?? false}
                  onChange={(v) => updateField('supplyChainTyposquatEnabled' as keyof FormData, v as never)}
                  aria-label={t('projects.supplyChainRecon.detectTyposquatting')}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
