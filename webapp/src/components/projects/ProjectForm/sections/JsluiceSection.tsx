'use client'

import { useState } from 'react'
import { ChevronDown, Code, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { RegistryFields } from '../RegistryFields'
import { numericDefault } from '../formDefaults'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface JsluiceSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function JsluiceSection({ data, updateField, onRun }: JsluiceSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Code size={16} />
          {t('projects.jsluice.title')}
          <NodeInfoTooltip section="Jsluice" />
          <WikiInfoButton target="Jsluice" />
          <span className={styles.badgeActive}>{t('projects.jsluice.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.jsluiceEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.jsluice.runTitle')}
            >
              <Play size={10} /> {t('projects.jsluice.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.jsluiceEnabled}
              onChange={(checked) => updateField('jsluiceEnabled', checked)}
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
            {t('projects.jsluice.description')}
          </p>

          {data.jsluiceEnabled && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.jsluice.maxFiles')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.jsluiceMaxFiles}
                    onChange={(e) => updateField('jsluiceMaxFiles', parseInt(e.target.value) || 10000)}
                    min={1}
                    max={10000}
                  />
                  <span className={styles.fieldHint}>{t('projects.jsluice.maxFilesHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.jsluice.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.jsluiceTimeout}
                    onChange={(e) => updateField('jsluiceTimeout', parseInt(e.target.value) || 300)}
                    min={30}
                  />
                  <span className={styles.fieldHint}>{t('projects.jsluice.timeoutHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.jsluice.concurrency')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.jsluiceConcurrency}
                    onChange={(e) => updateField('jsluiceConcurrency', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.jsluice.concurrencyHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.jsluice.parallelism')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.jsluiceParallelism ?? numericDefault('jsluiceParallelism')}
                    onChange={(e) => updateField('jsluiceParallelism', parseInt(e.target.value) || numericDefault('jsluiceParallelism'))}
                    min={1}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.jsluice.parallelismHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.jsluice.extractionModes')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.jsluice.extractUrls')}</span>
                    <p className={styles.toggleDescription}>{t('projects.jsluice.extractUrlsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.jsluiceExtractUrls}
                    onChange={(checked) => updateField('jsluiceExtractUrls', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.jsluice.extractSecrets')}</span>
                    <p className={styles.toggleDescription}>{t('projects.jsluice.extractSecretsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.jsluiceExtractSecrets}
                    onChange={(checked) => updateField('jsluiceExtractSecrets', checked)}
                  />
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.jsluice.urlVerification')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.jsluice.verifyUrls')}</span>
                    <p className={styles.toggleDescription}>{t('projects.jsluice.verifyUrlsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.jsluiceVerifyUrls ?? true}
                    onChange={(checked) => updateField('jsluiceVerifyUrls', checked)}
                  />
                </div>

                {(data.jsluiceVerifyUrls ?? true) && (
                  <>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.jsluice.verifyThreads')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.jsluiceVerifyThreads ?? 50}
                          onChange={(e) => updateField('jsluiceVerifyThreads', parseInt(e.target.value) || 50)}
                          min={1}
                          max={500}
                        />
                        <span className={styles.fieldHint}>{t('projects.jsluice.verifyThreadsHint')}</span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.jsluice.verifyRate')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.jsluiceVerifyRateLimit ?? 50}
                          onChange={(e) => updateField('jsluiceVerifyRateLimit', parseInt(e.target.value) || 50)}
                          min={1}
                          max={1000}
                        />
                        <span className={styles.fieldHint}>{t('projects.jsluice.verifyRateHint')}</span>
                      </div>
                    </div>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.jsluice.verifyTimeout')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={data.jsluiceVerifyTimeout ?? 5}
                          onChange={(e) => updateField('jsluiceVerifyTimeout', parseInt(e.target.value) || 5)}
                          min={1}
                          max={60}
                        />
                        <span className={styles.fieldHint}>{t('projects.jsluice.verifyTimeoutHint')}</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          <RegistryFields
            keys={['jsluiceExcludePatterns', 'jsluiceVerifyAcceptStatus']}
            data={data}
            updateField={updateField}
            title={t('projects.jsluice.advanced')}
            description={t('projects.jsluice.advancedDescription')}
          />
        </div>
      )}
    </div>
  )
}
