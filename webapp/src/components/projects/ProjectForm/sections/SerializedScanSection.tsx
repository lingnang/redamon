'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Binary, Play } from 'lucide-react'
import { Toggle } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface SerializedScanSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

/**
 * Serialized object scan: a passive, in-memory recon module (GROUP 5b, beside
 * JS Recon). It flags serialized-object signatures across every family as
 * info-severity :Vulnerability candidates; the agent's deserialization skill
 * confirms them out of band. TrafficMind (capture proxy) is a soft prerequisite
 * -- without captured traffic the agent has no request-side corpus to confirm
 * against, so we surface a warning rather than block (plan §4.1).
 */
export function SerializedScanSection({ data, updateField, onRun }: SerializedScanSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const jevStatus = useHasJevProvider()

  const d = data as unknown as {
    serializedScanEnabled?: boolean
    captureProxyEnabled?: boolean
    attackSkillConfig?: unknown
  }
  const enabled = !!d.serializedScanEnabled
  const captureOff = !d.captureProxyEnabled

  // The recon module only FLAGS candidates; the agent's built-in
  // `deserialization` skill is what CONFIRMS and promotes them. Mirror
  // AttackSkillsSection.isBuiltInEnabled exactly: present-and-not-false is on,
  // and a missing key is off (the shipped default), matching the agent's
  // get_enabled_builtin_skills. So the alert fires when the scan is on but the
  // confirming skill is not, i.e. the detect->confirm loop is half-wired.
  const builtIn: Record<string, unknown> =
    d.attackSkillConfig && typeof d.attackSkillConfig === 'object'
      && 'builtIn' in (d.attackSkillConfig as Record<string, unknown>)
      ? ((d.attackSkillConfig as { builtIn?: Record<string, unknown> }).builtIn ?? {})
      : {}
  const deserSkillOn = 'deserialization' in builtIn ? builtIn.deserialization !== false : false

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Binary size={16} />
          {t('projects.serializedScan.title')}
          <NodeInfoTooltip section="SerializedScan" />
          <span className={styles.badgePassive}>{t('projects.serializedScan.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && enabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.serializedScan.run')}
            >
              <Play size={10} /> {t('projects.serializedScan.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={enabled}
              onChange={(checked) => updateField('serializedScanEnabled' as keyof FormData, checked as never)}
              aria-label={t('projects.serializedScan.title')}
            />
          </div>
          <ChevronDown size={16} className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.serializedScan.description')}
          </p>

          {enabled && (
          <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)' }}>
            <AiToggleLabel
              label={t('projects.serializedScan.rankCandidates')}
              tooltip={
                t('projects.serializedScan.rankTooltip') + (!data.aiInPipeline ? ` ${t('projects.nuclei.enableAiPipelineHint')}` : '')
              }
            />
            <JevEngineControl
              variant="jevOnly"
              value={data.serializedScanJevRank}
              enabled={data.aiInPipeline}
              jevStatus={jevStatus}
              disabledHint={t('projects.nuclei.enableAiPipelineHint')}
              onSelect={(on) => updateField('serializedScanJevRank', on)}
            />
          </div>
          )}

          {enabled && !deserSkillOn && (
            <p className={`${styles.fieldHint} ${styles.fieldHintCaution}`} role="alert">
              <strong>{t('projects.serializedScan.halfCycleTitle')}</strong> {t('projects.serializedScan.halfCycleBody')}
            </p>
          )}

          {enabled && captureOff && (
            <p className={`${styles.fieldHint} ${styles.fieldHintCaution}`}>
              {t('projects.serializedScan.captureHint')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
