'use client'

import { useState } from 'react'
import { ChevronDown, Lock, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import { ipHostnameOverrides } from '@/lib/ipHostnameOverrides'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { RegistryFields } from '../RegistryFields'
import { useI18n } from '@/i18n/I18nProvider'
import { IP_HOSTNAME_SECTION_LABEL, ipHostnameModeLabel } from '../ipHostnameModes'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface TlsxSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function TlsxSection({ data, updateField, onRun }: TlsxSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  // Every hostname mode forces reverse-PTR SNI off in an IP-mode project (a PTR
  // name is a candidate there, never an SNI); recon ignores the stored value.
  const revPtrForced = ipHostnameOverrides(data).find(o => o.key === 'tlsxRevPtrSni')

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Lock size={16} />
          {t('projects.tlsx.title')}
          <NodeInfoTooltip section="Tlsx" />
          <WikiInfoButton target="Tlsx" />
          <span className={styles.badgeActive}>{t('projects.tlsx.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.tlsxEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.tlsx.runTitle')}
            >
              <Play size={10} /> {t('projects.tlsx.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.tlsxEnabled}
              onChange={(checked) => updateField('tlsxEnabled', checked)}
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
            {t('projects.tlsx.description')}
          </p>

          {data.tlsxEnabled && (
            <>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.tlsx.coverage')}</label>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.tlsx.feedSan')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.tlsx.feedSanDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.tlsxInjectHostnames}
                    onChange={(checked) => updateField('tlsxInjectHostnames', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.tlsx.includeHttpPorts')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.tlsx.includeHttpDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.tlsxIncludeHttpPorts}
                    onChange={(checked) => updateField('tlsxIncludeHttpPorts', checked)}
                  />
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.tlsx.concurrency')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.tlsxConcurrency ?? 50}
                    onChange={(e) => updateField('tlsxConcurrency', parseInt(e.target.value, 10) || 50)}
                    min={1}
                    max={300}
                  />
                  <span className={styles.fieldHint}>{t('projects.tlsx.concurrencyHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.tlsx.handshakeTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.tlsxTimeout ?? 5}
                    onChange={(e) => updateField('tlsxTimeout', parseInt(e.target.value, 10) || 5)}
                    min={1}
                    max={60}
                  />
                  <span className={styles.fieldHint}>{t('projects.tlsx.handshakeTimeoutHint')}</span>
                </div>
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.tlsx.maxTargets')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.tlsxMaxTargets ?? 2000}
                    onChange={(e) => updateField('tlsxMaxTargets', parseInt(e.target.value, 10) || 2000)}
                    min={1}
                    max={100000}
                  />
                  <span className={styles.fieldHint}>{t('projects.tlsx.maxTargetsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.tlsx.maxSanHostnames')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.tlsxMaxInjectedHostnames ?? 200}
                    onChange={(e) => updateField('tlsxMaxInjectedHostnames', parseInt(e.target.value, 10) || 200)}
                    min={0}
                    max={10000}
                  />
                  <span className={styles.fieldHint}>{t('projects.tlsx.maxSanHint')}</span>
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.tlsx.deeperProbes')}</label>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.tlsx.jarmJa3')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.tlsx.jarmJa3Description')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.tlsxProbeJarm}
                    onChange={(checked) => updateField('tlsxProbeJarm', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.tlsx.enumerateVersions')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.tlsx.enumerateVersionsDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.tlsxVersionEnum}
                    onChange={(checked) => updateField('tlsxVersionEnum', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.tlsx.enumerateCiphers')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.tlsx.enumerateCiphersDescription')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.tlsxCipherEnum}
                    onChange={(checked) => updateField('tlsxCipherEnum', checked)}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.tlsx.reversePtrSni')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.tlsx.reversePtrSniDescription')}
                      {revPtrForced && (
                        <>{t('projects.tlsx.revPtrForced')}</>
                      )}
                    </div>
                  </div>
                  <Toggle
                    checked={revPtrForced ? revPtrForced.value : data.tlsxRevPtrSni}
                    onChange={(checked) => updateField('tlsxRevPtrSni', checked)}
                    disabled={!!revPtrForced}
                    aria-label={t('projects.tlsx.reversePtrSni')}
                  />
                </div>
              </div>
            </>
          )}

          <RegistryFields
            keys={['tlsxCipherConcurrency', 'tlsxDelay', 'tlsxMaxHostnamesPerIp', 'tlsxRetries', 'tlsxRunTimeout', 'tlsxScanMode']}
            data={data}
            updateField={updateField}
            title={t('projects.tlsx.advanced')}
            description="{t('projects.tlsx.advancedDescription')}"
          />
        </div>
      )}
    </div>
  )
}
