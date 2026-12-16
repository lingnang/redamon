'use client'

import { useState } from 'react'
import { ChevronDown, ShieldCheck, Info, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface OsintEnrichmentSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
  onRunUncover?: () => void
}

/** The stored keys each source needs; Censys needs both of its two. */
const SOURCE_KEYS = {
  censys: ['censysApiToken', 'censysOrgId'],
  fofa: ['fofaApiKey'],
  otx: ['otxApiKey'],
  netlas: ['netlasApiKey'],
  virusTotal: ['virusTotalApiKey'],
  zoomEye: ['zoomEyeApiKey'],
  criminalIp: ['criminalIpApiKey'],
} as const

type KeyedSource = keyof typeof SOURCE_KEYS

/** Uncover's engines and the keys each reads (recon/main_recon_modules/uncover_enrich.py). */
const UNCOVER_ENGINE_KEYS: ReadonlyArray<readonly string[]> = [
  ['shodanApiKey'], ['censysApiToken', 'censysOrgId'], ['fofaApiKey'], ['zoomEyeApiKey'], ['netlasApiKey'],
  ['criminalIpApiKey'], ['quakeApiKey'], ['hunterApiKey'], ['publicWwwApiKey'], ['hunterHowApiKey'],
  ['googleApiKey', 'googleApiCx'], ['onypheApiKey'], ['driftnetApiKey'],
]

export function OsintEnrichmentSection({ data, updateField, onRun, onRunUncover }: OsintEnrichmentSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  // In a collaborator's form these are the project owner's keys, whose scans these are (step 5.7).
  const keys = useCredentialKeys()
  // Unknown while loading counts as no key, so no toggle offers a source that may not run.
  const noKey = (source: KeyedSource) => !SOURCE_KEYS[source].every(name => keys.isSet(name))
  /** The inline editors for what a source is missing; a key once saved leaves the list. */
  const missingKeyFields = (source: KeyedSource) => {
    if (keys.loading || !noKey(source)) return null
    return (
      <div className={styles.credentialStack}>
        {SOURCE_KEYS[source].filter(name => !keys.isSet(name)).map(name => (
          <CredentialShortcut key={name} settingsKey={name} keys={keys} optional={source === 'otx'} compact />
        ))}
      </div>
    )
  }
  const enginesReady = UNCOVER_ENGINE_KEYS.filter(names => names.every(name => keys.isSet(name))).length

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <ShieldCheck size={16} />
          {t('projects.osint.title')}
          <NodeInfoTooltip section="OsintEnrichment" />
          <WikiInfoButton target="OsintEnrichment" />
          <span className={styles.badgePassive}>{t('projects.osint.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.osintEnrichmentEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.osint.runTitle')}
            >
              <Play size={10} /> {t('projects.osint.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.osintEnrichmentEnabled}
              onChange={(checked) => updateField('osintEnrichmentEnabled', checked)}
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
            {t('projects.osint.description')}
          </p>

          {data.osintEnrichmentEnabled && (
          <>
          {/* Censys */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Censys</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.censysDescription')}
                </p>
                {noKey('censys') && (
                  <div className={`${styles.callout} ${styles.calloutWarning}`}>
                    <Info size={16} />
                    {t('projects.osint.noCredentials').replace('{source}', 'Censys')}
                  </div>
                )}
              </div>
              <Toggle
                checked={data.censysEnabled}
                onChange={(checked) => updateField('censysEnabled', checked)}
                disabled={noKey('censys')}
              />
            </div>
            {missingKeyFields('censys')}
            {data.censysEnabled && !noKey('censys') && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.censysWorkers ?? 5}
                    onChange={(e) => updateField('censysWorkers', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.workersHint').replace('{source}', 'Censys').replace('{min}', '1').replace('{max}', '20')}</span>
                </div>
              </div>
            )}
          </div>

          {/* FOFA */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>FOFA</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.fofaDescription')}
                </p>
                {noKey('fofa') && (
                  <div className={`${styles.callout} ${styles.calloutWarning}`}>
                    <Info size={16} />
                    {t('projects.osint.noApiKey').replace('{source}', 'FOFA')}
                  </div>
                )}
              </div>
              <Toggle
                checked={data.fofaEnabled}
                onChange={(checked) => updateField('fofaEnabled', checked)}
                disabled={noKey('fofa')}
              />
            </div>
            {missingKeyFields('fofa')}
            {data.fofaEnabled && !noKey('fofa') && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.maxResults')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.fofaMaxResults}
                    onChange={(e) => updateField('fofaMaxResults', parseInt(e.target.value) || 1000)}
                    min={1}
                    max={10000}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.maxResultsHint').replace('{source}', 'FOFA').replace('{max}', '10 000')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.fofaWorkers ?? 5}
                    onChange={(e) => updateField('fofaWorkers', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.workersHint').replace('{source}', 'FOFA').replace('{min}', '1').replace('{max}', '20')}</span>
                </div>
              </div>
            )}
          </div>

          {/* AlienVault OTX */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>AlienVault OTX</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.otxDescription')}
                  {noKey('otx') && <em> {t('projects.osint.otxLimited')}</em>}
                </p>
              </div>
              <Toggle
                checked={data.otxEnabled}
                onChange={(checked) => updateField('otxEnabled', checked)}
              />
            </div>
            {data.otxEnabled && missingKeyFields('otx')}
            {data.otxEnabled && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.otxWorkers ?? 5}
                    onChange={(e) => updateField('otxWorkers', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.workersHint').replace('{source}', 'OTX').replace('{min}', '1').replace('{max}', '20')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Netlas */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Netlas</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.netlasDescription')}
                </p>
                {noKey('netlas') && (
                  <div className={`${styles.callout} ${styles.calloutWarning}`}>
                    <Info size={16} />
                    {t('projects.osint.noApiKey').replace('{source}', 'Netlas')}
                  </div>
                )}
              </div>
              <Toggle
                checked={data.netlasEnabled}
                onChange={(checked) => updateField('netlasEnabled', checked)}
                disabled={noKey('netlas')}
              />
            </div>
            {missingKeyFields('netlas')}
            {data.netlasEnabled && !noKey('netlas') && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.netlasWorkers ?? 5}
                    onChange={(e) => updateField('netlasWorkers', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.workersHint').replace('{source}', 'Netlas').replace('{min}', '1').replace('{max}', '20')}</span>
                </div>
              </div>
            )}
          </div>

          {/* VirusTotal */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>VirusTotal</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.virusTotalDescription')}
                </p>
                {noKey('virusTotal') && (
                  <div className={`${styles.callout} ${styles.calloutWarning}`}>
                    <Info size={16} />
                    {t('projects.osint.noApiKey').replace('{source}', 'VirusTotal')}
                  </div>
                )}
              </div>
              <Toggle
                checked={data.virusTotalEnabled}
                onChange={(checked) => updateField('virusTotalEnabled', checked)}
                disabled={noKey('virusTotal')}
              />
            </div>
            {missingKeyFields('virusTotal')}
            {data.virusTotalEnabled && !noKey('virusTotal') && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.virusTotalWorkers ?? 3}
                    onChange={(e) => updateField('virusTotalWorkers', parseInt(e.target.value) || 3)}
                    min={1}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.workersHint').replace('{source}', 'VirusTotal').replace('{min}', '1').replace('{max}', '10')}</span>
                </div>
              </div>
            )}
          </div>

          {/* ZoomEye */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>ZoomEye</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.zoomEyeDescription')}
                </p>
                {noKey('zoomEye') && (
                  <div className={`${styles.callout} ${styles.calloutWarning}`}>
                    <Info size={16} />
                    {t('projects.osint.noApiKey').replace('{source}', 'ZoomEye')}
                  </div>
                )}
              </div>
              <Toggle
                checked={data.zoomEyeEnabled}
                onChange={(checked) => updateField('zoomEyeEnabled', checked)}
                disabled={noKey('zoomEye')}
              />
            </div>
            {missingKeyFields('zoomEye')}
            {data.zoomEyeEnabled && !noKey('zoomEye') && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.maxResults')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zoomEyeMaxResults}
                    onChange={(e) => updateField('zoomEyeMaxResults', parseInt(e.target.value) || 1000)}
                    min={1}
                    max={10000}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.maxResultsHint').replace('{source}', 'ZoomEye').replace('{max}', '10 000')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zoomEyeWorkers ?? 5}
                    onChange={(e) => updateField('zoomEyeWorkers', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.workersHint').replace('{source}', 'ZoomEye').replace('{min}', '1').replace('{max}', '20')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Criminal IP */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Criminal IP</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.criminalIpDescription')}
                </p>
                {noKey('criminalIp') && (
                  <div className={`${styles.callout} ${styles.calloutWarning}`}>
                    <Info size={16} />
                    {t('projects.osint.noApiKey').replace('{source}', 'Criminal IP')}
                  </div>
                )}
              </div>
              <Toggle
                checked={data.criminalIpEnabled}
                onChange={(checked) => updateField('criminalIpEnabled', checked)}
                disabled={noKey('criminalIp')}
              />
            </div>
            {missingKeyFields('criminalIp')}
            {data.criminalIpEnabled && !noKey('criminalIp') && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.criminalIpWorkers ?? 5}
                    onChange={(e) => updateField('criminalIpWorkers', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.workersHint').replace('{source}', 'Criminal IP').replace('{min}', '1').replace('{max}', '20')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Uncover */}
          <div className={styles.subSection}>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.osint.uncover')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.osint.uncoverDescription')}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {onRunUncover && data.uncoverEnabled && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onRunUncover() }}
                    className={styles.runPartialButton}
                    title={t('projects.osint.runUncover')}
                  >
                    <Play size={10} /> {t('projects.osint.runPartial')}
                  </button>
                )}
                <Toggle
                  checked={data.uncoverEnabled}
                  onChange={(checked) => updateField('uncoverEnabled', checked)}
                />
              </div>
            </div>
            {data.uncoverEnabled && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.osint.maxResults')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.uncoverMaxResults}
                    onChange={(e) => updateField('uncoverMaxResults', parseInt(e.target.value) || 50000)}
                    min={1}
                    max={50000}
                  />
                  <span className={styles.fieldHint}>{t('projects.osint.uncoverMaxResultsHint')}</span>
                </div>
              </div>
            )}
            {data.uncoverEnabled && (
              <details data-testid="uncover-engine-keys">
                <summary className={styles.disclosureSummary}>
                  {t('projects.osint.engineKeys')}
                  <span className={styles.disclosureMeta}>
                    {keys.loading ? t('projects.osint.checking') : t('projects.osint.enginesReady').replace('{ready}', String(enginesReady)).replace('{total}', String(UNCOVER_ENGINE_KEYS.length))}
                  </span>
                </summary>
                <div className={styles.credentialStack}>
                  {UNCOVER_ENGINE_KEYS.flat().map(name => (
                    <CredentialShortcut key={name} settingsKey={name} keys={keys} optional compact />
                  ))}
                </div>
              </details>
            )}
          </div>


          </>
          )}
        </div>
      )}
    </div>
  )
}
