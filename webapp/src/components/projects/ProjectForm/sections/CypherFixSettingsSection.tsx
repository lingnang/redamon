'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, Shield, X } from 'lucide-react'
import { Toggle, WikiInfoButton, useToast } from '@/components/ui'
import { ModelPicker } from '@/components/shared/ModelPicker'
import { useFeatureModelGate, useSaveFeatureModel } from '@/components/shared/FeatureModelGate'
import { useModelOptions } from '@/hooks/useModelOptions'
import { selectFeatureModels, useUserSettings } from '@/hooks/useUserSettings'
import { modelAllowedForFeature, type FeatureId } from '@/lib/llmFeatures'
import type { Project } from '@prisma/client'
import { useOwnerCatalogSource } from '@/hooks/useOwnerCatalog'
import styles from '../ProjectForm.module.css'
import { numericDefault } from '../formDefaults'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface CypherFixSettingsSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

const ACCOUNT_MODEL_FEATURES: FeatureId[] = ['triage', 'codefix']
const NOTHING_SAVED: Record<string, string> = {}

/**
 * The Triage review and CodeFix models. They belong to the user, not to this
 * project: the same value is edited in Global Settings → LLM Providers →
 * Models by feature, and every project of this user runs on it. Each change is
 * saved at once, outside the project form's own Save.
 */
function AccountFeatureModels() {
  const { t } = useI18n()
  const toast = useToast()
  const { userId } = useFeatureModelGate()
  const saveModel = useSaveFeatureModel()
  const listed = useModelOptions(userId, { enabled: !!userId })
  const models = listed.data ?? null
  const modelsFailed = listed.isError
  const savedRead = useUserSettings(userId, { select: selectFeatureModels })
  // An unreadable map shows every model as not set, as before the shared read.
  const saved = savedRead.data ?? (savedRead.isError ? NOTHING_SAVED : null)
  const [saving, setSaving] = useState<FeatureId | null>(null)

  const save = async (featureId: FeatureId, model: string) => {
    if (!userId || saving || model === (saved?.[featureId] ?? '')) return
    const label = t(featureId === 'triage' ? 'projects.cypherfix.triageModel' : 'projects.cypherfix.codefixModel')
    setSaving(featureId)
    try {
      await saveModel(userId, featureId, model)
      toast.success(model ? t('projects.cypherfix.modelNowUses').replace('{feature}', label).replace('{model}', model) : t('projects.cypherfix.modelCleared').replace('{feature}', label))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('projects.cypherfix.modelSaveFailed').replace('{feature}', label))
    } finally {
      setSaving(null)
    }
  }

  return (
    <>
      {ACCOUNT_MODEL_FEATURES.map(featureId => {
        const label = t(featureId === 'triage' ? 'projects.cypherfix.triageModel' : 'projects.cypherfix.codefixModel')
        const value = saved?.[featureId] ?? ''
        return (
          <div key={featureId} className={styles.fieldGroup} data-feature-model-field={featureId}>
            <label className={styles.fieldLabel}>{label} {t('projects.cypherfix.modelLabelSuffix')}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                {modelsFailed ? (
                  <input className="textInput" value={value || t('projects.cypherfix.notSet')} readOnly aria-label={`${label} ${t('projects.cypherfix.modelLabelSuffix')}`} />
                ) : (
                  <ModelPicker
                    userId={userId}
                    value={value}
                    onChange={id => void save(featureId, id)}
                    models={models ?? {}}
                    hideManualFallback
                    filter={id => modelAllowedForFeature(featureId, id)}
                    disabled={!userId || !models || saved === null || saving === featureId}
                    emptyLabel={models && saved ? t('projects.cypherfix.chooseModel') : t('projects.cypherfix.loadingModels')}
                  />
                )}
              </div>
              {value && !modelsFailed && (
                <button
                  type="button"
                  className="iconButton"
                  onClick={() => void save(featureId, '')}
                  disabled={saving === featureId}
                  title={t('projects.cypherfix.clearModel').replace('{feature}', label)}
                  aria-label={t('projects.cypherfix.clearModel').replace('{feature}', label)}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <span className={styles.fieldHint}>
              {t(featureId === 'triage' ? 'projects.cypherfix.triageModelHint' : 'projects.cypherfix.codefixModelHint')}
              <br />
              {t('projects.cypherfix.modelAppliesToAll')}
            </span>
          </div>
        )
      })}
    </>
  )
}

export function CypherFixSettingsSection({ data, updateField }: CypherFixSettingsSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  // A collaborator's form (step 5.7): the two models are the OWNER's account settings, which the
  // owner's runs use; the collaborator's own account settings would mean nothing here.
  const ownerForm = useOwnerCatalogSource() !== null

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Shield size={16} />
          {t('projects.cypherfix.title')}
          <WikiInfoButton target="CypherFixSettings" />
        </h2>
        <ChevronDown
          size={16}
          className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`}
        />
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.cypherfix.description')}
          </p>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.cypherfix.githubToken')}</label>
              <input
                type="password"
                className="textInput"
                value={data.cypherfixGithubToken ?? ''}
                onChange={(e) => updateField('cypherfixGithubToken', e.target.value)}
                placeholder={t('projects.cypherfix.githubTokenPlaceholder')}
              />
              <span className={styles.fieldHint}>
                {t('projects.cypherfix.githubTokenHint')}
              </span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.cypherfix.defaultRepository')}</label>
              <input
                type="text"
                className="textInput"
                value={data.cypherfixDefaultRepo}
                onChange={(e) => updateField('cypherfixDefaultRepo', e.target.value)}
                placeholder={t('projects.cypherfix.defaultRepositoryPlaceholder')}
              />
              <span className={styles.fieldHint}>
                {t('projects.cypherfix.defaultRepositoryHint')}
              </span>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.cypherfix.defaultBranch')}</label>
              <input
                type="text"
                className="textInput"
                value={data.cypherfixDefaultBranch}
                onChange={(e) => updateField('cypherfixDefaultBranch', e.target.value)}
                placeholder={t('projects.cypherfix.defaultBranchPlaceholder')}
              />
              <span className={styles.fieldHint}>
                {t('projects.cypherfix.defaultBranchHint')}
              </span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.cypherfix.branchPrefix')}</label>
              <input
                type="text"
                className="textInput"
                value={data.cypherfixBranchPrefix}
                onChange={(e) => updateField('cypherfixBranchPrefix', e.target.value)}
                placeholder={t('projects.cypherfix.branchPrefixPlaceholder')}
              />
              <span className={styles.fieldHint}>
                {t('projects.cypherfix.branchPrefixHint')}
              </span>
            </div>
          </div>

          <div className={styles.toggleRow}>
            <div>
              <span className={styles.toggleLabel}>{t('projects.cypherfix.requireApproval')}</span>
              <p className={styles.toggleDescription}>
                {t('projects.cypherfix.requireApprovalHint')}
              </p>
            </div>
            <Toggle
              checked={data.cypherfixRequireApproval}
              onChange={(checked) => updateField('cypherfixRequireApproval', checked)}
            />
          </div>

          <div className={styles.fieldRow}>
            {ownerForm ? (
              <p className={styles.fieldHint} data-testid="owner-feature-models">
                {t('projects.cypherfix.ownerModelsHint')}
              </p>
            ) : (
              <AccountFeatureModels />
            )}
          </div>

          {/* How much a triage run may spend on the AI review */}
          <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.cypherfix.priorityBoardFindings')}</label>
              <input
                type="number"
                min={0}
                max={1000}
                step={10}
                className="textInput"
                value={data.triageReviewBudget ?? numericDefault('triageReviewBudget')}
                onChange={(e) => {
                  // Not `||`: a typed 0 is a real value here (no AI review).
                  const n = parseInt(e.target.value, 10)
                  updateField('triageReviewBudget', Number.isNaN(n) ? numericDefault('triageReviewBudget') : n)
                }}
              />
              <span className={styles.fieldHint}>
                {t('projects.cypherfix.priorityBoardFindingsHint')}
              </span>
            </div>
          </div>

        </div>
      )}
    </div>
  )
}
