'use client'

import { useState } from 'react'
import { ChevronDown, Brain, Play } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { NodeInfoTooltip } from '../NodeInfoTooltip'
import { AiToggleLabel } from '../AiToggleLabel'
import { JevEngineControl } from '../JevEngineControl'
import { useHasJevProvider } from '@/hooks/useHasJevProvider'
import { useI18n } from '@/i18n/I18nProvider'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface ResourceEnumAiSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  onRun?: () => void
}

export function ResourceEnumAiSection({ data, updateField, onRun }: ResourceEnumAiSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const masterOn = data.resourceEnumAiClassifierEnabled ?? true
  const jevStatus = useHasJevProvider()

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Brain size={16} />
          {t('projects.resourceEnumAi.title')}
          <NodeInfoTooltip section="EndpointAiClassifier" />
          <WikiInfoButton target="EndpointAiClassifier" />
          <span className={styles.badgePassive}>{t('projects.resourceEnumAi.passive')}</span>
        </h2>
        <div className={styles.sectionHeaderRight}>
          {onRun && masterOn && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRun() }}
              className={styles.runPartialButton}
              title={t('projects.resourceEnumAi.runTitle')}
            >
              <Play size={10} /> {t('projects.resourceEnumAi.runPartial')}
            </button>
          )}
          <div onClick={(e) => e.stopPropagation()}>
            <Toggle
              checked={masterOn}
              onChange={(checked) => updateField('resourceEnumAiClassifierEnabled', checked)}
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
            {t('projects.resourceEnumAi.description')}
          </p>

          {masterOn && (
            <div className={styles.subSection}>
              <h3 className={styles.subSectionTitle}>{t('projects.resourceEnumAi.classifiers')}</h3>
              <p className={styles.fieldHint}>
                {t('projects.resourceEnumAi.classifierHint')}
              </p>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.resourceEnumAi.pathClassifier')}</span>
                  <p className={styles.toggleDescription}>
                    {t('projects.resourceEnumAi.pathDescription')}
                  </p>
                </div>
                <Toggle
                  checked={data.resourceEnumAiPathClassifierEnabled ?? true}
                  onChange={(checked) => updateField('resourceEnumAiPathClassifierEnabled', checked)}
                />
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.resourceEnumAi.ragFlag')}</span>
                  <p className={styles.toggleDescription}>
                    {t('projects.resourceEnumAi.ragDescription')}
                  </p>
                </div>
                <Toggle
                  checked={data.resourceEnumAiRagPathFlagEnabled ?? true}
                  onChange={(checked) => updateField('resourceEnumAiRagPathFlagEnabled', checked)}
                />
              </div>

              <div className={styles.toggleRow}>
                <div>
                  <span className={styles.toggleLabel}>{t('projects.resourceEnumAi.paramFlag')}</span>
                  <p className={styles.toggleDescription}>
                    {t('projects.resourceEnumAi.paramDescription')}
                  </p>
                </div>
                <Toggle
                  checked={data.resourceEnumAiParamInjectableFlagEnabled ?? true}
                  onChange={(checked) => updateField('resourceEnumAiParamInjectableFlagEnabled', checked)}
                />
              </div>
            </div>
          )}

          {/* Not part of the classifier above, so outside its master toggle. */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.resourceEnumAi.toolHealth')}</h3>
            <p className={styles.fieldHint}>
              {t('projects.resourceEnumAi.toolHealthDescription')}
            </p>
            <div className={styles.toggleRow} style={{ alignItems: 'center', gap: 'var(--space-2)' }}>
              <AiToggleLabel
                label={t('projects.resourceEnumAi.readToolErrors')}
                tooltip={
                  'When an empty result\'s error output fits neither a routine line nor a known ' +
                  'failure, Jev is asked whether it describes a transient failure a second run could ' +
                  'fix. At most 20 questions per run, with header values redacted. The verdict is ' +
                  'kept in the recon output next to the coverage gap; no tool is re-run. Same switch ' +
                  'as in the Target tab AI panel. ' +
                  (!data.aiInPipeline ? 'Enable "AI in Pipeline" in the Target tab to use this.' : '')
                }
              />
              <JevEngineControl
                variant="jevOnly"
                value={data.resourceEnumJevToolHealth}
                enabled={data.aiInPipeline}
                jevStatus={jevStatus}
                disabledHint={t('projects.resourceEnumAi.aiInPipelineHint')}
                onSelect={(on) => updateField('resourceEnumJevToolHealth', on)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
