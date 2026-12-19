'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal/Modal'
import { useAlertModal, useToast } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { PluginBadge } from '@/components/plugins/PluginBadge'
import { SafeMarkdown } from '@/components/plugins/host/SafeMarkdown'
import { TextDiff } from '@/components/plugins/host/TextDiff'
import type { ReviewModel, ReviewPart } from '@/lib/plugins/reviewModel'
import type { UserSkillReviewModel } from '@/lib/plugins/userSkillReviewModel'
import { errorMessage } from '@/lib/apiError'
import { OverrideApiError, approveChangeSet, fetchReviewModel, rejectChangeSet } from './overridesClient'
import { UserSkillReview } from './UserSkillReview'
import { dormantCopy } from './dormantCopy'
import { riskCopy } from './riskCopy'
import styles from './OverrideReviewModal.module.css'

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Warnings above the body, from the model and the plugin's own meta. */
function warnings(m: ReviewModel, t: (key: MessageKey) => string): { tone: 'warn' | 'block'; text: string }[] {
  const out: { tone: 'warn' | 'block'; text: string }[] = []
  const meta = isObj(m.meta) ? m.meta : {}
  if (meta.sessionPredatesActive === true) {
    const at = typeof meta.sessionActiveRevision === 'number' ? meta.sessionActiveRevision : m.fromRevision
    out.push({ tone: 'warn', text: t('pluginReview.sessionPredates').replaceAll('{revision}', String(at)) })
  }
  if (m.baseOutdated) {
    out.push({
      tone: 'warn',
      text: t('pluginReview.proposalOutdated').replace('{from}', String(m.fromRevision)).replaceAll('{active}', String(m.activeRevision)),
    })
  }
  if (m.replaces) out.push({ tone: 'warn', text: t('pluginReview.replaces').replace('{revision}', String(m.replaces.revision)).replace('{name}', m.replaces.displayName) })
  const changed = m.parts.filter((p) => p.factoryChanged).map((p) => p.partId)
  for (const partId of changed) {
    out.push({ tone: 'block', text: t('pluginReview.factoryChangedPart').replace('{part}', partId) })
  }
  if (m.registryError) {
    // registryErrorText says whether the agent answered at all, and with which status.
    out.push({
      tone: 'block',
      text: m.registryError === 'agent_outdated'
        ? t('pluginReview.agentOutdated')
        : m.registryErrorText ? `${m.registryErrorText}; ${t('pluginReview.cannotApproveNow')}` : t('pluginReview.agentUnreachable'),
    })
  }
  if (m.dormantReason) out.push({ tone: 'warn', text: t('pluginReview.dormant').replace('{reason}', dormantCopy(m.dormantReason, t)) })
  return out
}

/**
 * The core review window of a proposed change set. A built-in skill's version is approved
 * into the scope; a proposal for one of the person's own skills (`user_skill.text`) opens the
 * save-as-new-skill review instead, with `projectId` the project it was opened from (its
 * toggles), or none from Global Settings.
 */
export function OverrideReviewModal({
  changeSetId,
  scopeOwnerId,
  projectId = null,
  onClose,
  onDecided,
}: {
  changeSetId: string
  /** The scope owner id a user-scope decision must carry (the effective user). */
  scopeOwnerId: string | null
  projectId?: string | null
  onClose: () => void
  /** `saved`: a user-skill proposal became a new skill (revision is its version). */
  onDecided: (outcome: 'approved' | 'rejected' | 'saved', revision?: number) => void
}) {
  const { confirm } = useAlertModal()
  const { t } = useI18n()
  const toast = useToast()
  const [loaded, setLoaded] = useState<ReviewModel | UserSkillReviewModel | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState(0)
  // Every reason an approval was refused (an over-limit text can break several limits).
  const [approveErrors, setApproveErrors] = useState<string[]>([])

  const load = useCallback(() => {
    setLoadError(null)
    fetchReviewModel(changeSetId, projectId).then(setLoaded, (e) => setLoadError(errorMessage(e, t('pluginReview.loadFailed'))))
  }, [changeSetId, projectId, t])
  useEffect(() => load(), [load])

  if (loaded && 'kind' in loaded && loaded.kind === 'user_skill') {
    return (
      <UserSkillReview
        model={loaded}
        scopeOwnerId={scopeOwnerId}
        onClose={onClose}
        onDecided={(d) => (d.outcome === 'saved' ? onDecided('saved', d.version) : onDecided('rejected'))}
      />
    )
  }
  const model = loaded as ReviewModel | null

  const ownerId = model?.scope.type === 'user' ? scopeOwnerId : null

  const approve = async () => {
    if (!model || busy) return
    const ok = await confirm(
      t('pluginReview.approveConfirmBody'),
      t('pluginReview.approveConfirmTitle').replace('{label}', model.proposedLabel).replace('{skill}', model.skill.displayName),
      { confirmLabel: t('pluginReview.approve'), size: 'default' },
    )
    if (!ok) return
    setBusy(true)
    setApproveErrors([])
    try {
      const { revision } = await approveChangeSet(changeSetId, ownerId)
      toast.success(t('pluginReview.approved').replace('{revision}', String(revision)).replace('{skill}', model.skill.displayName))
      onDecided('approved', revision)
    } catch (e) {
      if (e instanceof OverrideApiError) {
        toast.error(e.message)
        if (e.details.length > 1) setApproveErrors(e.details)
        load() // re-read: the reason (stale, already decided) is now in the model.
      } else {
        toast.error(errorMessage(e, t('pluginReview.approveFailed')))
      }
    } finally {
      setBusy(false)
    }
  }

  const reject = async () => {
    if (!model || busy) return
    const ok = await confirm(t('pluginReview.rejectConfirmBody').replace('{label}', model.proposedLabel), t('pluginReview.rejectConfirmTitle'), { confirmLabel: t('pluginReview.reject') })
    if (!ok) return
    setBusy(true)
    try {
      await rejectChangeSet(changeSetId, ownerId)
      toast.success(t('pluginReview.rejected'))
      onDecided('rejected')
    } catch (e) {
      toast.error(errorMessage(e, t('pluginReview.rejectFailed')))
    } finally {
      setBusy(false)
    }
  }

  const title = model ? t('pluginReview.skillTitle').replace('{name}', model.skill.displayName) : t('pluginReview.defaultTitle')
  const approveBlocked = !!model && (model.parts.some((p) => p.factoryChanged) || !!model.registryError)

  const footer = model && (
    <div className={styles.footer}>
      <button type="button" className="secondaryButton" onClick={onClose} disabled={busy}>
        {t('pluginReview.close')}
      </button>
      <button type="button" className="secondaryButton" onClick={() => void reject()} disabled={busy}>
        {t('pluginReview.reject')}
      </button>
      <button type="button" className="primaryButton" onClick={() => void approve()} disabled={busy || approveBlocked}>
        {busy ? <Loader2 size={12} className={styles.spin} /> : null} {t('pluginReview.approve')} {model.proposedLabel}
      </button>
    </div>
  )

  return (
    <Modal isOpen onClose={onClose} title={title} size="xlarge" closeOnOverlayClick={false} footer={footer}>
      {!model && !loadError && (
        <div className={styles.loading}>
          <Loader2 size={14} className={styles.spin} /> {t('pluginReview.loadingProposal')}
        </div>
      )}
      {loadError && <div className={styles.block} role="alert">{loadError}</div>}
      {approveErrors.length > 0 && (
        <ul className={styles.block} role="alert" data-testid="approve-errors">
          {approveErrors.map((text, i) => (
            <li key={i}>{text}</li>
          ))}
        </ul>
      )}
      {model && <ReviewBody model={model} tab={tab} setTab={setTab} />}
    </Modal>
  )
}

function ReviewBody({ model, tab, setTab }: { model: ReviewModel; tab: number; setTab: (n: number) => void }) {
  const { t } = useI18n()
  const flagged = model.parts.flatMap((p) => p.riskFlags.map((r) => ({ partId: p.partId, ...r })))
  const part: ReviewPart | undefined = model.parts[tab]
  return (
    <div className={styles.body}>
      <div className={styles.header} data-testid="review-header">
        <span className={styles.vLine}>
          v{model.fromRevision} → {model.proposedLabel}
        </span>
        <span>{t('pluginReview.proposedBy')}</span>
        <PluginBadge label={model.plugin.displayName} />
      </div>
      <p className={styles.scope}>{model.scope.text}</p>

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
        <section className={styles.risks} aria-label={t('pluginReview.riskFlags')}>
          <div className={styles.risksTitle}>
            <AlertTriangle size={14} aria-hidden /> {t('pluginReview.linesToReview')}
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

      <div className={styles.tabs} role="tablist">
        {model.parts.map((p, i) => (
          <button
            key={p.partId}
            type="button"
            role="tab"
            aria-selected={i === tab}
            className={`${styles.tab} ${i === tab ? styles.tabActive : ''}`}
            onClick={() => setTab(i)}
          >
            {p.partId}
            {p.revertsToFactory && <span className={styles.revert}> · {t('pluginReview.revertsToFactory')}</span>}
            {p.riskFlags.length > 0 && <AlertTriangle size={11} className={styles.tabFlag} aria-label={t('pluginReview.riskFlagsAria')} />}
          </button>
        ))}
      </div>

      {part && (
        <TextDiff
          key={part.partId}
          before={part.before}
          after={part.after}
          beforeLabel={`v${model.activeRevision} (${t('pluginReview.activeVersion')})`}
          afterLabel={`${model.proposedLabel} (${t('pluginReview.proposedVersion')})`}
          showPlaceholderLegend
        />
      )}
    </div>
  )
}
