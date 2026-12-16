'use client'

import { useState } from 'react'
import { ChevronDown, Globe, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { TimeEstimate } from '../TimeEstimate'
import { FileImportButton } from '../FileImportButton'
import { RegistryFields } from '../RegistryFields'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface HttpxSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function HttpxSection({ data, updateField, onRun }: HttpxSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const jevStatus = useHasJevProvider()

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Globe size={16} />
          {t('projects.httpx.title')}
          <NodeInfoTooltip section="Httpx" />
          <WikiInfoButton target="Httpx" />
          <span className={styles.badgeActive}>{t('projects.httpx.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && data.httpxEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.httpx.run')}
            >
              <Play size={10} /> {t('projects.httpx.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={data.httpxEnabled}
              onChange={(checked) => updateField('httpxEnabled', checked)}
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
            {t('projects.httpx.description')}
          </p>
          {data.httpxEnabled && (
          <>
          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.threads')}</label>
              <input
                type="number"
                className="textInput"
                value={data.httpxThreads}
                onChange={(e) => updateField('httpxThreads', parseInt(e.target.value) || 50)}
                min={1}
                max={200}
              />
              <span className={styles.fieldHint}>{t('projects.httpx.threadsHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.timeout')}</label>
              <input
                type="number"
                className="textInput"
                value={data.httpxTimeout}
                onChange={(e) => updateField('httpxTimeout', parseInt(e.target.value) || 10)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.httpx.timeoutHint')}</span>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.rateLimit')}</label>
              <input
                type="number"
                className="textInput"
                value={data.httpxRateLimit}
                onChange={(e) => updateField('httpxRateLimit', parseInt(e.target.value) || 50)}
                min={1}
              />
              <span className={styles.fieldHint}>{t('projects.httpx.rateLimitHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.retries')}</label>
              <input
                type="number"
                className="textInput"
                value={data.httpxRetries}
                onChange={(e) => updateField('httpxRetries', parseInt(e.target.value) || 2)}
                min={0}
                max={10}
              />
              <span className={styles.fieldHint}>{t('projects.httpx.retriesHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.redirects')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.followRedirects')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.followRedirectsHint')}</p>
              </div>
              <Toggle
                checked={data.httpxFollowRedirects}
                onChange={(checked) => updateField('httpxFollowRedirects', checked)}
              />
            </div>
            {data.httpxFollowRedirects && (
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.httpx.maxRedirects')}</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.httpxMaxRedirects}
                  onChange={(e) => updateField('httpxMaxRedirects', parseInt(e.target.value) || 10)}
                  min={1}
                  max={50}
                />
                <span className={styles.fieldHint}>{t('projects.httpx.maxRedirectsHint')}</span>
              </div>
            )}
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.responseProbeOptions')}</h3>
            <p className={styles.fieldHint}>{t('projects.httpx.extractResponseData')}</p>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.statusCode')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.statusCodeHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeStatusCode}
                onChange={(checked) => updateField('httpxProbeStatusCode', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.contentLength')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.contentLengthHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeContentLength}
                onChange={(checked) => updateField('httpxProbeContentLength', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.contentType')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.contentTypeHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeContentType}
                onChange={(checked) => updateField('httpxProbeContentType', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.pageTitle')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.pageTitleHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeTitle}
                onChange={(checked) => updateField('httpxProbeTitle', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.serverHeader')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.serverHeaderHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeServer}
                onChange={(checked) => updateField('httpxProbeServer', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.responseTime')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.responseTimeHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeResponseTime}
                onChange={(checked) => updateField('httpxProbeResponseTime', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.wordCount')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.wordCountHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeWordCount}
                onChange={(checked) => updateField('httpxProbeWordCount', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.lineCount')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.lineCountHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeLineCount}
                onChange={(checked) => updateField('httpxProbeLineCount', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.technologyDetection')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.technologyDetectionHint')}</p>
                <TimeEstimate estimate={t('projects.httpx.technologyEstimate')} />
              </div>
              <Toggle
                checked={data.httpxProbeTechDetect}
                onChange={(checked) => updateField('httpxProbeTechDetect', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.networkInformation')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.ipAddress')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.ipAddressHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeIp}
                onChange={(checked) => updateField('httpxProbeIp', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.cnameRecords')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.cnameRecordsHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeCname}
                onChange={(checked) => updateField('httpxProbeCname', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.asnInformation')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.asnInformationHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeAsn}
                onChange={(checked) => updateField('httpxProbeAsn', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.cdnDetection')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.cdnDetectionHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeCdn}
                onChange={(checked) => updateField('httpxProbeCdn', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.tlsInformation')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.tlsInfo')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.tlsInfoHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeTlsInfo}
                onChange={(checked) => updateField('httpxProbeTlsInfo', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.tlsCertGrab')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.tlsCertGrabHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeTlsGrab}
                onChange={(checked) => updateField('httpxProbeTlsGrab', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.fingerprinting')}</h3>
            <p className={styles.fieldHint}>{t('projects.httpx.fingerprintingHint')}</p>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.faviconHash')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.faviconHashHint')}</p>
              </div>
              <Toggle
                checked={data.httpxProbeFavicon}
                onChange={(checked) => updateField('httpxProbeFavicon', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.jarmFingerprint')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.jarmHint')}</p>
                <TimeEstimate estimate={t('projects.httpx.jarmEstimate')} />
              </div>
              <Toggle
                checked={data.httpxProbeJarm}
                onChange={(checked) => updateField('httpxProbeJarm', checked)}
              />
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.responseHashAlgorithm')}</label>
              <select
                className="select"
                value={data.httpxProbeHash}
                onChange={(e) => updateField('httpxProbeHash', e.target.value)}
              >
                <option value="sha256">SHA-256</option>
                <option value="md5">MD5</option>
                <option value="sha1">SHA-1</option>
                <option value="sha512">SHA-512</option>
              </select>
              <span className={styles.fieldHint}>{t('projects.httpx.responseHashHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.aiSurfaceRecon')}</h3>
            <p className={styles.fieldHint}>
              Annotate captured response data against AI vendor catalogues. All hooks are passive (no extra HTTP traffic) and write to BaseURL.is_ai_framework_detected / ai_framework_name / ai_frontend_product_guess.
            </p>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.aiHeaderSignatures')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.aiHeaderHint')}</p>
              </div>
              <Toggle
                checked={data.httpProbeAiHeaderScanEnabled ?? true}
                onChange={(checked) => updateField('httpProbeAiHeaderScanEnabled', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.aiFaviconHashLookup')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.aiFaviconHint')}</p>
              </div>
              <Toggle
                checked={data.httpProbeAiFaviconHashEnabled ?? true}
                onChange={(checked) => updateField('httpProbeAiFaviconHashEnabled', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.aiTitleRegex')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.aiTitleHint')}</p>
              </div>
              <Toggle
                checked={data.httpProbeAiTitleDetectionEnabled ?? true}
                onChange={(checked) => updateField('httpProbeAiTitleDetectionEnabled', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.aiWappalyzer')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.aiWappalyzerHint')}</p>
              </div>
              <Toggle
                checked={data.httpProbeAiWappalyzerEnabled ?? true}
                onChange={(checked) => updateField('httpProbeAiWappalyzerEnabled', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.responseData')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.includeResponseBody')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.includeResponseBodyHint')}</p>
              </div>
              <Toggle
                checked={data.httpxIncludeResponse}
                onChange={(checked) => updateField('httpxIncludeResponse', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.includeResponseHeaders')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.includeResponseHeadersHint')}</p>
              </div>
              <Toggle
                checked={data.httpxIncludeResponseHeaders}
                onChange={(checked) => updateField('httpxIncludeResponseHeaders', checked)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.pageTypeJev')}</h3>
            <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)' }}>
              <AiToggleLabel
                label={t('projects.aiHook.httpxJevPageType.label')}
                tooltip={
                  t('projects.aiHook.httpxJevPageType.description') + (!data.aiInPipeline ? ` ${t('projects.nuclei.enableAiPipelineHint')}` : '')
                }
              />
              <JevEngineControl
                variant="jevOnly"
                value={data.httpxJevPageType}
                enabled={data.aiInPipeline}
                jevStatus={jevStatus}
                disabledHint={t('projects.nuclei.enableAiPipelineHint')}
                onSelect={(on) => updateField('httpxJevPageType', on)}
              />
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.customPathsHeaders')}</h3>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.additionalPaths')}</label>
              <div className={styles.fileImportWrap}>
                <textarea
                  className="textarea"
                  value={(data.httpxPaths ?? []).join('\n')}
                  onChange={(e) => updateField('httpxPaths', e.target.value.split('\n').filter(Boolean))}
                  placeholder={t('projects.httpx.pathsPlaceholder')}
                  rows={3}
                />
                <FileImportButton
                  variant="textarea"
                  fieldName={t('projects.httpx.additionalPaths')}
                  onImport={(values) => updateField('httpxPaths', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.httpx.pathsHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.customHeaders')}</label>
              <div className={styles.fileImportWrap}>
                <textarea
                  className="textarea"
                  value={(data.httpxCustomHeaders ?? []).join('\n')}
                  onChange={(e) => updateField('httpxCustomHeaders', e.target.value.split('\n').filter(Boolean))}
                  placeholder={t('projects.httpx.headersPlaceholder')}
                  rows={3}
                />
                <FileImportButton
                  variant="textarea"
                  fieldName={t('projects.httpx.customHeaders')}
                  onImport={(values) => updateField('httpxCustomHeaders', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.httpx.headersHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.statusCodeFilters')}</h3>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.matchStatusCodes')}</label>
              <div className={styles.fileImportWrap}>
                <input
                  type="text"
                  className="textInput"
                  value={(data.httpxMatchCodes ?? []).join(', ')}
                  onChange={(e) => updateField('httpxMatchCodes', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                  placeholder={t('projects.httpx.matchCodesPlaceholder')}
                />
                <FileImportButton
                  fieldName={t('projects.httpx.statusCodeFilters')}
                  validator={(t) => /^\d+$/.test(t)}
                  onImport={(values) => updateField('httpxMatchCodes', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.httpx.whitelistHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.httpx.filterStatusCodes')}</label>
              <div className={styles.fileImportWrap}>
                <input
                  type="text"
                  className="textInput"
                  value={(data.httpxFilterCodes ?? []).join(', ')}
                  onChange={(e) => updateField('httpxFilterCodes', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                  placeholder={t('projects.httpx.filterCodesPlaceholder')}
                />
                <FileImportButton
                  fieldName={t('projects.httpx.statusCodeFilters')}
                  validator={(t) => /^\d+$/.test(t)}
                  onImport={(values) => updateField('httpxFilterCodes', values)}
                />
              </div>
              <span className={styles.fieldHint}>{t('projects.httpx.blacklistHint')}</span>
            </div>
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.wappalyzer')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.enableWappalyzer')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.wappalyzerHint')}</p>
                <TimeEstimate estimate={t('projects.httpx.wappalyzerEstimate')} />
              </div>
              <Toggle
                checked={data.wappalyzerEnabled}
                onChange={(checked) => updateField('wappalyzerEnabled', checked)}
              />
            </div>
            {data.wappalyzerEnabled && (
              <>
                <div className={styles.fieldRow}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.httpx.minConfidence')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.wappalyzerMinConfidence}
                      onChange={(e) => updateField('wappalyzerMinConfidence', parseInt(e.target.value) || 50)}
                      min={0}
                      max={100}
                    />
                    <span className={styles.fieldHint}>{t('projects.httpx.minConfidenceHint')}</span>
                  </div>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.httpx.cacheTtl')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.wappalyzerCacheTtlHours}
                      onChange={(e) => updateField('wappalyzerCacheTtlHours', parseInt(e.target.value) || 24)}
                      min={1}
                    />
                    <span className={styles.fieldHint}>{t('projects.httpx.cacheTtlHint')}</span>
                  </div>
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.httpx.requireHtmlBody')}</span>
                    <p className={styles.toggleDescription}>{t('projects.httpx.requireHtmlBodyHint')}</p>
                  </div>
                  <Toggle
                    checked={data.wappalyzerRequireHtml}
                    onChange={(checked) => updateField('wappalyzerRequireHtml', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.httpx.autoUpdateDatabase')}</span>
                    <p className={styles.toggleDescription}>{t('projects.httpx.autoUpdateDatabaseHint')}</p>
                  </div>
                  <Toggle
                    checked={data.wappalyzerAutoUpdate}
                    onChange={(checked) => updateField('wappalyzerAutoUpdate', checked)}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.httpx.npmVersion')}</label>
                  <input
                    type="text"
                    className="textInput"
                    value={data.wappalyzerNpmVersion}
                    disabled
                  />
                  <span className={styles.fieldHint}>{t('projects.httpx.npmVersionHint')}</span>
                </div>
              </>
            )}
          </div>

          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.httpx.bannerGrabbing')}</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.httpx.enableBannerGrabbing')}</span>
                <p className={styles.toggleDescription}>{t('projects.httpx.bannerGrabbingHint')}</p>
              </div>
              <Toggle
                checked={data.bannerGrabEnabled}
                onChange={(checked) => updateField('bannerGrabEnabled', checked)}
              />
            </div>
            {data.bannerGrabEnabled && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.httpx.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.bannerGrabTimeout}
                    onChange={(e) => updateField('bannerGrabTimeout', parseInt(e.target.value) || 5)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.httpx.bannerTimeoutHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.httpx.threads')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.bannerGrabThreads}
                    onChange={(e) => updateField('bannerGrabThreads', parseInt(e.target.value) || 20)}
                    min={1}
                  />
                  <span className={styles.fieldHint}>{t('projects.httpx.bannerThreadsHint')}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.httpx.maxBannerLength')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.bannerGrabMaxLength}
                    onChange={(e) => updateField('bannerGrabMaxLength', parseInt(e.target.value) || 1000)}
                    min={100}
                    max={5000}
                  />
                  <span className={styles.fieldHint}>{t('projects.httpx.maxBannerLengthHint')}</span>
                </div>
              </div>
            )}
          </div>
          </>
          )}

          <RegistryFields
            keys={['wappalyzerNpmVersion']}
            data={data}
            updateField={updateField}
            title={t('projects.httpx.advanced')}
            description={t('projects.httpx.registryDescription')}
          />
        </div>
      )}
    </div>
  )
}
