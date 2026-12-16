'use client'

import { useState } from 'react'
import { ChevronDown, Play, Zap } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { FileImportButton } from '../FileImportButton'
import { numericDefault } from '../formDefaults'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface KiterunnerSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function KiterunnerSection({ data, updateField, onRun }: KiterunnerSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Zap size={16} />
          {t('projects.kiterunner.title')}
          <NodeInfoTooltip section="Kiterunner" />
          <WikiInfoButton target="Kiterunner" />
          <span className={styles.badgeActive}>{t('projects.kiterunner.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.kiterunnerEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.kiterunner.run')}
            >
              <Play size={10} /> {t('projects.kiterunner.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.kiterunnerEnabled}
              onChange={(checked) => updateField('kiterunnerEnabled', checked)}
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
            {t('projects.kiterunner.description')}
          </p>

          {data.kiterunnerEnabled && (
            <>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.kiterunner.wordlist')}</label>
                <select
                  className="select"
                  value={data.kiterunnerWordlists[0] || 'routes-large'}
                  onChange={(e) => updateField('kiterunnerWordlists', [e.target.value])}
                >
                  <option value="routes-large">{t('projects.kiterunner.routesLarge')}</option>
                  <option value="routes-small">{t('projects.kiterunner.routesSmall')}</option>
                </select>
                <span className={styles.fieldHint}>{t('projects.kiterunner.wordlistHint')}</span>
                <TimeEstimate estimate={t('projects.kiterunner.wordlistEstimate')} />
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.rateLimit')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.kiterunnerRateLimit}
                    onChange={(e) => updateField('kiterunnerRateLimit', parseInt(e.target.value) || 100)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.kiterunner.rateLimitHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.connections')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.kiterunnerConnections}
                    onChange={(e) => updateField('kiterunnerConnections', parseInt(e.target.value) || 100)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.kiterunner.connectionsHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.kiterunnerTimeout}
                    onChange={(e) => updateField('kiterunnerTimeout', parseInt(e.target.value) || 10)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.kiterunner.timeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.scanTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.kiterunnerScanTimeout}
                    onChange={(e) => updateField('kiterunnerScanTimeout', parseInt(e.target.value) || 1000)}
                    min={60}
                  />
                  <span className={styles.fieldHint}>{t('projects.kiterunner.scanTimeoutHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.kiterunnerThreads}
                    onChange={(e) => updateField('kiterunnerThreads', parseInt(e.target.value) || 50)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.kiterunner.threadsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.parallelism')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.kiterunnerParallelism ?? numericDefault('kiterunnerParallelism')}
                    onChange={(e) => updateField('kiterunnerParallelism', parseInt(e.target.value) || numericDefault('kiterunnerParallelism'))}
                    min={1}
                    max={5}
                  />
                  <span className={styles.fieldHint}>{t('projects.kiterunner.parallelismHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.minContentLength')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.kiterunnerMinContentLength}
                    onChange={(e) => updateField('kiterunnerMinContentLength', parseInt(e.target.value) || 0)}
                    min={0}
                  />
                  <span className={styles.fieldHint}>{t('projects.kiterunner.minContentLengthHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.kiterunner.statusCodeFilters')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.ignoreStatusCodes')}</label>
                  <div className={styles.fileImportWrap}>
                    <input
                      type="text"
                      className="textInput"
                      value={(data.kiterunnerIgnoreStatus ?? []).join(', ')}
                      onChange={(e) => updateField('kiterunnerIgnoreStatus', e.target.value.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n)))}
                      placeholder={t('projects.kiterunner.ignorePlaceholder')}
                    />
                    <FileImportButton
                      fieldName={t('projects.kiterunner.statusCodes')}
                      validator={(t) => /^\d+$/.test(t)}
                      onImport={(values) => updateField('kiterunnerIgnoreStatus', values.map(v => parseInt(v)).filter(n => !isNaN(n)))}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.kiterunner.blacklistHint')}</span>
                </div>
                <div className={styles.fieldGroup} style={{ marginTop: '1rem' }}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.matchStatusCodes')}</label>
                  <div className={styles.fileImportWrap}>
                    <input
                      type="text"
                      className="textInput"
                      value={(data.kiterunnerMatchStatus ?? []).join(', ')}
                      onChange={(e) => updateField('kiterunnerMatchStatus', e.target.value.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n)))}
                      placeholder={t('projects.kiterunner.matchPlaceholder')}
                    />
                    <FileImportButton
                      fieldName={t('projects.kiterunner.statusCodes')}
                      validator={(t) => /^\d+$/.test(t)}
                      onImport={(values) => updateField('kiterunnerMatchStatus', values.map(v => parseInt(v)).filter(n => !isNaN(n)))}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.kiterunner.whitelistHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.kiterunner.customHeaders')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.kiterunner.requestHeaders')}</label>
                  <div className={styles.fileImportWrap}>
                    <textarea
                      className="textarea"
                      value={(data.kiterunnerHeaders ?? []).join('\n')}
                      onChange={(e) => updateField('kiterunnerHeaders', e.target.value.split('\n').filter(Boolean))}
                      placeholder={t('projects.kiterunner.headersPlaceholder')}
                      rows={3}
                    />
                    <FileImportButton
                      variant="textarea"
                      fieldName={t('projects.kiterunner.requestHeaders')}
                      onImport={(values) => updateField('kiterunnerHeaders', values)}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.kiterunner.authTokensHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.kiterunner.methodDetection')}</h3>
                <p className={styles.fieldHint}>{t('projects.kiterunner.methodDetectionHint')}</p>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.kiterunner.detectMethods')}</span>
                    <p className={styles.toggleDescription}>{t('projects.kiterunner.detectMethodsHint')}</p>
                    <TimeEstimate estimate={t('projects.kiterunner.detectEstimate')} />
                  </div>
                  <Toggle
                    checked={data.kiterunnerDetectMethods}
                    onChange={(checked) => updateField('kiterunnerDetectMethods', checked)}
                  />
                </div>

                {data.kiterunnerDetectMethods && (
                  <>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>{t('projects.kiterunner.detectionMode')}</label>
                      <select
                        className="select"
                        value={data.kiterunnerMethodDetectionMode}
                        onChange={(e) => updateField('kiterunnerMethodDetectionMode', e.target.value)}
                      >
                        <option value="bruteforce">{t('projects.kiterunner.bruteforceMode')}</option>
                        <option value="options">{t('projects.kiterunner.optionsMode')}</option>
                      </select>
                      <span className={styles.fieldHint}>{t('projects.kiterunner.detectionModeHint')}</span>
                    </div>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>{t('projects.kiterunner.bruteforceMethods')}</label>
                      <input
                        type="text"
                        className="textInput"
                        value={(data.kiterunnerBruteforceMethods ?? []).join(', ')}
                        onChange={(e) =>
                          updateField(
                            'kiterunnerBruteforceMethods',
                            e.target.value.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
                          )
                        }
                        placeholder={t('projects.kiterunner.bruteforceMethodsPlaceholder')}
                      />
                      <span className={styles.fieldHint}>{t('projects.kiterunner.bruteforceMethodsHint')}</span>
                    </div>
                    <div className={styles.fieldRow} style={{ marginTop: '0.75rem' }}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.kiterunner.methodDetectTimeout')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.kiterunnerMethodDetectTimeout}
                          onChange={(e) => updateField('kiterunnerMethodDetectTimeout', parseInt(e.target.value) || 5)}
                          min={1}
                        />
                        <span className={styles.fieldHint}>{t('projects.kiterunner.secondsPerRequest')}</span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.kiterunner.methodDetectRateLimit')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.kiterunnerMethodDetectRateLimit}
                          onChange={(e) => updateField('kiterunnerMethodDetectRateLimit', parseInt(e.target.value) || 50)}
                          min={1}
                        />
                        <span className={styles.fieldHint}>{t('projects.kiterunner.requestsPerSecond')}</span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.kiterunner.methodDetectThreads')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.kiterunnerMethodDetectThreads}
                          onChange={(e) => updateField('kiterunnerMethodDetectThreads', parseInt(e.target.value) || 25)}
                          min={1}
                        />
                        <span className={styles.fieldHint}>{t('projects.kiterunner.concurrentThreads')}</span>
                      </div>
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
