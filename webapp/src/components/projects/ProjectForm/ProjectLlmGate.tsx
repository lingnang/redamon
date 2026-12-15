'use client'

import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Cpu, Bot, Sparkles, ArrowRight } from 'lucide-react'
import { ModelPicker } from '@/components/shared/ModelPicker'
import { excludeLoop } from '@/lib/agentInTheLoop'
import { bothModelsSelected } from './projectLlmGate.logic'
import styles from './ProjectForm.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * The layer the save gates (provider, model choice, blocked target) open in. A save can start
 * inside a node's settings Modal on the workflow view, which is portaled to document.body at
 * z-index 1200: a gate rendered in the form's own tree sat under it, invisible, and the save
 * waited on it with no message. The gates go to document.body at the same z-index, so the one
 * opened last is on top, an alert raised after a gate stays above it, and no ancestor's
 * stacking context can hold them under.
 */
export function GateLayer({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return <>{children}</>
  return createPortal(children, document.body)
}

/**
 * Blocking modal shown when a user tries to create a project without any
 * LLM provider configured. Both the agent and the AI recon pipeline need one,
 * so creation cannot continue until a provider is added in Global Settings.
 */
export function ProviderRequiredModal({
  onCancel,
  onUseLoop,
}: {
  onCancel: () => void
  /** Offered while Agent in the Loop is on: it needs no provider. */
  onUseLoop?: () => void
}) {
  const { t } = useI18n()
  const router = useRouter()
  return (
    <GateLayer>
      <div className={styles.guardrailOverlay}>
        <div className={styles.gateModal}>
          <div className={styles.gateIconWrapper}>
            <Cpu size={28} />
          </div>
          <h2 className={styles.gateTitle}>{t('projects.llmGate.configureProviderFirst')}</h2>
          <p className={styles.gateMessage}>
            {t('projects.llmGate.providerRequiredDescription')}
          </p>
          <div className={styles.gateActions}>
            <button type="button" className="secondaryButton" onClick={onCancel}>
              {t('projects.llmGate.backToProjects')}
            </button>
            {onUseLoop && (
              <button
                type="button"
                className="secondaryButton"
                onClick={onUseLoop}
                title={t('projects.llmGate.agentInLoopHint')}
              >
                {t('projects.llmGate.useAgentInLoop')}
              </button>
            )}
            <button
              type="button"
              className="primaryButton"
              onClick={() => router.push('/settings')}
            >
              {t('projects.llmGate.configureProvider')}
              <ArrowRight size={14} />
            </button>
          </div>
          {onUseLoop && (
            <p className={styles.gateHint}>
              {t('projects.llmGate.agentInLoopReconHint')}
            </p>
          )}
        </div>
      </div>
    </GateLayer>
  )
}

interface ModelSelectionModalProps {
  userId?: string | null
  agentModel: string
  aiPipelineModel: string
  onChangeAgent: (id: string) => void
  onChangeAiPipeline: (id: string) => void
  onConfirm: () => void
  onCancel: () => void
  /** Agent in the Loop with no provider: the pipeline model may stay unset. */
  pipelineOptional?: boolean
}

/**
 * Forced model-selection modal shown on save when either the agent model or the
 * AI pipeline model is unset. Both must be picked before the project is saved.
 * The chosen models are remembered as per-user defaults for the next project.
 */
export function ModelSelectionModal({
  userId,
  agentModel,
  aiPipelineModel,
  onChangeAgent,
  onChangeAiPipeline,
  onConfirm,
  onCancel,
  pipelineOptional = false,
}: ModelSelectionModalProps) {
  const { t } = useI18n()
  const ready = bothModelsSelected(agentModel, aiPipelineModel, pipelineOptional)
  return (
    <GateLayer>
      <div className={styles.guardrailOverlay}>
        <div className={styles.gateModalWide}>
          <div className={styles.gateIconWrapper}>
            <Sparkles size={28} />
          </div>
          <h2 className={styles.gateTitle}>{t('projects.llmGate.selectAiModels')}</h2>
          <p className={styles.gateMessage}>
            {t('projects.llmGate.selectModelsDescription')}
          </p>

          <div className={styles.gateField}>
            <label className={styles.gateLabel}>
              <Bot size={14} /> {t('projects.llmGate.agentModel')}
            </label>
            <span className={styles.gateHint}>
              {t('projects.llmGate.agentModelHint')}
            </span>
            <ModelPicker
              userId={userId}
              value={agentModel}
              onChange={onChangeAgent}
              placeholder={t('projects.llmGate.searchAgentModels')}
            />
          </div>

          <div className={styles.gateField}>
            <label className={styles.gateLabel}>
              <Cpu size={14} /> {t('projects.llmGate.aiReconModel')}
            </label>
            <span className={styles.gateHint}>
              {t('projects.llmGate.aiReconModelHint')}
            </span>
            {pipelineOptional && (
              <span className={styles.gateHint} role="note">
                {t('projects.llmGate.reconModelRequiredHint')}
              </span>
            )}
            <ModelPicker
              userId={userId}
              value={aiPipelineModel}
              onChange={onChangeAiPipeline}
              placeholder={t('projects.llmGate.searchPipelineModels')}
              filter={excludeLoop}
            />
          </div>

          <div className={styles.gateActions}>
            <button type="button" className="secondaryButton" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="primaryButton"
              disabled={!ready}
              onClick={onConfirm}
              title={ready ? t('projects.llmGate.saveWithSelectedModels') : t('projects.llmGate.selectBothModels')}
            >
              Save Project
            </button>
          </div>
        </div>
      </div>
    </GateLayer>
  )
}
