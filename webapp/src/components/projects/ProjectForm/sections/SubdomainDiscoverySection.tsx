'use client'

import { useState } from 'react'
import { ChevronDown, Play, Search } from 'lucide-react'
import { Toggle, WikiInfoButton, useAlertModal } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { RegistryFields } from '../RegistryFields'
import { numericDefault } from '../formDefaults'
import { resolveScopeGroups } from '@/lib/scopeGroups'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface SubdomainDiscoverySectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function SubdomainDiscoverySection({ data, updateField, onRun }: SubdomainDiscoverySectionProps) {
  const [isOpen, setIsOpen] = useState(true)
  const { confirm } = useAlertModal()
  const { t } = useI18n()

  // When explicit Subdomain Prefixes are set in Target Configuration, the
  // backend runs in FILTERED mode and skips every discovery source. Lock the
  // master toggle OFF here so the UI matches actual pipeline behavior.
  // A Domain batch keeps its scope in domainBatchHosts and leaves subdomainList
  // EMPTY, so every check below reads as "no prefixes, no root" for it. That was
  // harmless while the backend force-disabled discovery for every batch; now the
  // toggle decides whether a `*` group may enumerate, so it needs its own branch
  // or it would promise single-domain behaviour a batch never performs.
  const batchMode = data.domainBatchMode === true
  // Counted as scope groups, not as `*` lines: a wildcard covered by a broader
  // one collapses into it, and an invalid line enumerates nothing.
  const batchEnumerated = batchMode
    ? resolveScopeGroups({ domainBatchMode: true, domainBatchHosts: data.domainBatchHosts ?? [] }).groups
      .filter(g => g.mode === 'enumerate').map(g => `*.${g.scanRoot}`)
    : []
  const batchWildcardCount = batchEnumerated.length
  const targetName = batchMode
    ? ''
    : resolveScopeGroups({ targetDomain: data.targetDomain, subdomainList: data.subdomainList }).groups[0]?.scanRoot
      || t('projects.subdomain.target')

  const hasExplicitPrefixes = !batchMode && (data.subdomainList ?? []).some(
    (s) => s !== '.' && s.replace(/\.$/, '').length > 0
  )
  const lockReason = hasExplicitPrefixes
    ? t('projects.subdomain.lockedReason')
    : ''

  const includesRootDomain = (data.subdomainList ?? []).includes('.')

  // Intercept the master toggle. When switching OFF with no prefixes set and
  // "Include Root Domain" not already ON, warn the user that the pipeline
  // would have zero targets and that Include Root Domain will be auto-enabled
  // (TargetSection's forceIncludeRootDomain effect handles the actual flip).
  const handleMasterToggle = async (checked: boolean) => {
    if (!checked && batchMode) {
      // In a batch this toggle only ever governed the `*` groups; the literal
      // ones scan their own hostnames either way. Turning it off leaves a
      // wildcard group with nothing to enumerate, which the pipeline refuses
      // rather than silently reporting an empty group as a success.
      if (batchWildcardCount > 0) {
        const ok = await confirm(
          t('projects.subdomain.batchDisableConfirmBody').replace('{count}', String(batchWildcardCount)).replace('{groups}', batchEnumerated.join(', ')),
          t('projects.subdomain.disableConfirmTitle')
        )
        if (!ok) return
      }
      updateField('subdomainDiscoveryEnabled', checked)
      return
    }
    if (!checked && !hasExplicitPrefixes && !includesRootDomain) {
      const ok = await confirm(
        t('projects.subdomain.rootDisableConfirmBody').replace('{target}', targetName),
        t('projects.subdomain.disableConfirmTitle')
      )
      if (!ok) return
    }
    updateField('subdomainDiscoveryEnabled', checked)
  }

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Search size={16} />
          {t('projects.subdomain.title')}
          <NodeInfoTooltip section="SubdomainDiscovery" />
          <WikiInfoButton target="SubdomainDiscovery" />
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.subdomainDiscoveryEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.subdomain.title')}
            >
              <Play size={10} /> {t('projects.subdomain.runPartial')}
            </button>
          )}
          <div
            onClick={(e) => e.stopPropagation()}
            title={lockReason || undefined}
            style={hasExplicitPrefixes ? { cursor: 'not-allowed' } : undefined}
          >
            <Toggle
              checked={data.subdomainDiscoveryEnabled}
              onChange={handleMasterToggle}
              disabled={hasExplicitPrefixes}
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
            {t('projects.subdomain.sectionDescription')}
          </p>

          {data.subdomainDiscoveryEnabled && (
          <>
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.subdomain.sources')} <span className={styles.badgePassive}>{t('projects.subdomain.passive')}</span></h3>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>crt.sh</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.crtshDescription')}
                </p>
              </div>
              {data.crtshEnabled && (
                <>
                  <span className={styles.toggleRowCompactLabel}>{t('projects.subdomain.max')}</span>
                  <input
                    type="number"
                    className={`textInput ${styles.toggleRowCompactInput}`}
                    value={data.crtshMaxResults}
                    onChange={(e) => updateField('crtshMaxResults', parseInt(e.target.value) || 5000)}
                    min={1}
                    max={50000}
                  />
                </>
              )}
              <Toggle
                checked={data.crtshEnabled}
                onChange={(checked) => updateField('crtshEnabled', checked)}
              />
            </div>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>HackerTarget</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.hackerTargetDescription')}
                </p>
              </div>
              {data.hackerTargetEnabled && (
                <>
                  <span className={styles.toggleRowCompactLabel}>{t('projects.subdomain.max')}</span>
                  <input
                    type="number"
                    className={`textInput ${styles.toggleRowCompactInput}`}
                    value={data.hackerTargetMaxResults}
                    onChange={(e) => updateField('hackerTargetMaxResults', parseInt(e.target.value) || 5000)}
                    min={1}
                    max={50000}
                  />
                </>
              )}
              <Toggle
                checked={data.hackerTargetEnabled}
                onChange={(checked) => updateField('hackerTargetEnabled', checked)}
              />
            </div>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>Subfinder</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.subfinderDescription')}
                </p>
              </div>
              {data.subfinderEnabled && (
                <>
                  <span className={styles.toggleRowCompactLabel}>{t('projects.subdomain.max')}</span>
                  <input
                    type="number"
                    className={`textInput ${styles.toggleRowCompactInput}`}
                    value={data.subfinderMaxResults}
                    onChange={(e) => updateField('subfinderMaxResults', parseInt(e.target.value) || 5000)}
                    min={1}
                    max={50000}
                  />
                </>
              )}
              <Toggle
                checked={data.subfinderEnabled}
                onChange={(checked) => updateField('subfinderEnabled', checked)}
              />
            </div>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>Knockpy Recon</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.knockpyReconDescription')}
                </p>
              </div>
              {data.knockpyReconEnabled && (
                <>
                  <span className={styles.toggleRowCompactLabel}>{t('projects.subdomain.max')}</span>
                  <input
                    type="number"
                    className={`textInput ${styles.toggleRowCompactInput}`}
                    value={data.knockpyReconMaxResults}
                    onChange={(e) => updateField('knockpyReconMaxResults', parseInt(e.target.value) || 5000)}
                    min={1}
                    max={50000}
                  />
                </>
              )}
              <Toggle
                checked={data.knockpyReconEnabled}
                onChange={(checked) => updateField('knockpyReconEnabled', checked)}
              />
            </div>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>Amass</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.amassDescription')}
                </p>
              </div>
              {data.amassEnabled && (
                <>
                  <span className={styles.toggleRowCompactLabel}>{t('projects.subdomain.max')}</span>
                  <input
                    type="number"
                    className={`textInput ${styles.toggleRowCompactInput}`}
                    value={data.amassMaxResults}
                    onChange={(e) => updateField('amassMaxResults', parseInt(e.target.value) || 50000)}
                    min={1}
                    max={50000}
                  />
                </>
              )}
              <Toggle
                checked={data.amassEnabled}
                onChange={(checked) => updateField('amassEnabled', checked)}
              />
            </div>
          </div>

          {data.amassEnabled && (
            <div className={styles.subSection}>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.subdomain.amassTimeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.amassTimeout}
                    onChange={(e) => updateField('amassTimeout', parseInt(e.target.value) || 10)}
                    min={1}
                    max={120}
                  />
                </div>
              </div>
            </div>
          )}

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.subdomain.discovery')} <span className={styles.badgeActive}>{t('projects.subdomain.active')}</span></h3>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.subdomain.knockpyBruteforce')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.knockpyBruteforceDescription')}
                </p>
                <TimeEstimate estimate={t('projects.subdomain.estimateWordlist')} />
              </div>
              <Toggle
                checked={data.useBruteforceForSubdomains}
                onChange={(checked) => updateField('useBruteforceForSubdomains', checked)}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.subdomain.amassActiveMode')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.amassActiveDescription')}
                </p>
              </div>
              <Toggle
                checked={data.amassActive}
                onChange={(checked) => updateField('amassActive', checked)}
                disabled={!data.amassEnabled}
              />
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.subdomain.amassBruteforce')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.amassBruteforceDescription')}
                </p>
                <TimeEstimate estimate={t('projects.subdomain.estimateTarget')} />
              </div>
              <Toggle
                checked={data.amassBrute}
                onChange={(checked) => updateField('amassBrute', checked)}
                disabled={!data.amassEnabled}
              />
            </div>

            {data.amassBrute && data.amassEnabled && (
              <div style={{ marginLeft: 'var(--space-6)', marginTop: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
                <span className={styles.toggleLabel}>{t('projects.subdomain.bruteWordlists')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.bruteWordlistsDescription')}
                </p>

                <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 'var(--space-2)', opacity: 0.6 }}>
                  <input type="checkbox" checked disabled />
                  <span>{t('projects.subdomain.amassDefault')}</span>
                  <span className={styles.itemMeta}>{t('projects.subdomain.alwaysActive')}</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  <input
                    type="checkbox"
                    checked={(Array.isArray(data.amassBruteWordlists) ? data.amassBruteWordlists as string[] : ['default']).includes('jhaddix-all')}
                    onChange={(e) => {
                      const current = (Array.isArray(data.amassBruteWordlists) ? data.amassBruteWordlists as string[] : ['default']).filter((w: string) => w !== 'jhaddix-all')
                      if (e.target.checked) current.push('jhaddix-all')
                      if (!current.includes('default')) current.unshift('default')
                      updateField('amassBruteWordlists', current)
                    }}
                  />
                  <span>{t('projects.subdomain.jhaddixWordlist')}</span>
                </label>
                <TimeEstimate estimate={t('projects.subdomain.estimateExtra')} />
              </div>
            )}
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.subdomain.wildcardFiltering')} <span className={styles.badgeActive}>{t('projects.subdomain.active')}</span></h3>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.subdomain.purednsFiltering')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.purednsDescription')}
                </p>
              </div>
              <Toggle
                checked={data.purednsEnabled}
                onChange={(checked) => updateField('purednsEnabled', checked)}
              />
            </div>

            {data.purednsEnabled && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.subdomain.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.purednsThreads}
                    onChange={(e) => updateField('purednsThreads', parseInt(e.target.value) || 0)}
                    min={0}
                    max={1000}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.subdomain.rateLimit')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.purednsRateLimit}
                    onChange={(e) => updateField('purednsRateLimit', parseInt(e.target.value) || 0)}
                    min={0}
                  />
                </div>
              </div>
            )}
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.subdomain.dnsPerformance')}</h3>

            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.subdomain.dnsMaxWorkers')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.dnsMaxWorkers ?? numericDefault('dnsMaxWorkers')}
                  onChange={(e) => updateField('dnsMaxWorkers', parseInt(e.target.value) || numericDefault('dnsMaxWorkers'))}
                  min={1}
                  max={200}
                />
                <span className={styles.fieldHint}>{t('projects.subdomain.parallelDnsWorkers')}</span>
              </div>
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.subdomain.dnsRecordParallelism')}</span>
                <p className={styles.toggleDescription}>{t('projects.subdomain.dnsRecordParallelismDescription')}</p>
              </div>
              <Toggle
                checked={data.dnsRecordParallelism ?? true}
                onChange={(checked) => updateField('dnsRecordParallelism', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.subdomain.dnsWhois')} <span className={styles.badgePassive}>{t('projects.subdomain.passive')}</span></h3>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>{t('projects.subdomain.whoisLookup')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.whoisDescription')}
                </p>
              </div>
              {data.whoisEnabled && (
                <>
                  <span className={styles.toggleRowCompactLabel}>{t('projects.subdomain.retries')}</span>
                  <input
                    type="number"
                    className={`textInput ${styles.toggleRowCompactInput}`}
                    value={data.whoisMaxRetries}
                    onChange={(e) => updateField('whoisMaxRetries', parseInt(e.target.value) || 6)}
                    min={1}
                    max={20}
                  />
                </>
              )}
              <Toggle
                checked={data.whoisEnabled}
                onChange={(checked) => updateField('whoisEnabled', checked)}
              />
            </div>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>{t('projects.subdomain.dnsResolution')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.dnsResolutionDescription')}
                </p>
              </div>
              {data.dnsEnabled && (
                <>
                  <span className={styles.toggleRowCompactLabel}>{t('projects.subdomain.retries')}</span>
                  <input
                    type="number"
                    className={`textInput ${styles.toggleRowCompactInput}`}
                    value={data.dnsMaxRetries}
                    onChange={(e) => updateField('dnsMaxRetries', parseInt(e.target.value) || 3)}
                    min={1}
                    max={10}
                  />
                </>
              )}
              <Toggle
                checked={data.dnsEnabled}
                onChange={(checked) => updateField('dnsEnabled', checked)}
              />
            </div>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>{t('projects.subdomain.aiTxtHint')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.aiTxtHintDescription')}
                </p>
              </div>
              <Toggle
                checked={data.domainReconAiTxtHintEnabled ?? true}
                onChange={(checked) => updateField('domainReconAiTxtHintEnabled', checked)}
              />
            </div>

            <div className={styles.toggleRowCompact}>
              <div className={styles.toggleRowCompactInfo}>
                <span className={styles.toggleLabelLg}>{t('projects.subdomain.aiNsHint')}</span>
                <p className={styles.toggleDescription}>
                  {t('projects.subdomain.aiNsHintDescription')}
                </p>
              </div>
              <Toggle
                checked={data.domainReconAiNsHintEnabled ?? true}
                onChange={(checked) => updateField('domainReconAiNsHintEnabled', checked)}
              />
            </div>
          </div>
          </>
          )}

          <RegistryFields
            keys={['purednsSkipValidation', 'purednsWildcardBatch']}
            data={data}
            updateField={updateField}
            title={t('projects.subdomain.advanced')}
            description={t('projects.subdomain.advancedDescription')}
          />
        </div>
      )}
    </div>
  )
}
