'use client'

import { useState } from 'react'
import { ChevronDown, ShieldAlert, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { RegistryFields } from '../RegistryFields'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface TakeoverSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

const SEVERITY_OPTIONS = ['critical', 'high', 'medium', 'low', 'info']

// Must match recon/helpers/takeover_helpers.py::BADDNS_MODULES.
// Upstream ships 11 modules; only 10 are CLI-addressable (MTA-STS fails the
// baddns 2.1.0 validate_modules regex). Excluded here deliberately.
const BADDNS_MODULE_OPTIONS = [
  'cname',
  'ns',
  'mx',
  'txt',
  'spf',
  'dmarc',
  'wildcard',
  'nsec',
  'references',
  'zonetransfer',
] as const


export function TakeoverSection({ data, updateField, onRun }: TakeoverSectionProps) {
  const { t } = useI18n()
  const jevStatus = useHasJevProvider()
  const [isOpen, setIsOpen] = useState(true)

  const toggleSeverity = (severity: string) => {
    const current = data.takeoverSeverity ?? []
    if (current.includes(severity)) {
      updateField('takeoverSeverity', current.filter(s => s !== severity))
    } else {
      updateField('takeoverSeverity', [...current, severity])
    }
  }

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <ShieldAlert size={16} />
          {t('projects.takeover.title')}
          <NodeInfoTooltip section="SubdomainTakeover" />
          <WikiInfoButton target="SubdomainTakeover" />
          <span className={styles.badgeActive}>{t('projects.takeover.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.subdomainTakeoverEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.takeover.runTitle')}
            >
              <Play size={10} /> {t('projects.takeover.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.subdomainTakeoverEnabled}
              onChange={(checked) => updateField('subdomainTakeoverEnabled', checked)}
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
            {t('projects.takeover.description')}
          </p>

          {data.subdomainTakeoverEnabled && (
            <>
              {/* Scanner toggles */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.takeover.scanners')}</label>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.takeover.subjack')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.takeover.subjackDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.subjackEnabled}
                    onChange={(checked) => updateField('subjackEnabled', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.takeover.nucleiTemplates')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.takeover.nucleiDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.nucleiTakeoversEnabled}
                    onChange={(checked) => updateField('nucleiTakeoversEnabled', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.takeover.badDns')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.takeover.badDnsDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.baddnsEnabled}
                    onChange={(checked) => updateField('baddnsEnabled', checked)}
                  />
                </div>

                <div className={styles.toggleRow} style={{ alignItems: 'center' }}>
                  <AiToggleLabel
                    label={t('projects.takeover.wafAiLabel')}
                    tooltip={t('projects.takeover.wafAiTooltip') + (!data.aiInPipeline ? ` ${t('projects.takeover.enableAiInPipelineHint')}` : '')}
                  />
                  <Toggle
                    checked={data.takeoverAiClassifier}
                    disabled={!data.aiInPipeline}
                    onChange={(checked) => updateField('takeoverAiClassifier', checked)}
                  />
                </div>
                {data.takeoverAiClassifier && (
                  <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                    <span className={styles.fieldLabel}>{t('projects.takeover.engine')}</span>
                    <JevEngineControl
                      value={data.takeoverAiUseJev}
                      enabled={data.aiInPipeline && data.takeoverAiClassifier}
                      jevStatus={jevStatus}
                      onSelect={(useJev) => updateField('takeoverAiUseJev', useJev)}
                    />
                  </div>
                )}
              </div>

              {data.baddnsEnabled && (
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.takeover.badDnsModules')}</label>
                  <div className={styles.chipGroup}>
                    {BADDNS_MODULE_OPTIONS.map(mod => {
                      const active = (data.baddnsModules ?? []).includes(mod)
                      return (
                        <button
                          key={mod}
                          type="button"
                          onClick={() => {
                            const current = data.baddnsModules ?? []
                            updateField(
                              'baddnsModules',
                              active ? current.filter(m => m !== mod) : [...current, mod],
                            )
                          }}
                          className={`${styles.chip} ${active ? styles.chipOn : ''}`}
                          style={{ textTransform: 'uppercase', letterSpacing: '0.5px' }}
                          title={t(`projects.takeover.module.${mod}` as MessageKey)}
                        >
                          {mod}
                        </button>
                      )
                    })}
                  </div>
                  <div className={styles.fieldHint}>
                    {t('projects.takeover.moduleListHint')}
                  </div>
                </div>
              )}

              {/* Subjack extras */}
              {data.subjackEnabled && (
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.takeover.subjackChecks')}</label>

                  <div className={styles.toggleRow}>
                    <div>
                      <div className={styles.toggleLabel}>{t('projects.takeover.forceHttps')}</div>
                      <div className={styles.toggleDescription}>{t('projects.takeover.forceHttpsHint')}</div>
                    </div>
                    <Toggle checked={data.subjackSsl} onChange={(c) => updateField('subjackSsl', c)} />
                  </div>

                  <div className={styles.toggleRow}>
                    <div>
                      <div className={styles.toggleLabel}>{t('projects.takeover.testEveryUrl')}</div>
                      <div className={styles.toggleDescription}>{t('projects.takeover.testEveryUrlHint')}</div>
                    </div>
                    <Toggle checked={data.subjackAll} onChange={(c) => updateField('subjackAll', c)} />
                  </div>

                  <div className={styles.toggleRow}>
                    <div>
                      <div className={styles.toggleLabel}>{t('projects.takeover.checkNs')}</div>
                      <div className={styles.toggleDescription}>{t('projects.takeover.checkNsHint')}</div>
                    </div>
                    <Toggle checked={data.subjackCheckNs} onChange={(c) => updateField('subjackCheckNs', c)} />
                  </div>

                  <div className={styles.toggleRow}>
                    <div>
                      <div className={styles.toggleLabel}>{t('projects.takeover.checkStaleA')}</div>
                      <div className={styles.toggleDescription}>{t('projects.takeover.checkStaleAHint')}</div>
                    </div>
                    <Toggle checked={data.subjackCheckAr} onChange={(c) => updateField('subjackCheckAr', c)} />
                  </div>

                  <div className={styles.toggleRow}>
                    <div>
                      <div className={styles.toggleLabel}>{t('projects.takeover.checkSpfMx')}</div>
                      <div className={styles.toggleDescription}>{t('projects.takeover.checkSpfMxHint')}</div>
                    </div>
                    <Toggle checked={data.subjackCheckMail} onChange={(c) => updateField('subjackCheckMail', c)} />
                  </div>
                </div>
              )}

              {/* Severity + scoring */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.takeover.severityFilter')}</label>
                <div className={styles.chipGroup}>
                  {SEVERITY_OPTIONS.map(sev => {
                    const active = (data.takeoverSeverity ?? []).includes(sev)
                    return (
                      <button
                        key={t(`projects.takeover.severity.${sev}` as MessageKey)}
                        type="button"
                        onClick={() => toggleSeverity(sev)}
                        data-sev={sev}
                        className={`${styles.chip} ${styles.sev} ${active ? styles.chipOn : ''}`}
                        style={{ textTransform: 'capitalize' }}
                      >
                        {sev}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>
                  {t('projects.takeover.confidenceThreshold').replace('{value}', String(data.takeoverConfidenceThreshold ?? 60))}
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={data.takeoverConfidenceThreshold ?? 60}
                  onChange={(e) =>
                    updateField('takeoverConfidenceThreshold', parseInt(e.target.value, 10) || 60)
                  }
                  style={{ width: '100%' }}
                />
                <div className={styles.fieldHint}>
                  {t('projects.takeover.confidenceHint')}
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.takeover.nucleiRate')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.takeoverRateLimit ?? 50}
                    onChange={(e) => updateField('takeoverRateLimit', parseInt(e.target.value, 10) || 50)}
                    min={1}
                    max={500}
                  />
                  <span className={styles.fieldHint}>{t('projects.takeover.nucleiRateHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.takeover.subjackThreads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.subjackThreads ?? 10}
                    onChange={(e) => updateField('subjackThreads', parseInt(e.target.value, 10) || 10)}
                    min={1}
                    max={100}
                  />
                  <span className={styles.fieldHint}>{t('projects.takeover.subjackThreadsHint')}</span>
                </div>
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <div className={styles.toggleLabel}>{t('projects.takeover.autoPublish')}</div>
                  <div className={styles.toggleDescription}>
                    {t('projects.takeover.autoPublishHint')}
                  </div>
                </div>
                <Toggle
                  checked={data.takeoverManualReviewAutoPublish}
                  onChange={(c) => updateField('takeoverManualReviewAutoPublish', c)}
                />
              </div>
            </>
          )}

          <RegistryFields
            keys={['baddnsNameservers', 'baddnsRunTimeout', 'subjackRunTimeout', 'subjackTimeout', 'takeoverCertValidationEnabled']}
            data={data}
            updateField={updateField}
            title={t('projects.takeover.advanced')}
            description="{t('projects.takeover.advancedDescription')}"
          />
        </div>
      )}
    </div>
  )
}
