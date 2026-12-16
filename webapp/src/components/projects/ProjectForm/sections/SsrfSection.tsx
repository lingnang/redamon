'use client'

import type { Project } from '@prisma/client'
import { Toggle } from '@/components/ui/Toggle/Toggle'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import { FileImportButton } from '../FileImportButton'
import styles from '../ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface SsrfSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

export function SsrfSection({ data, updateField }: SsrfSectionProps) {
  const { t } = useI18n()
  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.ssrf.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Agent-Skills" title={t('projects.ssrf.wikiTitle')} />
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.ssrf.subWorkflowInjection')}</h3>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.ssrf.oobWorkflow')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.ssrf.oobDescription')}
            </p>
          </div>
          <Toggle
            checked={data.ssrfOobCallbackEnabled ?? true}
            onChange={(checked) => updateField('ssrfOobCallbackEnabled', checked)}
            aria-label={t('projects.ssrf.oobWorkflow')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.ssrf.cloudMetadata')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.ssrf.cloudMetadataDescription')}
            </p>
          </div>
          <Toggle
            checked={data.ssrfCloudMetadataEnabled ?? true}
            onChange={(checked) => updateField('ssrfCloudMetadataEnabled', checked)}
            aria-label={t('projects.ssrf.cloudMetadata')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.ssrf.gopherPayloads')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.ssrf.gopherDescription')}
            </p>
          </div>
          <Toggle
            checked={data.ssrfGopherEnabled ?? true}
            onChange={(checked) => updateField('ssrfGopherEnabled', checked)}
            aria-label={t('projects.ssrf.gopherPayloads')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.ssrf.dnsRebinding')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.ssrf.dnsRebindingDescription')}
            </p>
          </div>
          <Toggle
            checked={data.ssrfDnsRebindingEnabled ?? true}
            onChange={(checked) => updateField('ssrfDnsRebindingEnabled', checked)}
            aria-label={t('projects.ssrf.dnsRebinding')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.ssrf.payloadReference')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.ssrf.payloadReferenceDescription')}
            </p>
          </div>
          <Toggle
            checked={data.ssrfPayloadReferenceEnabled ?? true}
            onChange={(checked) => updateField('ssrfPayloadReferenceEnabled', checked)}
            aria-label={t('projects.ssrf.payloadReference')}
          />
        </div>
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.ssrf.probeParameters')}</h3>

      <div className={styles.fieldRow}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.ssrf.requestTimeout')}</label>
          <input
            type="number"
            className="textInput"
            value={data.ssrfRequestTimeout ?? 10}
            onChange={(e) => updateField('ssrfRequestTimeout', parseInt(e.target.value) || 10)}
            min={1}
            max={120}
          />
          <span className={styles.fieldHint}>
            {t('projects.ssrf.requestHint')}
          </span>
        </div>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.ssrf.oobProvider')}</label>
          <input
            type="text"
            className="textInput"
            value={data.ssrfOobProvider ?? 'oast.fun'}
            onChange={(e) => updateField('ssrfOobProvider', e.target.value)}
            placeholder="oast.fun"
          />
          <span className={styles.fieldHint}>
            {t('projects.ssrf.oobProviderHint')}
          </span>
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel}>{t('projects.ssrf.portScanPorts')}</label>
        <div className={styles.fileImportWrap}>
          <input
            type="text"
            className="textInput"
            value={data.ssrfPortScanPorts ?? ''}
            onChange={(e) => updateField('ssrfPortScanPorts', e.target.value)}
            placeholder="22,80,443,2375,3306,5432,6379,8080,8500,9200,27017"
          />
          <FileImportButton
            fieldName={t('projects.ssrf.portScanPorts')}
            validator={(t) => /^\d+$/.test(t)}
            onImport={(values) => updateField('ssrfPortScanPorts', values.join(','))}
          />
        </div>
        <span className={styles.fieldHint}>
          {t('projects.ssrf.portScanHint')}
        </span>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel}>{t('projects.ssrf.internalCidrs')}</label>
        <div className={styles.fileImportWrap}>
          <input
            type="text"
            className="textInput"
            value={data.ssrfInternalRanges ?? ''}
            onChange={(e) => updateField('ssrfInternalRanges', e.target.value)}
            placeholder="127.0.0.0/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,169.254.0.0/16"
          />
          <FileImportButton
            fieldName={t('projects.ssrf.internalCidrs')}
            onImport={(values) => updateField('ssrfInternalRanges', values.join(','))}
          />
        </div>
        <span className={styles.fieldHint}>
          {t('projects.ssrf.internalCidrsHint')}
        </span>
      </div>

      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel}>{t('projects.ssrf.cloudProviders')}</label>
        <div className={styles.fileImportWrap}>
          <input
            type="text"
            className="textInput"
            value={data.ssrfCloudProviders ?? ''}
            onChange={(e) => updateField('ssrfCloudProviders', e.target.value)}
            placeholder="aws,gcp,azure,digitalocean,alibaba"
          />
          <FileImportButton
            fieldName={t('projects.ssrf.cloudProviders')}
            onImport={(values) => updateField('ssrfCloudProviders', values.join(','))}
          />
        </div>
        <span className={styles.fieldHint}>
          {t('projects.ssrf.cloudProvidersHint')}
        </span>
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.ssrf.siteSpecificTargets')}</h3>

      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel}>{t('projects.ssrf.customTargets')}</label>
        <div className={styles.fileImportWrap}>
          <textarea
            className={`textarea ${styles.monoTextarea}`}
            rows={4}
            value={data.ssrfCustomInternalTargets ?? ''}
            onChange={(e) => updateField('ssrfCustomInternalTargets', e.target.value)}
            placeholder={'admin.internal.example.com\n10.20.30.40:8500\njumphost.corp.local'}
          />
          <FileImportButton
            variant="textarea"
            fieldName={t('projects.ssrf.customTargets')}
            onImport={(values) => updateField('ssrfCustomInternalTargets', values.join('\n'))}
          />
        </div>
        <span className={styles.fieldHint}>
          {t('projects.ssrf.customTargetsHint')}
        </span>
      </div>
    </div>
  )
}
