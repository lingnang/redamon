'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, Link, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { FileImportButton } from '../FileImportButton'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface GauSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

const PROVIDER_OPTIONS = ['wayback', 'commoncrawl', 'otx', 'urlscan']

export function GauSection({ data, updateField, onRun }: GauSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const keys = useCredentialKeys()

  const toggleProvider = (provider: string) => {
    const current = data.gauProviders ?? []
    if (current.includes(provider)) {
      updateField('gauProviders', current.filter(p => p !== provider))
    } else {
      updateField('gauProviders', [...current, provider])
    }
  }

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Link size={16} />
          {t('projects.gau.title')}
          <NodeInfoTooltip section="Gau" />
          <WikiInfoButton target="Gau" />
          <span className={styles.badgePassive}>{t('projects.toolStatus.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.gauEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.gau.run')}
            >
              <Play size={10} /> {t('projects.runPartialRecon')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.gauEnabled}
              onChange={(checked) => updateField('gauEnabled', checked)}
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
            {t('projects.gau.description')}
          </p>

          {data.gauEnabled && (
            <>
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.gau.providers')}</h3>
                <p className={styles.fieldHint}>{t('projects.gau.providersHint')}</p>
                <div className={styles.checkboxGroup}>
                  {PROVIDER_OPTIONS.map(provider => (
                    <label key={provider} className="checkboxLabel">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={(data.gauProviders ?? []).includes(provider)}
                        onChange={() => toggleProvider(provider)}
                      />
                      {provider}
                    </label>
                  ))}
                </div>
                {(data.gauProviders ?? []).includes('urlscan') && (
                  <CredentialShortcut settingsKey="urlscanApiKey" keys={keys} optional />
                )}
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.gau.maxUrls')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.gauMaxUrls}
                    onChange={(e) => updateField('gauMaxUrls', parseInt(e.target.value) || 50000)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.gau.maxUrlsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.gau.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.gauTimeout}
                    onChange={(e) => updateField('gauTimeout', parseInt(e.target.value) || 60)}
                    min={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.gau.timeoutHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.gau.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.gauThreads}
                    onChange={(e) => updateField('gauThreads', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.gau.threadsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.gau.workers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.gauWorkers ?? 10}
                    onChange={(e) => updateField('gauWorkers', parseInt(e.target.value) || 10)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.gau.workersHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.gau.yearRange')}</label>
                  <input
                    type="text"
                    className="textInput"
                    value={(data.gauYearRange ?? []).join(', ')}
                    onChange={(e) => updateField('gauYearRange', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                    placeholder={t('projects.gau.yearRangePlaceholder')}
                  />
                  <span className={styles.fieldHint}>{t('projects.gau.yearRangeHint')}</span>
                </div>
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.gau.verboseOutput')}</span>
                  <p className={styles.toggleDescription}>{t('projects.gau.verboseOutputHint')}</p>
                </div>
                <Toggle
                  checked={data.gauVerbose}
                  onChange={(checked) => updateField('gauVerbose', checked)}
                />
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.gau.blacklistExtensions')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.gau.fileExtensions')}</label>
                  <div className={styles.fileImportWrap}>
                    <input
                      type="text"
                      className="textInput"
                      value={(data.gauBlacklistExtensions ?? []).join(', ')}
                      onChange={(e) => updateField('gauBlacklistExtensions', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                      placeholder={t('projects.gau.fileExtensionsPlaceholder')}
                    />
                    <FileImportButton
                      fieldName="extensions"
                      onImport={(values) => updateField('gauBlacklistExtensions', values)}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.gau.fileExtensionsHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.gau.urlVerification')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.gau.verifyUrls')}</span>
                    <p className={styles.toggleDescription}>{t('projects.gau.verifyUrlsHint')}</p>
                    <TimeEstimate estimate={t('projects.gau.verifyUrlsEstimate')} />
                  </div>
                  <Toggle
                    checked={data.gauVerifyUrls}
                    onChange={(checked) => updateField('gauVerifyUrls', checked)}
                  />
                </div>

                {data.gauVerifyUrls && (
                  <>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.gau.verifyTimeout')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.gauVerifyTimeout}
                          onChange={(e) => updateField('gauVerifyTimeout', parseInt(e.target.value) || 5)}
                          min={1}
                        />
                        <span className={styles.fieldHint}>{t('projects.gau.verifyTimeoutHint')}</span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.gau.verifyRateLimit')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.gauVerifyRateLimit}
                          onChange={(e) => updateField('gauVerifyRateLimit', parseInt(e.target.value) || 100)}
                          min={1}
                        />
                        <span className={styles.fieldHint}>{t('projects.gau.requestsPerSecond')}</span>
                      </div>
                    </div>

                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.gau.verifyThreads')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.gauVerifyThreads}
                          onChange={(e) => updateField('gauVerifyThreads', parseInt(e.target.value) || 50)}
                          min={1}
                          max={100}
                        />
                        <span className={styles.fieldHint}>{t('projects.gau.verifyThreadsHint')}</span>
                      </div>
                    </div>

                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>{t('projects.gau.acceptStatusCodes')}</label>
                      <div className={styles.fileImportWrap}>
                        <input
                          type="text"
                          className="textInput"
                          value={(data.gauVerifyAcceptStatus ?? []).join(', ')}
                          onChange={(e) => updateField('gauVerifyAcceptStatus', e.target.value.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n)))}
                          placeholder="200, 201, 301, 302, 307, 308, 401, 403"
                        />
                        <FileImportButton
                          fieldName={t('projects.gau.statusCodesField')}
                          validator={(t) => /^\d+$/.test(t)}
                          onImport={(values) => updateField('gauVerifyAcceptStatus', values.map(v => parseInt(v)).filter(n => !isNaN(n)))}
                        />
                      </div>
                      <span className={styles.fieldHint}>{t('projects.gau.acceptStatusCodesHint')}</span>
                    </div>

                    <div className={styles.toggleRow}>
                      <div>
                        <span className={styles.toggleLabel}>{t('projects.gau.detectHttpMethods')}</span>
                        <p className={styles.toggleDescription}>{t('projects.gau.detectHttpMethodsHint')}</p>
                        <TimeEstimate estimate={t('projects.gau.detectHttpMethodsEstimate')} />
                      </div>
                      <Toggle
                        checked={data.gauDetectMethods}
                        onChange={(checked) => updateField('gauDetectMethods', checked)}
                      />
                    </div>

                    {data.gauDetectMethods && (
                      <div className={styles.fieldRow}>
                        <div className={styles.fieldGroup}>
                          <label className={styles.fieldLabel}>{t('projects.gau.methodDetectTimeout')}</label>
                          <input
                            type="number"
                            className="textInput"
                            value={data.gauMethodDetectTimeout}
                            onChange={(e) => updateField('gauMethodDetectTimeout', parseInt(e.target.value) || 5)}
                            min={1}
                          />
                          <span className={styles.fieldHint}>{t('projects.gau.secondsPerOptions')}</span>
                        </div>
                        <div className={styles.fieldGroup}>
                          <label className={styles.fieldLabel}>{t('projects.gau.methodDetectRateLimit')}</label>
                          <input
                            type="number"
                            className="textInput"
                            value={data.gauMethodDetectRateLimit}
                            onChange={(e) => updateField('gauMethodDetectRateLimit', parseInt(e.target.value) || 50)}
                            min={1}
                          />
                          <span className={styles.fieldHint}>{t('projects.gau.requestsPerSecond')}</span>
                        </div>
                        <div className={styles.fieldGroup}>
                          <label className={styles.fieldLabel}>{t('projects.gau.methodDetectThreads')}</label>
                          <input
                            type="number"
                            className="textInput"
                            value={data.gauMethodDetectThreads}
                            onChange={(e) => updateField('gauMethodDetectThreads', parseInt(e.target.value) || 25)}
                            min={1}
                          />
                          <span className={styles.fieldHint}>{t('projects.gau.concurrentThreads')}</span>
                        </div>
                      </div>
                    )}

                    <div className={styles.toggleRow}>
                      <div>
                        <span className={styles.toggleLabel}>{t('projects.gau.filterDeadEndpoints')}</span>
                        <p className={styles.toggleDescription}>{t('projects.gau.filterDeadEndpointsHint')}</p>
                      </div>
                      <Toggle
                        checked={data.gauFilterDeadEndpoints}
                        onChange={(checked) => updateField('gauFilterDeadEndpoints', checked)}
                      />
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
