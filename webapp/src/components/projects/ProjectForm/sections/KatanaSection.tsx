'use client'

import { useState } from 'react'
import { Bug, ChevronDown, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { FileImportButton } from '../FileImportButton'
import { numericDefault } from '../formDefaults'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface KatanaSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function KatanaSection({ data, updateField, onRun }: KatanaSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Bug size={16} />
          {t('projects.katana.title')}
          <NodeInfoTooltip section="Katana" />
          <WikiInfoButton target="Katana" />
          <span className={styles.badgeActive}>{t('projects.katana.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.katanaEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.katana.run')}
            >
              <Play size={10} /> {t('projects.katana.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.katanaEnabled}
              onChange={(checked) => updateField('katanaEnabled', checked)}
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
            {t('projects.katana.description')}
          </p>

          {data.katanaEnabled && (
            <>
          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.crawlDepth')}</label>
              <input
                type="number"
                className="textInput"
                value={data.katanaDepth}
                onChange={(e) => updateField('katanaDepth', parseInt(e.target.value) || 2)}
                min={1}
                max={10}
              />
              <span className={styles.fieldHint}>{t('projects.katana.crawlDepthHint')}</span>
              <TimeEstimate estimate={t('projects.katana.crawlDepthEstimate')} />
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.maxUrls')}</label>
              <input
                type="number"
                className="textInput"
                value={data.katanaMaxUrls}
                onChange={(e) => updateField('katanaMaxUrls', parseInt(e.target.value) || 300000)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.katana.maxUrlsHint')}</span>
              <TimeEstimate estimate={t('projects.katana.maxUrlsEstimate')} />
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.rateLimit')}</label>
              <input
                type="number"
                className="textInput"
                value={data.katanaRateLimit}
                onChange={(e) => updateField('katanaRateLimit', parseInt(e.target.value) || 50)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.katana.rateLimitHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.timeout')}</label>
              <input
                type="number"
                className="textInput"
                value={data.katanaTimeout}
                onChange={(e) => updateField('katanaTimeout', parseInt(e.target.value) || 3600)}
                min={60}
              />
              <span className={styles.fieldHint}>{t('projects.katana.timeoutHint')}</span>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.parallelism')}</label>
              <input
                type="number"
                className="textInput"
                value={data.katanaParallelism ?? numericDefault('katanaParallelism')}
                onChange={(e) => updateField('katanaParallelism', parseInt(e.target.value) || numericDefault('katanaParallelism'))}
                min={1}
                max={50}
              />
              <span className={styles.fieldHint}>{t('projects.katana.parallelismHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.concurrency')}</label>
              <input
                type="number"
                className="textInput"
                value={data.katanaConcurrency ?? numericDefault('katanaConcurrency')}
                onChange={(e) => updateField('katanaConcurrency', parseInt(e.target.value) || numericDefault('katanaConcurrency'))}
                min={1}
                max={50}
              />
              <span className={styles.fieldHint}>{t('projects.katana.concurrencyHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.katana.options')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.katana.javascriptCrawling')}</span>
                <p className={styles.toggleDescription}>{t('projects.katana.javascriptCrawlingHint')}</p>
                <TimeEstimate estimate={t('projects.katana.javascriptEstimate')} />
              </div>
              <Toggle
                checked={data.katanaJsCrawl}
                onChange={(checked) => updateField('katanaJsCrawl', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.katana.parametersOnly')}</span>
                <p className={styles.toggleDescription}>{t('projects.katana.parametersOnlyHint')}</p>
              </div>
              <Toggle
                checked={data.katanaParamsOnly}
                onChange={(checked) => updateField('katanaParamsOnly', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.katana.excludePatterns')}</h3>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.urlPatternsExclude')}</label>
              <div className={styles.fileImportWrap}>
                <textarea
                  className="textarea"
                  value={(data.katanaExcludePatterns ?? []).join('\n')}
                  onChange={(e) => updateField('katanaExcludePatterns', e.target.value.split('\n').filter(Boolean))}
                  placeholder={t('projects.katana.excludePlaceholder')}
                  rows={5}
                />
                <FileImportButton
                  variant="textarea"
                  fieldName={t('projects.katana.excludePatterns')}
                  onImport={(values) => updateField('katanaExcludePatterns', values)}
                />
              </div>
              <span className={styles.fieldHint}>
                {t('projects.katana.excludePatternsHint')}
              </span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.katana.customHeaders')}</h3>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.katana.requestHeaders')}</label>
              <div className={styles.fileImportWrap}>
                <textarea
                  className="textarea"
                  value={(data.katanaCustomHeaders ?? []).join('\n')}
                  onChange={(e) => updateField('katanaCustomHeaders', e.target.value.split('\n').filter(Boolean))}
                  placeholder={t('projects.katana.headersPlaceholder')}
                  rows={3}
                />
                <FileImportButton
                  variant="textarea"
                  fieldName={t('projects.katana.requestHeaders')}
                  onImport={(values) => updateField('katanaCustomHeaders', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.katana.headersHint')}</span>
            </div>
          </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
