'use client'

import { useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal/Modal'
import { useAlertModal, useToast } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { PluginBadge } from '@/components/plugins/PluginBadge'
import { SafeMarkdown } from '@/components/plugins/host/SafeMarkdown'
import { TextDiff } from '@/components/plugins/host/TextDiff'
import { nameCheckMessage, useSkillNameCheck } from '@/components/settings/useSkillNameCheck'
import { errorMessage } from '@/lib/apiError'
import type { UserSkillReviewModel } from '@/lib/plugins/userSkillReviewModel'
import { DESCRIPTION_MAX_CHARS, NAME_MAX_CHARS } from '@/lib/userSkills'
import { postUserSkillsChanged } from '@/lib/userSkillsChannel'
import { OverrideApiError, rejectChangeSet, saveUserSkillVersion } from './overridesClient'
import { riskCopy } from './riskCopy'
import styles from './OverrideReviewModal.module.css'
import own from './UserSkillReview.module.css'

export type UserSkillDecision = { outcome: 'saved'; skillId: string; name: string; version: number } | { outcome: 'rejected' }

function warnings(m: UserSkillReviewModel, t: (key: MessageKey) => string): { tone: 'warn' | 'block'; text: string }[] {
  const out: { tone: 'warn' | 'block'; text: string }[] = []
  if (!m.source.exists) {
    out.push({ tone: 'warn', text: t('userSkillReview.sourceDeleted').replace('{name}', m.source.nameAtProposal) })
  } else {
    if (m.source.name && m.source.name !== m.source.nameAtProposal) {
      out.push({ tone: 'warn', text: t('userSkillReview.sourceRenamed').replace('{old}', m.source.nameAtProposal).replace('{new}', m.source.name) })
    }
    if (m.source.changedSinceProposal) {
      out.push({ tone: 'warn', text: t('userSkillReview.sourceEdited').replace('{name}', m.source.name ?? m.source.nameAtProposal) })
    }
  }
  if (m.sessionPredatesActive) {
    out.push({ tone: 'warn', text: t('userSkillReview.sessionOlder') })
  }
  if (m.proposer.message) out.push({ tone: 'block', text: m.proposer.message })
  return out
}

/**
 * The review of a proposal for one of the person's own skills: saving it creates a NEW
 * skill (the source is kept), named `<root> vN` unless they type another free name. In a
 * project it can be switched on in place of its source there. Save stays disabled while a
 * limit is reached, flagged lines are unread, or the plugin that proposed it is no longer
 * serving at the version that did.
 */
export function UserSkillReview({
  model,
  scopeOwnerId,
  onClose,
  onDecided,
}: {
  model: UserSkillReviewModel
  scopeOwnerId: string | null
  onClose: () => void
  onDecided: (decision: UserSkillDecision) => void
}) {
  const { confirm } = useAlertModal()
  const { t } = useI18n()
  const toast = useToast()
  const [name, setName] = useState(model.suggestedName)
  const [description, setDescription] = useState(model.source.description ?? '')
  const [acknowledged, setAcknowledged] = useState(false)
  const project = model.project
  const [enableNew, setEnableNew] = useState(!!project)
  const [disableSource, setDisableSource] = useState(!!project && project.sourceEnabled)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const waiting = model.status === 'proposed'
  const check = useSkillNameCheck(scopeOwnerId, name, { sourceId: model.source.id, enabled: waiting && !!name.trim() })
  const flagged = model.parts.flatMap((p) => p.riskFlags)
  const sourceName = model.source.name ?? model.source.nameAtProposal
  const atSkillLimit = model.skillCount >= model.skillLimit
  const projectedEnabled = project
    ? project.enabledCount + (enableNew ? 1 : 0) - (enableNew && disableSource && project.sourceEnabled ? 1 : 0)
    : 0
  const overEnabledLimit = !!project && enableNew && projectedEnabled > project.enabledLimit
  const nameBlocked = !name.trim() || check.state === 'taken' || check.state === 'invalid'
  const saveBlocked = !waiting || busy || atSkillLimit || nameBlocked || (flagged.length > 0 && !acknowledged) ||
    !model.proposer.available || overEnabledLimit

  const save = async () => {
    if (saveBlocked) return
    setBusy(true)
    setSaveError(null)
    try {
      const saved = await saveUserSkillVersion(model.changeSetId, {
        scopeOwnerId,
        name,
        description: description.trim() || null,
        projectId: project?.id ?? null,
        enableNew: !!project && enableNew,
        disableSource: !!project && enableNew && disableSource && project.sourceEnabled,
        acknowledgedRiskLines: flagged.length,
      })
      toast.success(t('userSkillReview.savedAs').replace('{name}', saved.name))
      postUserSkillsChanged({ projectId: project?.id ?? null })
      onDecided({ outcome: 'saved', ...saved })
    } catch (e) {
      if (e instanceof OverrideApiError) {
        setSaveError(e.message)
        if (e.code === 'name_taken' && typeof e.extra.suggestion === 'string') setName(e.extra.suggestion)
      } else {
        setSaveError(errorMessage(e, t('userSkillReview.couldNotSave')))
      }
    } finally {
      setBusy(false)
    }
  }

  const reject = async () => {
    if (busy) return
    const ok = await confirm(t('userSkillReview.rejectConfirmBody').replace('{source}', sourceName), t('userSkillReview.rejectConfirmTitle'), { confirmLabel: t('userSkillReview.reject') })
    if (!ok) return
    setBusy(true)
    try {
      await rejectChangeSet(model.changeSetId, scopeOwnerId)
      toast.success(t('userSkillReview.rejected'))
      onDecided({ outcome: 'rejected' })
    } catch (e) {
      toast.error(errorMessage(e, t('userSkillReview.rejectFailed')))
    } finally {
      setBusy(false)
    }
  }

  const footer = (
    <div className={`${styles.footer} ${own.footer}`}>
      {waiting && (
        <button type="button" className="secondaryButton" onClick={() => void reject()} disabled={busy}>{t('userSkillReview.reject')}</button>
      )}
      <button type="button" className="secondaryButton" onClick={onClose} disabled={busy}>{t('userSkillReview.close')}</button>
      {waiting && (
        <button type="button" className="primaryButton" onClick={() => void save()} disabled={saveBlocked} data-testid="save-new-skill">
          {busy ? <Loader2 size={12} className={styles.spin} /> : null} {t('userSkillReview.saveAsNewSkill')}
        </button>
      )}
    </div>
  )

  return (
    <Modal isOpen onClose={onClose} title={t('userSkillReview.title').replace('{name}', sourceName)} size="xlarge" closeOnOverlayClick={false} footer={footer} className={own.sheet}>
      <div className={`${styles.body} ${own.body}`}>
        <div className={styles.header}>
          <span className={styles.vLine}>{t('userSkillReview.yourSkill')}</span>
          <span>{t('userSkillReview.proposedBy')}</span>
          <PluginBadge label={model.plugin.displayName} />
        </div>
        <p className={styles.scope}>{t('userSkillReview.saveCreatesNew').replace('{name}', sourceName)}</p>

        {!waiting && (
          <div className={styles.warn} role="status">
            {model.status === 'adopted' && model.adopted
              ? t('userSkillReview.savedAs').replace('{name}', model.adopted.name)
              : t('userSkillReview.proposalStatus').replace('{status}', model.status)}
          </div>
        )}

        {warnings(model, t).map((w, i) => (
          <div key={i} className={w.tone === 'block' ? styles.block : styles.warn} role="alert">
            <AlertTriangle size={14} aria-hidden /> {w.text}
          </div>
        ))}

        {model.note && (
          <section className={styles.note}>
            <SafeMarkdown>{model.note}</SafeMarkdown>
          </section>
        )}

        {flagged.length > 0 && (
          <section className={styles.risks} aria-label={t('userSkillReview.riskFlags')}>
            <div className={styles.risksTitle}>
              <AlertTriangle size={14} aria-hidden /> {t('userSkillReview.linesToReview')}
            </div>
            <ul>
              {flagged.map((f, i) => (
                <li key={i}>
                  <code>{f.text}</code>
                  <span className={styles.riskWhy}> — {riskCopy(f.flags)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className={own.diff}>
          <TextDiff
            before={model.parts[0]?.before ?? ''}
            after={model.parts[0]?.after ?? ''}
            beforeLabel={`${model.source.nameAtProposal} (built on)`}
            afterLabel="Proposed"
          />
        </div>

        {waiting && (
          <div className={own.fields}>
            {flagged.length > 0 && (
              <label className={own.check}>
                <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
                {t(flagged.length === 1 ? 'userSkillReview.readFlaggedLine' : 'userSkillReview.readFlaggedLines').replace('{count}', String(flagged.length))}
              </label>
            )}
            <div className="formGroup">
              <label className="formLabel" htmlFor="user-skill-version-name">{t('userSkillReview.name')}</label>
              <input
                id="user-skill-version-name"
                className="textInput"
                type="text"
                value={name}
                maxLength={NAME_MAX_CHARS}
                onChange={(e) => { setSaveError(null); setName(e.target.value) }}
              />
              <span className="formHint" role={nameCheckMessage(check) ? 'alert' : undefined}>
                {nameCheckMessage(check) ?? (check.state === 'available' ? t('userSkillReview.available') : ' ')}
              </span>
            </div>
            <div className="formGroup">
              <label className="formLabel" htmlFor="user-skill-version-description">{t('userSkillReview.description')}</label>
              <textarea
                id="user-skill-version-description"
                className="textInput"
                rows={3}
                value={description}
                maxLength={DESCRIPTION_MAX_CHARS}
                onChange={(e) => setDescription(e.target.value)}
              />
              <span className="formHint">
                {t('userSkillReview.descriptionHint').replace('{source}', sourceName)}
              </span>
            </div>
            {project && (
              <div className={own.swap}>
                <label className={own.check}>
                  <input type="checkbox" checked={enableNew} onChange={(e) => setEnableNew(e.target.checked)} />
                  {t('userSkillReview.useInProject').replace('{project}', project.name)}
                </label>
                {enableNew && project.sourceEnabled && (
                  <label className={`${own.check} ${own.indent}`}>
                    <input type="checkbox" checked={disableSource} onChange={(e) => setDisableSource(e.target.checked)} />
                    {t('userSkillReview.insteadOf').replace('{source}', sourceName)}
                  </label>
                )}
                {enableNew && disableSource && project.sourceEnabled && (
                  <span className="formHint">
                    {t('userSkillReview.sessionsContinue').replace('{project}', project.name).replace('{source}', sourceName).replace('{name}', name || t('userSkillReview.saveAsNewSkill'))}
                  </span>
                )}
                {overEnabledLimit && (
                  <div className={styles.block} role="alert">
                    {t('userSkillReview.projectLimit').replace('{limit}', String(project.enabledLimit))}{' '}
                    {project.sourceEnabled
                      ? <>{t('userSkillReview.turnOneOff').replace('{source}', sourceName)}</>
                      : <>{t('userSkillReview.saveWithoutUsing')}</>}
                  </div>
                )}
              </div>
            )}
            {atSkillLimit && (
              <div className={styles.block} role="alert">
                {t('userSkillReview.skillLimit').replace('{limit}', String(model.skillLimit))}
              </div>
            )}
            {saveError && <div className={styles.block} role="alert">{saveError}</div>}
          </div>
        )}
      </div>
    </Modal>
  )
}
