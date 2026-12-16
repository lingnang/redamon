'use client'

import { useState } from 'react'
import { ChevronDown, Globe, Info, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface OriginDiscoverySectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

// Scanner sources this module reuses (each needs its own key) + the two net-new
// passive-DNS keys. null = still checking (F6/G6 loading state).
interface KeyStatus {
  shodan: boolean
  censys: boolean
  fofa: boolean
  zoomEye: boolean
  otx: boolean
  virusTotal: boolean
  securitytrails: boolean
  viewdns: boolean
  urlscan: boolean
}

/** The stored keys each source needs; Censys needs both of its two. */
const SCANNER_KEYS: Record<keyof KeyStatus, string[]> = {
  shodan: ['shodanApiKey'],
  censys: ['censysApiToken', 'censysOrgId'],
  fofa: ['fofaApiKey'],
  zoomEye: ['zoomEyeApiKey'],
  otx: ['otxApiKey'],
  virusTotal: ['virusTotalApiKey'],
  securitytrails: ['securitytrailsApiKey'],
  viewdns: ['viewdnsApiKey'],
  urlscan: ['urlscanApiKey'],
}

export function OriginDiscoverySection({ data, updateField, onRun }: OriginDiscoverySectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  // In a collaborator's form these are the project owner's keys, whose scans these are (step 5.7).
  const keys = useCredentialKeys()
  // A failed read answers "no keys" rather than flickering: the keyless group still works.
  const keyStatus: KeyStatus | null = keys.loading ? null : Object.fromEntries(
    (Object.keys(SCANNER_KEYS) as Array<keyof KeyStatus>).map(k => [k, SCANNER_KEYS[k].every(name => keys.isSet(name))]),
  ) as unknown as KeyStatus
  /** The inline editors for the keys a source is still missing; a saved one leaves the list. */
  const missingKeyFields = (sources: Array<keyof KeyStatus>) => {
    const names = sources.flatMap(s => SCANNER_KEYS[s]).filter(name => !keys.isSet(name))
    if (!keyStatus || names.length === 0) return null
    return (
      <div className={styles.credentialStack} style={{ marginTop: '6px' }}>
        {names.map(name => <CredentialShortcut key={name} settingsKey={name} keys={keys} optional compact />)}
      </div>
    )
  }

  // OTX is intentionally NOT here: its passive-DNS endpoint works without a key
  // (a key only raises the rate limit), so it is never "skipped for want of a key".
  const keyRequiredScanners: Array<[keyof KeyStatus, string]> = [
    ['shodan', 'Shodan'], ['censys', 'Censys'], ['fofa', 'FOFA'],
    ['zoomEye', 'ZoomEye'], ['virusTotal', 'VirusTotal'],
  ]
  const liveScanners = keyStatus ? keyRequiredScanners.filter(([k]) => keyStatus[k]).map(([, n]) => n) : []
  const missingScanners = keyStatus ? keyRequiredScanners.filter(([k]) => !keyStatus[k]).map(([, n]) => n) : []

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Globe size={16} />
          {t('projects.originDiscovery.title')}
          <NodeInfoTooltip section="OriginDiscovery" />
          <WikiInfoButton target="OriginDiscovery" />
          <span className={styles.badgePassive}>{t('projects.originDiscovery.passive')}</span>
          <span className={styles.badgeActive}>{t('projects.originDiscovery.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.originDiscoveryEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.originDiscovery.runTitle')}
            >
              <Play size={10} /> {t('projects.originDiscovery.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.originDiscoveryEnabled}
              onChange={(checked) => updateField('originDiscoveryEnabled', checked)}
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
            {t('projects.originDiscovery.description')}
          </p>
          {data.httpxEnabled === false && (
            <p className={`${styles.fieldHint} ${styles.iconNote}`}>
              <Info size={12} />
              <span>
                {t('projects.originDiscovery.httpxOff')}
              </span>
            </p>
          )}

          {data.originDiscoveryEnabled && (
          <>
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.originDiscovery.sourceGroups')}</h3>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.originDiscovery.keylessSources')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.originDiscovery.keylessDescription')}
                </p>
              </div>
              <Toggle
                checked={data.originDiscoveryKeyless}
                onChange={(checked) => updateField('originDiscoveryKeyless', checked)}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.originDiscovery.internetScanners')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.originDiscovery.internetScannersDescription')}
                </p>
                {data.originDiscoveryScanners && (
                  <p className={styles.fieldHint} style={{ marginTop: '4px' }}>
                    {keyStatus === null ? t('projects.originDiscovery.checkingKeys') : (
                      <>{t('projects.originDiscovery.liveNow')} {liveScanners.length ? liveScanners.join(', ') : t('projects.originDiscovery.none')}; {t('projects.originDiscovery.otxNoKey')}
                      {missingScanners.length ? ` ${t('projects.originDiscovery.noKeySkipped')}: ${missingScanners.join(', ')}. ${t('projects.originDiscovery.addKeysBelow')}` : ''}</>
                    )}
                  </p>
                )}
                {data.originDiscoveryScanners && missingKeyFields(keyRequiredScanners.map(([k]) => k))}
              </div>
              <Toggle
                checked={data.originDiscoveryScanners}
                onChange={(checked) => updateField('originDiscoveryScanners', checked)}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.originDiscovery.passiveDns')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.originDiscovery.passiveDnsDescription')}
                </p>
                {data.originDiscoveryPassiveDns && (
                  <p className={styles.fieldHint} style={{ marginTop: '4px' }}>
                    {keyStatus === null ? 'Checking configured keys...' : (
                      <>{t('projects.originDiscovery.securityTrails')} {keyStatus.securitytrails ? t('projects.originDiscovery.liveKeySet') : t('projects.originDiscovery.noKeySkipped')}, ViewDNS {keyStatus.viewdns ? t('projects.originDiscovery.liveKeySet') : t('projects.originDiscovery.noKeySkipped')}. 
                      {(!keyStatus.securitytrails || !keyStatus.viewdns) ? ` ${t('projects.originDiscovery.addKeysBelow')}.` : ''}</>
                    )}
                  </p>
                )}
                {data.originDiscoveryPassiveDns && missingKeyFields(['securitytrails', 'viewdns'])}
              </div>
              <Toggle
                checked={data.originDiscoveryPassiveDns}
                onChange={(checked) => updateField('originDiscoveryPassiveDns', checked)}
              />
            </div>

            <div className={styles.toggleRow} style={data.urlscanEnabled ? undefined : { opacity: 0.5 }}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.originDiscovery.urlscanHistory')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.originDiscovery.urlscanDescription')}{!data.urlscanEnabled && ` ${t('projects.originDiscovery.urlscanDisabled')}`}
                </p>
                {data.urlscanEnabled && (data.originDiscoveryUrlscan ?? true) && (
                  <p className={styles.fieldHint} style={{ marginTop: '4px' }}>
                    {keyStatus === null ? t('projects.originDiscovery.checkingKeys') : keyStatus.urlscan
                      ? t('projects.originDiscovery.urlscanKeySet')
                      : t('projects.originDiscovery.urlscanNoKey')}
                  </p>
                )}
                {data.urlscanEnabled && (data.originDiscoveryUrlscan ?? true) && missingKeyFields(['urlscan'])}
              </div>
              <Toggle
                checked={data.originDiscoveryUrlscan ?? true}
                onChange={(checked) => updateField('originDiscoveryUrlscan', checked)}
                disabled={!data.urlscanEnabled}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.originDiscovery.tuning')}</h3>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.originDiscovery.confidenceThreshold')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.originDiscoveryThreshold ?? 60}
                  onChange={(e) => updateField('originDiscoveryThreshold', parseInt(e.target.value) || 60)}
                  min={0}
                  max={100}
                />
                <span className={styles.fieldHint}>{t('projects.originDiscovery.confidenceHint')}</span>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.originDiscovery.maxCandidates')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.originDiscoveryMaxCandidates ?? 25}
                  onChange={(e) => updateField('originDiscoveryMaxCandidates', parseInt(e.target.value) || 25)}
                  min={1}
                  max={200}
                />
                <span className={styles.fieldHint}>{t('projects.originDiscovery.maxCandidatesHint')}</span>
              </div>
            </div>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.originDiscovery.maxSearchCalls')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.originDiscoveryMaxSearchCalls ?? 50}
                  onChange={(e) => updateField('originDiscoveryMaxSearchCalls', parseInt(e.target.value) || 50)}
                  min={0}
                  max={500}
                />
                <span className={styles.fieldHint}>{t('projects.originDiscovery.searchBudgetHint')}</span>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.originDiscovery.workers')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.originDiscoveryWorkers ?? 10}
                  onChange={(e) => updateField('originDiscoveryWorkers', parseInt(e.target.value) || 10)}
                  min={1}
                  max={30}
                />
                <span className={styles.fieldHint}>{t('projects.originDiscovery.workersHint')}</span>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.originDiscovery.timeout')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.originDiscoveryTimeout ?? 10}
                  onChange={(e) => updateField('originDiscoveryTimeout', parseInt(e.target.value) || 10)}
                  min={1}
                  max={60}
                />
                <span className={styles.fieldHint}>{t('projects.originDiscovery.timeoutHint')}</span>
              </div>
            </div>
          </div>
          </>
          )}
        </div>
      )}
    </div>
  )
}
