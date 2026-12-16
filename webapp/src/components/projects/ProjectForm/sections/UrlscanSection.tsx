'use client'

import { useState } from 'react'
import { ChevronDown, Globe, Info, Play, ShieldCheck } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface UrlscanSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

// Each use site keeps its literal `updateField('<column>', …)` call: the
// registry parity test finds a field's form input by that call.
function UrlscanToggle({ checked, onChange, label, description, hint }: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description: string
  hint?: string
}) {
  return (
    <div className={styles.toggleRow}>
      <div>
        <span className={styles.toggleLabel}>{label}</span>
        <p className={styles.toggleDescription}>{description}</p>
        {hint && <p className={`${styles.toggleDescription} ${styles.iconNote}`}><Info size={12} /><span>{hint}</span></p>}
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  )
}

export function UrlscanSection({ data, updateField, onRun }: UrlscanSectionProps) {
  const [isOpen, setIsOpen] = useState(true)
  const { t } = useI18n()
  // In a collaborator's form these are the project owner's keys, whose scans these are (step 5.7).
  const keys = useCredentialKeys()
  const hasApiKey = keys.isSet('urlscanApiKey')

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Globe size={16} />
          {t('projects.urlscan.title')}
          <NodeInfoTooltip section="Urlscan" />
          <WikiInfoButton target="Urlscan" />
          <span className={styles.badgePassive}>{t('projects.urlscan.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.urlscanEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.urlscan.title')}
            >
              <Play size={10} /> {t('projects.urlscan.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.urlscanEnabled}
              onChange={(checked) => updateField('urlscanEnabled', checked)}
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
            {t('projects.urlscan.description')}
          </p>

          <div className={`${styles.callout} ${styles.calloutInfo}`}>
            <Info size={16} />
            {hasApiKey
              ? t('projects.urlscan.keyConfigured')
              : t('projects.urlscan.noKey')}
          </div>
          <CredentialShortcut settingsKey="urlscanApiKey" keys={keys} optional />

          {data.urlscanEnabled && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.urlscan.maxResults')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.urlscanMaxResults}
                    onChange={(e) => updateField('urlscanMaxResults', parseInt(e.target.value) || 10000)}
                    min={1}
                    max={50000}
                  />
                  <span className={styles.fieldHint}>
                    {t('projects.urlscan.maxResultsHint')}
                  </span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.urlscan.maxSearches')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.urlscanMaxSearches ?? 60}
                    onChange={(e) => updateField('urlscanMaxSearches', parseInt(e.target.value) || 60)}
                    min={1}
                    max={1000}
                  />
                  <span className={styles.fieldHint}>
                    {t('projects.urlscan.maxSearchesHint')}
                  </span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.urlscan.scanNamesAge')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.urlscanInjectMaxAgeDays ?? 90}
                    onChange={(e) => updateField('urlscanInjectMaxAgeDays', parseInt(e.target.value) || 90)}
                    min={1}
                    max={3650}
                  />
                  <span className={styles.fieldHint}>
                    {t('projects.urlscan.scanNamesAgeHint')}
                  </span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.urlscan.maxInjectedHosts')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.urlscanMaxInjectedHosts ?? 200}
                    onChange={(e) => {
                      const n = parseInt(e.target.value)
                      updateField('urlscanMaxInjectedHosts', Number.isNaN(n) ? 200 : n)
                    }}
                    min={0}
                    max={5000}
                  />
                  <span className={styles.fieldHint}>
                    {t('projects.urlscan.maxInjectedHostsHint')}
                  </span>
                </div>
              </div>

              <UrlscanToggle
                checked={data.urlscanRedirectSearch ?? false}
                onChange={(checked) => updateField('urlscanRedirectSearch', checked)}
                label={t('projects.urlscan.outboundRedirects')}
                description={t('projects.urlscan.outboundRedirectsDescription')}
                hint={t('projects.urlscan.oneSearchPerDomain')}
              />

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.urlscan.leakDetection')}</h3>
                <div className={`${styles.callout} ${styles.calloutInfo}`}>
                  <ShieldCheck size={16} />
                  {t('projects.urlscan.neverOpenLinks')}
                </div>
                <UrlscanToggle
                  checked={data.urlscanLeakedLinks ?? true}
                  onChange={(checked) => updateField('urlscanLeakedLinks', checked)}
                  label={t('projects.urlscan.oneTimeLinks')}
                  description={t('projects.urlscan.oneTimeLinksDescription')}
                />
                <UrlscanToggle
                  checked={data.urlscanSecretsInUrls ?? true}
                  onChange={(checked) => updateField('urlscanSecretsInUrls', checked)}
                  label={t('projects.urlscan.secretsInUrls')}
                  description={t('projects.urlscan.secretsInUrlsDescription')}
                />
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.urlscan.exposedFiles')}</h3>
                <UrlscanToggle
                  checked={data.urlscanSensitiveFiles ?? true}
                  onChange={(checked) => updateField('urlscanSensitiveFiles', checked)}
                  label={t('projects.urlscan.sensitiveFiles')}
                  description={t('projects.urlscan.sensitiveFilesDescription')}
                  hint={data.routeExposureEnabled
                    ? t('projects.urlscan.routeExposureOnline')
                    : t('projects.urlscan.enableRouteExposure')}
                />
                <UrlscanToggle
                  checked={data.urlscanDocumentLinks ?? true}
                  onChange={(checked) => updateField('urlscanDocumentLinks', checked)}
                  label={t('projects.urlscan.documentLinks')}
                  description={t('projects.urlscan.documentLinksDescription')}
                />
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.urlscan.problemPages')}</h3>
                <UrlscanToggle
                  checked={data.urlscanTakeoverPages ?? true}
                  onChange={(checked) => updateField('urlscanTakeoverPages', checked)}
                  label={t('projects.urlscan.takeoverPages')}
                  description={t('projects.urlscan.takeoverPagesDescription')}
                  hint={data.subdomainTakeoverEnabled
                    ? t('projects.urlscan.takeoverOn')
                    : t('projects.urlscan.takeoverOff')}
                />
                <UrlscanToggle
                  checked={data.urlscanProblemPages ?? true}
                  onChange={(checked) => updateField('urlscanProblemPages', checked)}
                  label={t('projects.urlscan.problemPagesTitles')}
                  description={t('projects.urlscan.problemPagesDescription')}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
