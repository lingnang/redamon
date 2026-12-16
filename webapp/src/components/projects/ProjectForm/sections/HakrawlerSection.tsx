'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { Bug, ChevronDown, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { FileImportButton } from '../FileImportButton'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { numericDefault } from '../formDefaults'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface HakrawlerSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function HakrawlerSection({ data, updateField, onRun }: HakrawlerSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const jevStatus = useHasJevProvider()

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Bug size={16} />
          {t('projects.hakrawler.title')}
          <NodeInfoTooltip section="Hakrawler" />
          <WikiInfoButton target="Hakrawler" />
          <span className={styles.badgeActive}>{t('projects.toolStatus.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.hakrawlerEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.hakrawler.run')}
            >
              <Play size={10} /> {t('projects.runPartialRecon')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.hakrawlerEnabled}
              onChange={(checked) => updateField('hakrawlerEnabled', checked)}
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
            {t('projects.hakrawler.description')}
          </p>

          {data.hakrawlerEnabled && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.hakrawler.crawlDepth')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.hakrawlerDepth}
                    onChange={(e) => updateField('hakrawlerDepth', parseInt(e.target.value) || 2)}
                    min={1}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.hakrawler.crawlDepthHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.hakrawler.maxUrls')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.hakrawlerMaxUrls}
                    onChange={(e) => updateField('hakrawlerMaxUrls', parseInt(e.target.value) || 50000)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.hakrawler.maxUrlsHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.hakrawler.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.hakrawlerThreads}
                    onChange={(e) => updateField('hakrawlerThreads', parseInt(e.target.value) || 5)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.hakrawler.threadsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.hakrawler.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.hakrawlerTimeout}
                    onChange={(e) => updateField('hakrawlerTimeout', parseInt(e.target.value) || 30)}
                    min={5}
                  />
                  <span className={styles.fieldHint}>{t('projects.hakrawler.timeoutHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.hakrawler.parallelism')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.hakrawlerParallelism ?? numericDefault('hakrawlerParallelism')}
                    onChange={(e) => updateField('hakrawlerParallelism', parseInt(e.target.value) || numericDefault('hakrawlerParallelism'))}
                    min={1}
                    max={10}
                  />
                  <span className={styles.fieldHint}>{t('projects.hakrawler.parallelismHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.hakrawler.options')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.hakrawler.includeSubdomains')}</span>
                    <p className={styles.toggleDescription}>{t('projects.hakrawler.includeSubdomainsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.hakrawlerIncludeSubs}
                    onChange={(checked) => updateField('hakrawlerIncludeSubs', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.hakrawler.insecureTls')}</span>
                    <p className={styles.toggleDescription}>{t('projects.hakrawler.insecureTlsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.hakrawlerInsecure}
                    onChange={(checked) => updateField('hakrawlerInsecure', checked)}
                  />
                </div>
                <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)' }}>
                  <AiToggleLabel
                    label={t('projects.hakrawler.orderSeedsWithJev')}
                    tooltip={t('projects.hakrawler.orderSeedsWithJevHint') + (!data.aiInPipeline ? ` ${t('projects.ffuf.enableAiPipelineHint')}` : '')}
                  />
                  <JevEngineControl
                    variant="jevOnly"
                    value={data.hakrawlerJevSeedOrder}
                    enabled={data.aiInPipeline}
                    jevStatus={jevStatus}
                    disabledHint={t('projects.ffuf.enableAiPipelineHint')}
                    onSelect={(on) => updateField('hakrawlerJevSeedOrder', on)}
                  />
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.hakrawler.customHeaders')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.hakrawler.requestHeaders')}</label>
                  <div className={styles.fileImportWrap}>
                    <textarea
                      className="textarea"
                      value={(data.hakrawlerCustomHeaders ?? []).join('\n')}
                      onChange={(e) => updateField('hakrawlerCustomHeaders', e.target.value.split('\n').filter(Boolean))}
                      placeholder={t('projects.hakrawler.requestHeadersPlaceholder')}
                      rows={3}
                    />
                    <FileImportButton
                      variant="textarea"
                      fieldName="headers"
                      onImport={(values) => updateField('hakrawlerCustomHeaders', values)}
                    />
                  </div>
                  <span className={styles.fieldHint}>{t('projects.hakrawler.requestHeadersHint')}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
