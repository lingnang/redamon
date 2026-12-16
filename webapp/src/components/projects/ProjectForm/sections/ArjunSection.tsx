'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { ChevronDown, Search, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface ArjunSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

const METHOD_OPTIONS = ['GET', 'POST', 'JSON', 'XML']

const METHOD_LABELS: Record<string, MessageKey> = {
  GET: 'projects.arjun.method.get',
  POST: 'projects.arjun.method.post',
  JSON: 'projects.arjun.method.json',
  XML: 'projects.arjun.method.xml',
}

export function ArjunSection({ data, updateField, onRun }: ArjunSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)

  const toggleMethod = (method: string) => {
    const current = data.arjunMethods ?? ['GET']
    if (current.includes(method)) {
      // Don't allow deselecting the last method
      if (current.length <= 1) return
      updateField('arjunMethods', current.filter(m => m !== method))
    } else {
      updateField('arjunMethods', [...current, method])
    }
  }

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Search size={16} />
          {t('projects.arjun.title')}
          <NodeInfoTooltip section="Arjun" />
          <WikiInfoButton target="Arjun" />
          <span className={styles.badgeActive}>{t('projects.toolStatus.active')}</span>
          {data.arjunPassive && <span className={styles.badgePassive}>{t('projects.toolStatus.passive')}</span>}
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.arjunEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.arjun.run')}
            >
              <Play size={10} /> {t('projects.runPartialRecon')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.arjunEnabled}
              onChange={(checked) => updateField('arjunEnabled', checked)}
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
            {t('projects.arjun.description')}
          </p>

          {data.arjunEnabled && (
            <>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.arjun.httpMethods')}</label>
                <p className={styles.fieldHint}>{t('projects.arjun.httpMethodsHint')}</p>
                <div className={styles.checkboxGroup}>
                  {METHOD_OPTIONS.map(method => (
                    <label key={method} className="checkboxLabel">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={(data.arjunMethods ?? ['GET']).includes(method)}
                        onChange={() => toggleMethod(method)}
                      />
                      {t(METHOD_LABELS[method])}
                    </label>
                  ))}
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.arjun.maxEndpoints')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.arjunMaxEndpoints}
                    onChange={(e) => updateField('arjunMaxEndpoints', parseInt(e.target.value) || 50000)}
                    min={1}
                    max={50000}
                  />
                  <span className={styles.fieldHint}>{t('projects.arjun.maxEndpointsHint')}</span>
                  <TimeEstimate estimate="~10s per endpoint per method" />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.arjun.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.arjunThreads}
                    onChange={(e) => updateField('arjunThreads', parseInt(e.target.value) || 2)}
                    min={1}
                    max={20}
                  />
                  <span className={styles.fieldHint}>{t('projects.arjun.threadsHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.arjun.requestTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.arjunTimeout}
                    onChange={(e) => updateField('arjunTimeout', parseInt(e.target.value) || 15)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.arjun.requestTimeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.arjun.scanTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.arjunScanTimeout}
                    onChange={(e) => updateField('arjunScanTimeout', parseInt(e.target.value) || 600)}
                    min={60}
                  />
                  <span className={styles.fieldHint}>{t('projects.arjun.scanTimeoutHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.arjun.chunkSize')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.arjunChunkSize}
                    onChange={(e) => updateField('arjunChunkSize', parseInt(e.target.value) || 500)}
                    min={10}
                    max={5000}
                  />
                  <span className={styles.fieldHint}>{t('projects.arjun.chunkSizeHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.arjun.rateLimit')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.arjunRateLimit}
                    onChange={(e) => updateField('arjunRateLimit', parseInt(e.target.value) || 0)}
                    min={0}
                  />
                  <span className={styles.fieldHint}>{t('projects.arjun.rateLimitHint')}</span>
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.arjun.options')}</h3>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.arjun.stableMode')}</span>
                    <p className={styles.toggleDescription}>{t('projects.arjun.stableModeHint')}</p>
                  </div>
                  <Toggle
                    checked={data.arjunStable}
                    onChange={(checked) => updateField('arjunStable', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.arjun.passiveMode')}</span>
                    <p className={styles.toggleDescription}>{t('projects.arjun.passiveModeHint')}</p>
                  </div>
                  <Toggle
                    checked={data.arjunPassive}
                    onChange={(checked) => updateField('arjunPassive', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.arjun.disableRedirects')}</span>
                    <p className={styles.toggleDescription}>{t('projects.arjun.disableRedirectsHint')}</p>
                  </div>
                  <Toggle
                    checked={data.arjunDisableRedirects}
                    onChange={(checked) => updateField('arjunDisableRedirects', checked)}
                  />
                </div>
              </div>

              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.arjun.customHeaders')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.arjun.requestHeaders')}</label>
                  <textarea
                    className="textarea"
                    value={(data.arjunCustomHeaders ?? []).join('\n')}
                    onChange={(e) => updateField('arjunCustomHeaders', e.target.value.split('\n').filter(Boolean))}
                    placeholder="Authorization: Bearer token123&#10;X-API-Key: key123"
                    rows={3}
                  />
                  <span className={styles.fieldHint}>{t('projects.arjun.requestHeadersHint')}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
