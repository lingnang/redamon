'use client'

import { useState } from 'react'
import { ChevronDown, DoorOpen, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { RegistryFields } from '../RegistryFields'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface RouteExposureSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
  /** Opens Target & Modules, where the authentication profile is set. */
  onOpenAuth?: () => void
  /** Opens AI Agent > Agent Skills, where Broken Access Control is turned on. */
  onOpenAgentSkills?: () => void
}

/** A tab name inside a hint: a link when the form can switch tabs, plain text otherwise. */
function TabLink({ onOpen, children }: { onOpen?: () => void; children: React.ReactNode }) {
  if (!onOpen) return <>{children}</>
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{ background: 'none', border: 0, padding: 0, color: 'var(--accent-primary)',
               fontWeight: 500, cursor: 'pointer' }}
    >
      {children}
    </button>
  )
}

/**
 * Route exposure: an active GROUP 6 Phase A scanner. It requests the routes
 * recon found plus the ones it generates, anonymously and logged in, and writes
 * leads for the agent and findings a signature proves.
 */
export function RouteExposureSection({ data, updateField, onRun, onOpenAuth, onOpenAgentSkills }: RouteExposureSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const enabled = !!data.routeExposureEnabled
  const jevStatus = useHasJevProvider()
  // Read as the agent reads it (get_enabled_builtin_skills): only a truthy value
  // is on, so a project saved before a skill existed shows the alert.
  const builtIn = (data.attackSkillConfig as { builtIn?: Record<string, unknown> } | null)?.builtIn ?? {}
  const skillOn = (id: string) => !!builtIn[id]

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <DoorOpen size={16} />
          {t('projects.routeExposure.title')}
          <NodeInfoTooltip section="RouteExposure" />
          <WikiInfoButton target="RouteExposure" />
          <span className={styles.badgeActive}>{t('projects.routeExposure.active')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && enabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.routeExposure.run')}
            >
              <Play size={10} /> {t('projects.routeExposure.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={enabled}
              onChange={(checked) => updateField('routeExposureEnabled', checked ?? false)}
              aria-label={t('projects.routeExposure.enable')}
            />
          </div>
          <ChevronDown size={16} className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.routeExposure.description')}
          </p>

          {enabled && !skillOn('access_control') && (
            <p className={`${styles.fieldHint} ${styles.fieldHintCaution}`} role="alert">
              <strong>{t('projects.routeExposure.halfCycleTitle')}</strong> {t('projects.routeExposure.halfCycleBody')}
            </p>
          )}
          {enabled && (!skillOn('path_traversal') || !skillOn('rce')) && (
            <p className={styles.fieldHint}>
              {t('projects.routeExposure.pathTraversalHint')}
            </p>
          )}

          {enabled && (
            <>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.routeExposure.whatRequests')}</label>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.seedPaths')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.seedPathsHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureSeedPaths ?? true}
                    onChange={(c) => updateField('routeExposureSeedPaths', c ?? true)}
                    aria-label={t('projects.routeExposure.seedPaths')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.vcsFiles')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.vcsFilesHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureVcsFiles ?? true}
                    onChange={(c) => updateField('routeExposureVcsFiles', c ?? true)}
                    aria-label={t('projects.routeExposure.vcsFiles')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.backupFiles')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.backupFilesHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureBackupFiles ?? true}
                    onChange={(c) => updateField('routeExposureBackupFiles', c ?? true)}
                    aria-label={t('projects.routeExposure.backupFiles')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.olderApiVersions')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.olderApiVersionsHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureVersionVariants ?? true}
                    onChange={(c) => updateField('routeExposureVersionVariants', c ?? true)}
                    aria-label={t('projects.routeExposure.olderApiVersions')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.siblingRoutes')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.siblingRoutesHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureSiblings ?? true}
                    onChange={(c) => updateField('routeExposureSiblings', c ?? true)}
                    aria-label={t('projects.routeExposure.siblingRoutes')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.frameworkPaths')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.frameworkPathsHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureFrameworkSeeds ?? true}
                    onChange={(c) => updateField('routeExposureFrameworkSeeds', c ?? true)}
                    aria-label={t('projects.routeExposure.frameworkPaths')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.followCatalogs')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.followCatalogsHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureFollowCatalogs ?? true}
                    onChange={(c) => updateField('routeExposureFollowCatalogs', c ?? true)}
                    aria-label={t('projects.routeExposure.followCatalogs')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.gitWalkProof')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.gitWalkProofHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureGitWalk ?? true}
                    onChange={(c) => updateField('routeExposureGitWalk', c ?? true)}
                    aria-label={t('projects.routeExposure.gitWalkProof')}
                  />
                </div>

                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.crossHost')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.crossHostHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureCrossHost ?? false}
                    onChange={(c) => updateField('routeExposureCrossHost', c ?? false)}
                    aria-label={t('projects.routeExposure.crossHost')}
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.routeExposure.whatCompares')}</label>
                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.compareLoggedIn')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.compareLoggedInHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureCompareLoggedIn ?? true}
                    onChange={(c) => updateField('routeExposureCompareLoggedIn', c ?? true)}
                    aria-label={t('projects.routeExposure.compareLoggedIn')}
                  />
                </div>
                <p className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
                  {t('projects.routeExposure.authProfileHint')}
                  <TabLink onOpen={onOpenAuth}>{t('projects.routeExposure.authTabLink')}</TabLink>
                  {t('projects.routeExposure.authProfileHintSeparator')}{t('projects.routeExposure.authProfileHintTail')}
                </p>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.routeExposure.whatReads')}</label>
                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.piiDetection')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.piiDetectionHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposurePiiDetection ?? true}
                    onChange={(c) => updateField('routeExposurePiiDetection', c ?? true)}
                    aria-label={t('projects.routeExposure.piiDetection')}
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.routeExposure.whatChecksSensitiveRoutes')}</label>
                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.cors')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.corsHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureCorsRider ?? true}
                    onChange={(c) => updateField('routeExposureCorsRider', c ?? true)}
                    aria-label={t('projects.routeExposure.cors')}
                  />
                </div>
                <div className={styles.toggleRow}>
                  <div>
                    <div className={styles.toggleLabel}>{t('projects.routeExposure.cacheable')}</div>
                    <div className={styles.toggleDescription}>
                      {t('projects.routeExposure.cacheableHint')}
                    </div>
                  </div>
                  <Toggle
                    checked={data.routeExposureCacheRider ?? true}
                    onChange={(c) => updateField('routeExposureCacheRider', c ?? true)}
                    aria-label={t('projects.routeExposure.cacheable')}
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.routeExposure.jevDecisions')}</label>
                <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)' }}>
                  <AiToggleLabel
                    label={t('projects.routeExposure.rankRoutes')}
                    tooltip={
                      t('projects.routeExposure.rankRoutesTooltip') + (!data.aiInPipeline ? ` ${t('projects.nuclei.enableAiPipelineHint')}` : '')
                    }
                  />
                  <JevEngineControl
                    variant="jevOnly"
                    value={data.routeExposureJevRank}
                    enabled={data.aiInPipeline}
                    jevStatus={jevStatus}
                    disabledHint={t('projects.nuclei.enableAiPipelineHint')}
                    onSelect={(on) => updateField('routeExposureJevRank', on)}
                  />
                </div>
                <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)' }}>
                  <AiToggleLabel
                    label={t('projects.routeExposure.spotLoginWalls')}
                    tooltip={
                      t('projects.routeExposure.spotLoginWallsTooltip') + (!data.aiInPipeline ? ` ${t('projects.nuclei.enableAiPipelineHint')}` : '')
                    }
                  />
                  <JevEngineControl
                    variant="jevOnly"
                    value={data.routeExposureJevWallCheck}
                    enabled={data.aiInPipeline}
                    jevStatus={jevStatus}
                    disabledHint='Enable "AI in Pipeline" in the Target tab to turn this on.'
                    onSelect={(on) => updateField('routeExposureJevWallCheck', on)}
                  />
                </div>
                <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)' }}>
                  <AiToggleLabel
                    label={t('projects.routeExposure.assessLeads')}
                    tooltip={
                      t('projects.routeExposure.assessLeadsTooltip') + (!data.aiInPipeline ? ` ${t('projects.nuclei.enableAiPipelineHint')}` : '')
                    }
                  />
                  <JevEngineControl
                    variant="jevOnly"
                    value={data.routeExposureJevAssess}
                    enabled={data.aiInPipeline}
                    jevStatus={jevStatus}
                    disabledHint='Enable "AI in Pipeline" in the Target tab to turn this on.'
                    onSelect={(on) => updateField('routeExposureJevAssess', on)}
                  />
                </div>
              </div>
            </>
          )}

          {enabled && (
            <RegistryFields
              keys={['routeExposureMaxRps', 'routeExposureWorkers', 'routeExposureTimeout', 'routeExposureMaxRoutesPerHost', 'routeExposureMaxRoutesTotal']}
              data={data}
              updateField={updateField}
              title={t('projects.routeExposure.advanced')}
              description={t('projects.routeExposure.registryDescription')}
            />
          )}
        </div>
      )}
    </div>
  )
}
