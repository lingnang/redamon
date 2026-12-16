'use client'

import { useState } from 'react'
import { ChevronDown, Play, Radar } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { FileImportButton } from '../FileImportButton'
import { numericDefault } from '../formDefaults'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface ZapAjaxSpiderSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function ZapAjaxSpiderSection({ data, updateField, onRun }: ZapAjaxSpiderSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Radar size={16} />
          {t('projects.zapAjaxSpider.title')}
          <NodeInfoTooltip section="ZapAjaxSpider" />
          <WikiInfoButton target="ZapAjaxSpider" />
          <span className={styles.badgeActive}>{t('projects.zapAjaxSpider.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.zapAjaxSpiderEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.zapAjaxSpider.run')}
            >
              <Play size={10} /> {t('projects.zapAjaxSpider.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.zapAjaxSpiderEnabled}
              onChange={(checked) => updateField('zapAjaxSpiderEnabled', checked)}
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
            {t('projects.zapAjaxSpider.description')}
          </p>

          {data.zapAjaxSpiderEnabled && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.seedMode')}</label>
                  <select
                    className="select"
                    value={data.zapAjaxSpiderSeedMode}
                    onChange={(e) => updateField('zapAjaxSpiderSeedMode', e.target.value)}
                  >
                    <option value="base_urls">{t('projects.zapAjaxSpider.baseUrlsOnly')}</option>
                    <option value="base_urls_and_endpoints">{t('projects.zapAjaxSpider.baseUrlsAndEndpoints')}</option>
                  </select>
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.seedHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.browser')}</label>
                  <select
                    className="select"
                    value={data.zapAjaxSpiderBrowserId}
                    onChange={(e) => updateField('zapAjaxSpiderBrowserId', e.target.value)}
                  >
                    <option value="firefox-headless">firefox-headless</option>
                    <option value="chrome-headless">chrome-headless</option>
                    <option value="firefox">firefox</option>
                  </select>
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.headlessHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.maxDuration')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderMaxDuration}
                    onChange={(e) => updateField('zapAjaxSpiderMaxDuration', parseInt(e.target.value) || 10)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.maxDurationHint')}</span>
                  <TimeEstimate estimate={t('projects.zapAjaxSpider.durationEstimate')} />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.parallelism')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderParallelism}
                    onChange={(e) => updateField('zapAjaxSpiderParallelism', parseInt(e.target.value) || 3)}
                    min={1}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.parallelismHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.maxSeeds')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderMaxSeeds}
                    onChange={(e) => updateField('zapAjaxSpiderMaxSeeds', parseInt(e.target.value) || 250)}
                    min={1}
                    max={100000}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.maxSeedsHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.maxCrawlDepth')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderMaxCrawlDepth}
                    onChange={(e) => updateField('zapAjaxSpiderMaxCrawlDepth', parseInt(e.target.value) || 5)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.maxCrawlDepthHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.maxCrawlStates')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderMaxCrawlStates}
                    onChange={(e) => updateField('zapAjaxSpiderMaxCrawlStates', parseInt(e.target.value) || 0)}
                    min={0}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.maxCrawlStatesHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.numberBrowsers')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderNumberOfBrowsers}
                    onChange={(e) => updateField('zapAjaxSpiderNumberOfBrowsers', parseInt(e.target.value) || 1)}
                    min={1}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.numberBrowsersHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.maxUrls')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderMaxUrls}
                    onChange={(e) => updateField('zapAjaxSpiderMaxUrls', parseInt(e.target.value) || numericDefault('zapAjaxSpiderMaxUrls'))}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.maxUrlsHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.eventWait')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderEventWait}
                    onChange={(e) => updateField('zapAjaxSpiderEventWait', parseInt(e.target.value) || 1000)}
                    min={0}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.eventWaitHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.reloadWait')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.zapAjaxSpiderReloadWait}
                    onChange={(e) => updateField('zapAjaxSpiderReloadWait', parseInt(e.target.value) || 1000)}
                    min={0}
                  />
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.reloadWaitHint')}</span>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.scopeCheck')}</label>
                <select
                  className="select"
                  value={data.zapAjaxSpiderScopeCheck}
                  onChange={(e) => updateField('zapAjaxSpiderScopeCheck', e.target.value)}
                >
                  <option value="Strict">{t('projects.zapAjaxSpider.strict')}</option>
                  <option value="Flexible">{t('projects.zapAjaxSpider.flexible')}</option>
                </select>
                <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.scopeCheckHint')}</span>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.zapAjaxSpider.browserInteraction')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.zapAjaxSpider.clickDefaultElements')}</span>
                    <p className={styles.toggleDescription}>{t('projects.zapAjaxSpider.clickDefaultElementsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.zapAjaxSpiderClickDefaultElems}
                    onChange={(checked) => updateField('zapAjaxSpiderClickDefaultElems', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.zapAjaxSpider.clickElementsOnce')}</span>
                    <p className={styles.toggleDescription}>{t('projects.zapAjaxSpider.clickElementsOnceHint')}</p>
                  </div>
                  <Toggle
                    checked={data.zapAjaxSpiderClickElemsOnce}
                    onChange={(checked) => updateField('zapAjaxSpiderClickElemsOnce', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.zapAjaxSpider.randomInputs')}</span>
                    <p className={styles.toggleDescription}>{t('projects.zapAjaxSpider.randomInputsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.zapAjaxSpiderRandomInputs}
                    onChange={(checked) => updateField('zapAjaxSpiderRandomInputs', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.zapAjaxSpider.logoutAvoidance')}</span>
                    <p className={styles.toggleDescription}>{t('projects.zapAjaxSpider.logoutAvoidanceHint')}</p>
                  </div>
                  <Toggle
                    checked={data.zapAjaxSpiderLogoutAvoidance}
                    onChange={(checked) => updateField('zapAjaxSpiderLogoutAvoidance', checked)}
                  />
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.zapAjaxSpider.customHeadersCookies')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.requestHeaderLines')}</label>
                  <div className={styles.fileImportWrap}>
                    <textarea
                      className="textarea"
                      value={(data.zapAjaxSpiderCustomHeaders ?? []).join('\n')}
                      onChange={(e) => updateField('zapAjaxSpiderCustomHeaders', e.target.value.split('\n').filter(Boolean))}
                      placeholder={t('projects.zapAjaxSpider.headersPlaceholder')}
                      rows={4}
                    />
                    <FileImportButton
                      variant="textarea"
                      fieldName={t('projects.zapAjaxSpider.requestHeaderLines')}
                      onImport={(values) => updateField('zapAjaxSpiderCustomHeaders', values)}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.headersHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.zapAjaxSpider.excludePatterns')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.zapAjaxSpider.urlPatternsExclude')}</label>
                  <div className={styles.fileImportWrap}>
                    <textarea
                      className="textarea"
                      value={(data.zapAjaxSpiderExcludePatterns ?? []).join('\n')}
                      onChange={(e) => updateField('zapAjaxSpiderExcludePatterns', e.target.value.split('\n').filter(Boolean))}
                      placeholder={t('projects.zapAjaxSpider.excludePlaceholder')}
                      rows={5}
                    />
                    <FileImportButton
                      variant="textarea"
                      fieldName={t('projects.zapAjaxSpider.excludePatterns')}
                      onImport={(values) => updateField('zapAjaxSpiderExcludePatterns', values)}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.zapAjaxSpider.excludeHint')}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
