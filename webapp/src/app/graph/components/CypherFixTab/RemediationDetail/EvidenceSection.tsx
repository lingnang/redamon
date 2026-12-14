'use client'

import { memo } from 'react'
import { AlertTriangle, FileCode2, Link, Terminal } from 'lucide-react'
import { ExternalLink } from '@/components/ui'
import { codePlace, codeRoleText, parseCodeLocation } from '@/lib/codeLocations'
import { capecToUrl, cveToUrl, cweToUrl } from '@/lib/url-utils'
import { affectedAssetLabels, affectedAssetTotal, type Remediation } from '@/lib/cypherfix-types'
import styles from './RemediationDetail.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface EvidenceSectionProps {
  remediation: Remediation
}

export const EvidenceSection = memo(function EvidenceSection({ remediation }: EvidenceSectionProps) {
  const { t } = useI18n()
  const assets = affectedAssetLabels(remediation.affectedAssets)
  const total = affectedAssetTotal(remediation)

  return (
    <div className={styles.section}>
      <h4 className={styles.sectionTitle}>
        <AlertTriangle size={14} />
        {t('cypherfix.evidence')}
      </h4>

      {/* Affected Assets */}
      {assets.length > 0 && (
        <div className={styles.subsection}>
          <h5 className={styles.subsectionTitle}>
            <Link size={12} />
            {total > assets.length
              ? `${t('cypherfix.affectedAssets')} (${total})，${t('cypherfix.showing')} ${assets.length}`
              : `${t('cypherfix.affectedAssets')} (${total})`}
          </h5>
          <div className={styles.assetList}>
            {assets.map((asset, i) => (
              <div key={i} className={styles.assetItem}>
                <span className={styles.assetName}>{asset}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CVE/CWE/CAPEC */}
      {(remediation.cveIds.length > 0 || remediation.cweIds.length > 0) && (
        <div className={styles.subsection}>
          <h5 className={styles.subsectionTitle}>{t('cypherfix.identifiers')}</h5>
          <div className={styles.identifiers}>
            {remediation.cveIds.map(id => (
              <span key={id} className={styles.cveTag}><ExternalLink href={cveToUrl(id)}>{id}</ExternalLink></span>
            ))}
            {remediation.cweIds.map(id => (
              <span key={id} className={styles.cweTag}><ExternalLink href={cweToUrl(id)}>{id}</ExternalLink></span>
            ))}
            {remediation.capecIds.map(id => (
              <span key={id} className={styles.capecTag}><ExternalLink href={capecToUrl(id)}>{id}</ExternalLink></span>
            ))}
          </div>
        </div>
      )}

      {/* White-box only: where the agent placed the flaw in the attached source */}
      {(remediation.codeLocations?.length ?? 0) > 0 && (
        <div className={styles.subsection} data-testid="remediation-code-locations">
          <h5 className={styles.subsectionTitle}>
            <FileCode2 size={12} />
            {t('cypherfix.rootCauseInCode')} ({remediation.codeLocations!.length})
          </h5>
          <div className={styles.assetList}>
            {remediation.codeLocations!.map(raw => {
              const loc = parseCodeLocation(raw)
              const meta = [codeRoleText(loc.role), loc.symbol].filter(Boolean).join(' · ')
              return (
                <div key={raw} className={styles.assetItem} title={raw}>
                  <code className={styles.assetName}>{codePlace(loc)}</code>
                  {meta && <span className={styles.codeMeta}>{meta}</span>}
                </div>
              )
            })}
          </div>
          <p className={styles.codeNote}>
            From a white-box session of the RedAmon agent, checked against the source attached then.
            CodeFix starts from these places and reads each one first, since the repository may have changed.
          </p>
        </div>
      )}

      {/* Raw Evidence */}
      {remediation.evidence && (
        <div className={styles.subsection}>
          <h5 className={styles.subsectionTitle}>
            <Terminal size={12} />
            Raw Evidence
          </h5>
          <pre className={styles.evidenceBlock}>{remediation.evidence}</pre>
        </div>
      )}

      {/* Attack Chain Path */}
      {remediation.attackChainPath && (
        <div className={styles.subsection}>
          <h5 className={styles.subsectionTitle}>{t('cypherfix.attackChainPath')}</h5>
          <pre className={styles.evidenceBlock}>{remediation.attackChainPath}</pre>
        </div>
      )}
    </div>
  )
})
