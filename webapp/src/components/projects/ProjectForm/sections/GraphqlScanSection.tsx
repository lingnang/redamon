'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, Braces, Play, AlertTriangle } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface GraphqlScanSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  projectId?: string
  mode?: 'create' | 'edit'
  onRun?: () => void
}

export function GraphqlScanSection({ data, updateField, projectId, mode, onRun }: GraphqlScanSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const enabled = data.graphqlSecurityEnabled ?? false
  const authType = data.graphqlAuthType ?? ''

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Braces size={16} />
          {t('projects.graphql.title')}
          <NodeInfoTooltip section="GraphqlScan" />
          <WikiInfoButton target="GraphqlScan" />
          <span className={styles.badgeActive}>{t('projects.toolStatus.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && enabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.graphql.run')}
            >
              <Play size={10} /> {t('projects.runPartialRecon')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={enabled}
              onChange={(checked) => updateField('graphqlSecurityEnabled', checked)}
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
            {t('projects.graphql.description')}
          </p>

          {enabled && (
            <>
              {/* Test Modules */}
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.graphql.securityTests')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.graphql.introspectionTest')}</span>
                    <p className={styles.toggleDescription}>{t('projects.graphql.introspectionHint')}</p>
                  </div>
                  <Toggle
                    checked={data.graphqlIntrospectionTest ?? true}
                    onChange={(checked) => updateField('graphqlIntrospectionTest', checked)}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.graphql.verifySsl')}</span>
                    <p className={styles.toggleDescription}>{t('projects.graphql.verifySslHint')}</p>
                  </div>
                  <Toggle
                    checked={data.graphqlVerifySsl ?? true}
                    onChange={(checked) => updateField('graphqlVerifySsl', checked)}
                  />
                </div>
              </div>

              {/* Execution Limits */}
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.graphql.executionLimits')}</h3>
                <div className={styles.fieldRow}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.graphql.timeout')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.graphqlTimeout ?? 30}
                      onChange={(e) => updateField('graphqlTimeout', parseInt(e.target.value) || 30)}
                      min={1}
                      max={600}
                    />
                    <span className={styles.fieldHint}>{t('projects.graphql.timeoutHint')}</span>
                  </div>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.graphql.rateLimit')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.graphqlRateLimit ?? 10}
                      onChange={(e) => {
                        // Not `|| 10`: 0 is a real value here (unlimited, per the hint).
                        const n = parseInt(e.target.value)
                        updateField('graphqlRateLimit', Number.isNaN(n) ? 10 : n)
                      }}
                      min={0}
                      max={100}
                    />
                    <span className={styles.fieldHint}>{t('projects.graphql.rateLimitHint')}</span>
                  </div>
                </div>
                <div className={styles.fieldRow}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.graphql.concurrency')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.graphqlConcurrency ?? 5}
                      onChange={(e) => updateField('graphqlConcurrency', parseInt(e.target.value) || 5)}
                      min={1}
                      max={20}
                    />
                    <span className={styles.fieldHint}>{t('projects.graphql.concurrencyHint')}</span>
                  </div>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.graphql.queryDepthLimit')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.graphqlDepthLimit ?? 10}
                      onChange={(e) => updateField('graphqlDepthLimit', parseInt(e.target.value) || 10)}
                      min={1}
                      max={50}
                    />
                    <span className={styles.fieldHint}>{t('projects.graphql.queryDepthLimitHint')}</span>
                  </div>
                </div>
                <div className={styles.fieldRow}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.graphql.retryCount')}</label>
                    <input
                      type="number"
                      className="textInput"
                      value={data.graphqlRetryCount ?? 3}
                      onChange={(e) => updateField('graphqlRetryCount', parseInt(e.target.value) || 3)}
                      min={0}
                      max={10}
                    />
                    <span className={styles.fieldHint}>{t('projects.graphql.retryCountHint')}</span>
                  </div>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.graphql.retryBackoff')}</label>
                    <input
                      type="number"
                      step="0.1"
                      className="textInput"
                      value={data.graphqlRetryBackoff ?? 2.0}
                      onChange={(e) => updateField('graphqlRetryBackoff', parseFloat(e.target.value) || 2.0)}
                      min={0}
                    />
                    <span className={styles.fieldHint}>{t('projects.graphql.retryBackoffHint')}</span>
                  </div>
                </div>
              </div>

              {/* Custom Endpoints */}
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.graphql.targetOverride')}</h3>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.graphql.customEndpoints')}</label>
                  <textarea
                    className="textInput"
                    rows={3}
                    placeholder="https://api.target.com/graphql, https://api.target.com/v1/graphql"
                    value={data.graphqlEndpoints ?? ''}
                    onChange={(e) => updateField('graphqlEndpoints', e.target.value)}
                  />
                  <span className={styles.fieldHint}>
                    {t('projects.graphql.customEndpointsHint')}
                  </span>
                </div>
              </div>

              {/* Authentication */}
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.graphql.authentication')}</h3>
                <div className={styles.fieldRow}>
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>{t('projects.graphql.authType')}</label>
                    <select
                      className="textInput"
                      value={authType}
                      onChange={(e) => updateField('graphqlAuthType', e.target.value)}
                    >
                      <option value="">{t('projects.graphql.auth.none')}</option>
                      <option value="bearer">{t('projects.graphql.auth.bearer')}</option>
                      <option value="basic">{t('projects.graphql.auth.basic')}</option>
                      <option value="cookie">{t('projects.graphql.auth.cookie')}</option>
                      <option value="custom">{t('projects.graphql.auth.custom')}</option>
                    </select>
                    <span className={styles.fieldHint}>{t('projects.graphql.headersHint')}</span>
                  </div>
                  {authType && (
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>{t('projects.graphql.authValue')}</label>
                      <input
                        type="password"
                        className="textInput"
                        value={data.graphqlAuthValue ?? ''}
                        onChange={(e) => updateField('graphqlAuthValue', e.target.value)}
                        placeholder={
                          authType === 'bearer' ? 'eyJhbGci...' :
                          authType === 'basic' ? 'user:password' :
                          authType === 'cookie' ? 'session=abc123; csrf=xyz' :
                          authType === 'custom' ? 'secret-token-value' : ''
                        }
                      />
                      <span className={styles.fieldHint}>
                        {authType === 'basic' && t('projects.graphql.basicAuthEncodingHint')}
                        {authType !== 'basic' && t('projects.graphql.authValueHint')}
                      </span>
                    </div>
                  )}
                </div>
                {authType === 'custom' && (
                  <div className={styles.fieldRow}>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>{t('projects.graphql.customHeaderName')}</label>
                      <input
                        type="text"
                        className="textInput"
                        value={data.graphqlAuthHeader ?? ''}
                        onChange={(e) => updateField('graphqlAuthHeader', e.target.value)}
                        placeholder="X-Api-Key"
                      />
                      <span className={styles.fieldHint}>{t('projects.graphql.customHeaderNameHint')}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* graphql-cop External Scanner (Phase 2 §17) */}
              <GraphqlCopSubSection data={data} updateField={updateField} />
            </>
          )}
        </div>
      )}
    </div>
  )
}

interface GraphqlCopSubSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

function GraphqlCopSubSection({ data, updateField }: GraphqlCopSubSectionProps) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const copEnabled = data.graphqlCopEnabled ?? false

  return (
    <div className={styles.subSection}>
      <h3
        className={styles.subSectionTitle}
        style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronDown
          size={14}
          style={{ transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 150ms' }}
        />
        {t('projects.graphqlCop.title')}
        <span className={styles.badgeActive} style={{ fontSize: '9px' }}>{t('projects.toolStatus.active')}</span>
        <span className={styles.metaBadge}>{t('projects.graphqlCop.checksCount')}</span>
        {copEnabled && (
          <span className={styles.stateBadge}>{t('projects.graphqlCop.enabled')}</span>
        )}
      </h3>

      {expanded && (
        <>
          <p className={styles.sectionDescription} style={{ marginTop: '8px' }}>
            {t('projects.graphqlCop.description')}
          </p>

          <div className={styles.toggleRow}>
            <div>
              <span className={styles.toggleLabel}>{t('projects.graphqlCop.enable')}</span>
              <p className={styles.toggleDescription}>{t('projects.graphqlCop.enableHint')}</p>
            </div>
            <Toggle
              checked={copEnabled}
              onChange={(checked) => updateField('graphqlCopEnabled', checked)}
            />
          </div>

          {copEnabled && (
            <>
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.graphqlCop.timeout')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.graphqlCopTimeout ?? 120}
                    onChange={(e) => updateField('graphqlCopTimeout', parseInt(e.target.value) || 120)}
                    min={10}
                    max={600}
                  />
                  <span className={styles.fieldHint}>{t('projects.graphqlCop.timeoutHint')}</span>
                </div>
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.forceScan')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.forceScanHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopForceScan ?? false}
                  onChange={(checked) => updateField('graphqlCopForceScan', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.debugMode')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.debugModeHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopDebug ?? false}
                  onChange={(checked) => updateField('graphqlCopDebug', checked)}
                />
              </div>

              <h4 className={styles.subSectionTitle} style={{ marginTop: '16px', fontSize: '12px' }}>
                {t('projects.graphqlCop.checksToRun')}
              </h4>
              <p className={styles.fieldHint} style={{ marginBottom: '8px' }}>
                {t('projects.graphqlCop.checksHint')}
              </p>

              {/* Info-leak + CSRF checks (low-noise) */}
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.fieldSuggestions')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.fieldSuggestionsHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestFieldSuggestions ?? true}
                  onChange={(checked) => updateField('graphqlCopTestFieldSuggestions', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.introspection')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.introspectionHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestIntrospection ?? false}
                  onChange={(checked) => updateField('graphqlCopTestIntrospection', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.graphiql')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.graphiqlHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestGraphiql ?? true}
                  onChange={(checked) => updateField('graphqlCopTestGraphiql', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.getQuery')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.getQueryHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestGetMethod ?? true}
                  onChange={(checked) => updateField('graphqlCopTestGetMethod', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.getMutation')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.getMutationHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestGetMutation ?? true}
                  onChange={(checked) => updateField('graphqlCopTestGetMutation', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.postCsrf')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.postCsrfHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestPostCsrf ?? true}
                  onChange={(checked) => updateField('graphqlCopTestPostCsrf', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.traceMode')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.traceModeHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestTraceMode ?? true}
                  onChange={(checked) => updateField('graphqlCopTestTraceMode', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.unhandledErrors')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.unhandledErrorsHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestUnhandledError ?? true}
                  onChange={(checked) => updateField('graphqlCopTestUnhandledError', checked)}
                />
              </div>

              <div className={`${styles.callout} ${styles.calloutDanger}`} style={{ marginTop: '12px' }}>
                <AlertTriangle size={16} />
                <span>
                  <strong>{t('projects.graphqlCop.dosWarningTitle')}</strong> {t('projects.graphqlCop.dosWarningHint')}
                </span>
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.aliasOverloading')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.aliasOverloadingHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestAliasOverloading ?? true}
                  onChange={(checked) => updateField('graphqlCopTestAliasOverloading', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.arrayBatching')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.arrayBatchingHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestBatchQuery ?? true}
                  onChange={(checked) => updateField('graphqlCopTestBatchQuery', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.directiveOverloading')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.directiveOverloadingHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestDirectiveOverloading ?? true}
                  onChange={(checked) => updateField('graphqlCopTestDirectiveOverloading', checked)}
                />
              </div>
              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.graphqlCop.circularQuery')}</span>
                  <p className={styles.toggleDescription}>{t('projects.graphqlCop.circularQueryHint')}</p>
                </div>
                <Toggle
                  checked={data.graphqlCopTestCircularIntrospection ?? true}
                  onChange={(checked) => updateField('graphqlCopTestCircularIntrospection', checked)}
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
