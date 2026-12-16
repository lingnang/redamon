'use client'

import { useState } from 'react'
import { ChevronDown, Network, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import { ipHostnameOverrides } from '@/lib/ipHostnameOverrides'
import { useI18n } from '@/i18n/I18nProvider'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { IP_HOSTNAME_SECTION_LABEL, ipHostnameModeLabel } from '../ipHostnameModes'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface VhostSniSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function VhostSniSection({ data, updateField, onRun }: VhostSniSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  // "IP only" sends no discovered name anywhere, so recon turns graph candidates
  // off whatever is stored (D-09: the custom wordlist is the only source then).
  const graphCandidatesForced = ipHostnameOverrides(data).find(o => o.key === 'vhostSniUseGraphCandidates')

  const customWordlistLines = (data.vhostSniCustomWordlist || '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#')).length

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Network size={16} />
          {t('projects.vhostSni.title')}
          <NodeInfoTooltip section="VhostSni" />
          <WikiInfoButton target="VhostSni" />
          <span className={styles.badgeActive}>{t('projects.vhostSni.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.vhostSniEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.vhostSni.runTitle')}
            >
              <Play size={10} /> {t('projects.vhostSni.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.vhostSniEnabled}
              onChange={(checked) => updateField('vhostSniEnabled', checked)}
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
          <p className={styles.sectionDescription}>{t('projects.vhostSni.description')}</p>

          {data.vhostSniEnabled && (
            <>
              {/* Layer toggles */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.vhostSni.testLayers')}</label>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.vhostSni.l7Test')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.vhostSni.l7Hint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.vhostSniTestL7}
                    onChange={(checked) => updateField('vhostSniTestL7', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.vhostSni.l4Test')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.vhostSni.l4Hint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.vhostSniTestL4}
                    onChange={(checked) => updateField('vhostSniTestL4', checked)}
                  />
                </div>
              </div>

              {/* Candidate sources */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.vhostSni.candidateSources')}</label>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.vhostSni.useGraphCandidates')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.vhostSni.graphCandidatesHint')}
                      {data.ipMode === true && !graphCandidatesForced && (
                        <> In this IP project they are the hostnames {IP_HOSTNAME_SECTION_LABEL} recorded on that IP (reverse DNS, certificates, passive DNS), tried on that IP only and never on a shared CDN edge.</>
                      )}
                      {graphCandidatesForced && (
                        <> Off: forced by {IP_HOSTNAME_SECTION_LABEL} ({ipHostnameModeLabel(data.ipHostnameMode)}).</>
                      )}
                    </div>
                  </div>
                  <Toggle
                    checked={graphCandidatesForced ? graphCandidatesForced.value : data.vhostSniUseGraphCandidates}
                    onChange={(checked) => updateField('vhostSniUseGraphCandidates', checked)}
                    disabled={!!graphCandidatesForced}
                    aria-label={t('projects.vhostSni.useGraphCandidates')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.vhostSni.useDefaultWordlist')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.vhostSni.defaultWordlistHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.vhostSniUseDefaultWordlist}
                    onChange={(checked) => updateField('vhostSniUseDefaultWordlist', checked)}
                  />
                </div>
              </div>

              {/* Custom wordlist upload */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>
                  {t('projects.vhostSni.customWordlistLabel').replace('{count}', String(customWordlistLines))}
                </label>
                <textarea
                  className="textInput"
                  rows={8}
                  placeholder={'# One prefix or full hostname per line.\n# Lines starting with # are ignored.\nadmin\nstaging\nhidden.acme.com'}
                  value={data.vhostSniCustomWordlist || ''}
                  onChange={(e) => updateField('vhostSniCustomWordlist', e.target.value)}
                  style={{ width: '100%', minHeight: '160px', fontFamily: 'monospace', fontSize: '12px' }}
                />
                <div className={styles.fieldHint}>
                  {t('projects.vhostSni.customWordlistHint')}
                </div>
              </div>

              {/* Performance / behavior */}
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.vhostSni.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.vhostSniTimeout ?? 3}
                    onChange={(e) => updateField('vhostSniTimeout', parseInt(e.target.value, 10) || 3)}
                    min={1}
                    max={30}
                  />
                  <span className={styles.fieldHint}>{t('projects.vhostSni.timeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.vhostSni.concurrency')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.vhostSniConcurrency ?? 20}
                    onChange={(e) => updateField('vhostSniConcurrency', parseInt(e.target.value, 10) || 20)}
                    min={1}
                    max={100}
                  />
                  <span className={styles.fieldHint}>{t('projects.vhostSni.concurrencyHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.vhostSni.baselineSize')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.vhostSniBaselineSizeTolerance ?? 50}
                    onChange={(e) => updateField('vhostSniBaselineSizeTolerance', parseInt(e.target.value, 10) || 50)}
                    min={0}
                    max={10000}
                  />
                  <span className={styles.fieldHint}>{t('projects.vhostSni.baselineHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.vhostSni.maxCandidates')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.vhostSniMaxCandidatesPerIp ?? 2000}
                    onChange={(e) => updateField('vhostSniMaxCandidatesPerIp', parseInt(e.target.value, 10) || 2000)}
                    min={10}
                    max={50000}
                  />
                  <span className={styles.fieldHint}>{t('projects.vhostSni.maxCandidatesHint')}</span>
                </div>
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <div className={styles.toggleLabel}>{t('projects.vhostSni.injectDiscovered')}</div>
                  <div className={styles.toggleDescription}>
                    {t('projects.vhostSni.injectHint')}
                  </div>
                </div>
                <Toggle
                  checked={data.vhostSniInjectDiscovered}
                  onChange={(c) => updateField('vhostSniInjectDiscovered', c)}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
