'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal/Modal'
import { useAlertModal, useToast } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { PluginBadge } from '@/components/plugins/PluginBadge'
import { TextDiff } from '@/components/plugins/host/TextDiff'
import { errorMessage, fetchJson } from '@/lib/apiError'
import { BUILTIN_SKILLS } from '@/lib/plugins/builtinSkills'
import type { ScopeVersions, VersionRow, VersionsModel } from '@/lib/plugins/versionsModel'
import { deleteChangeSet, fetchVersions, resetSkill } from './overridesClient'
import { dormantCopy } from './dormantCopy'
import { UserSkillVersionsSection } from './UserSkillVersionsSection'
import { useUserSkillsChanged } from '@/lib/userSkillsChannel'

const USER_PREFIX = 'user_skill:'
import styles from './SkillVersionsModal.module.css'

const FACTORY_REVISION = 1

/** Status words for a version row (the active one's "not applied" reason comes from the scope). */
function statusLabel(v: VersionRow, scope: ScopeVersions, t: (key: MessageKey) => string): string {
  if (v.status === 'active') {
    return scope.dormantReason
      ? t('pluginVersions.statusActiveNotApplied').replace('{reason}', dormantCopy(scope.dormantReason, t))
      : t('pluginVersions.statusActive')
  }
  if (v.status === 'stale') {
    return v.staleReason === 'part_removed'
      ? t('pluginVersions.statusStalePartRemoved')
      : t('pluginVersions.statusStaleFactoryChanged')
  }
  if (v.status === 'proposed') return t('pluginVersions.statusPendingReview')
  if (v.status === 'cleared') return t('pluginVersions.statusReset')
  return v.status
}

export function SkillVersionsModal({
  projectId,
  initialSkill,
  scopeOwnerId,
  onClose,
  onOpenReview,
  onReviewAgain,
}: {
  projectId: string | null
  initialSkill?: string
  /** The effective user, carried on user-scope reset/delete (X9). */
  scopeOwnerId: string | null
  onClose: () => void
  onOpenReview?: (changeSetId: string) => void
  onReviewAgain?: (changeSetId: string) => void
}) {
  const { confirm, dangerConfirm } = useAlertModal()
  const { t } = useI18n()
  const toast = useToast()
  const first = initialSkill && (BUILTIN_SKILLS.some((s) => s.id === initialSkill) || initialSkill.startsWith(USER_PREFIX))
    ? initialSkill
    : BUILTIN_SKILLS[0]?.id
  const [skill, setSkill] = useState(first)
  const [model, setModel] = useState<VersionsModel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  // null until read: a skill opened from the chat is not "deleted" just because the list is late.
  const [ownList, setOwnList] = useState<{ id: string; name: string }[] | null>(null)
  // A list that failed is not an empty one: the open skill is not "deleted" because of it.
  const [ownError, setOwnError] = useState<string | null>(null)
  const ownSkills = ownList ?? []
  const userSkillId = skill?.startsWith(USER_PREFIX) ? skill.slice(USER_PREFIX.length) : null

  // The person's own skills, for the selector's "Your skills" group.
  // Read again when a skill is uploaded, deleted or saved elsewhere, this window's "Delete older
  // versions" included, so the selector never offers a skill that is gone.
  const [ownGeneration, setOwnGeneration] = useState(0)
  useUserSkillsChanged(() => setOwnGeneration((g) => g + 1))
  useEffect(() => {
    if (!scopeOwnerId) {
      setOwnList([])
      return
    }
    let cancelled = false
    fetchJson<{ id: string; name: string }[]>(`/api/users/${encodeURIComponent(scopeOwnerId)}/attack-skills`, undefined, t('pluginVersions.yourSkillsLoadFailed'))
      .then((rows) => {
        if (cancelled) return
        setOwnError(null)
        setOwnList(Array.isArray(rows) ? rows : [])
      })
      .catch((e) => {
        if (cancelled) return
        setOwnError(errorMessage(e, t('pluginVersions.yourSkillsLoadFailed')))
        setOwnList([])
      })
    return () => { cancelled = true }
  }, [scopeOwnerId, ownGeneration, t])

  const load = useCallback(() => {
    if (!skill || skill.startsWith(USER_PREFIX)) return
    setModel(null)
    setError(null)
    fetchVersions(skill, projectId).then(setModel, (e) => setError(errorMessage(e, t('pluginVersions.loadFailed'))))
  }, [skill, projectId, t])
  useEffect(() => load(), [load])

  const run = useCallback(
    async (fn: () => Promise<unknown>, ok: string) => {
      setBusy(true)
      try {
        await fn()
        toast.success(ok)
        load()
      } catch (e) {
        toast.error(errorMessage(e, t('pluginVersions.actionFailed')))
      } finally {
        setBusy(false)
      }
    },
    [toast, load, t],
  )

  const resetScope = (scope: ScopeVersions) => async () => {
    const owner = scope.scopeType === 'project' ? t('pluginVersions.thisProject') : t('pluginVersions.account')
    const msg = scope.scopeType === 'project'
      ? t('pluginVersions.resetProjectBody')
      : t('pluginVersions.resetUserBody')
    if (!(await confirm(msg, t('pluginVersions.resetConfirmTitle').replace('{skill}', model?.skillDisplayName ?? t('pluginVersions.skill')).replace('{owner}', owner), { confirmLabel: t('pluginVersions.resetToFactory') }))) return
    await run(
      () => resetSkill({ group: skill!, scopeType: scope.scopeType, scopeOwnerId: scope.scopeType === 'user' ? scopeOwnerId : null, projectId: scope.scopeType === 'project' ? scope.scopeOwnerId : null }),
      t('pluginVersions.resetSuccess'),
    )
  }

  const deleteOne = (v: VersionRow) => async () => {
    if (!(await dangerConfirm(
      t('pluginVersions.deleteOneBody').replace('{revision}', String(v.revision ?? '')).replace('{skill}', model?.skillDisplayName ?? t('pluginVersions.skill')),
      t('pluginVersions.deleteOneTitle'),
      { confirmLabel: t('pluginVersions.delete') },
    ))) return
    await run(() => deleteChangeSet(v.changeSetId), t('pluginVersions.deleteSuccess'))
  }

  const deleteAllOld = (scope: ScopeVersions) => async () => {
    const old = scope.versions.filter((v) => v.revision !== null && v.status !== 'active')
    if (old.length === 0) return
    if (!(await dangerConfirm(
      t('pluginVersions.deleteAllOldBody').replace('{count}', String(old.length)).replace('{skill}', model?.skillDisplayName ?? t('pluginVersions.skill')),
      t('pluginVersions.deleteAllOldTitle'),
      { confirmLabel: t('pluginVersions.delete') },
    ))) return
    await run(async () => {
      for (const v of old) await deleteChangeSet(v.changeSetId)
    }, t('pluginVersions.deleteAllOldSuccess'))
  }

  const ownName = userSkillId ? ownSkills.find((s) => s.id === userSkillId)?.name : undefined
  const title = userSkillId ? t('pluginVersions.title').replace('{name}', ownName ?? t('pluginVersions.skill')) : model ? t('pluginVersions.title').replace('{name}', model.skillDisplayName) : t('pluginVersions.defaultTitle')

  return (
    <Modal isOpen onClose={onClose} title={title} size="xlarge" closeOnOverlayClick={false}>
      <div className={styles.body}>
        <label className={styles.selector}>
          {t('pluginVersions.skill')}
          <select className="textInput" value={skill} onChange={(e) => setSkill(e.target.value)} disabled={busy}>
            <optgroup label={t('pluginVersions.builtIn')}>
              {BUILTIN_SKILLS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.displayName}
                </option>
              ))}
            </optgroup>
            {(ownSkills.length > 0 || userSkillId) && (
              <optgroup label={t('pluginVersions.yourSkills')}>
                {userSkillId && !ownSkills.some((s) => s.id === userSkillId) && (
                  <option value={skill}>{ownList === null ? t('pluginVersions.yourSkillsLoading') : ownError ? t('pluginVersions.yourSkillsLoadFailed') : t('pluginVersions.deletedSkill')}</option>
                )}
                {ownSkills.map((s) => (
                  <option key={s.id} value={`${USER_PREFIX}${s.id}`}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        {userSkillId && (
          <UserSkillVersionsSection
            key={userSkillId}
            skillId={userSkillId}
            projectId={projectId}
            scopeOwnerId={scopeOwnerId}
            onOpenReview={onOpenReview}
          />
        )}

        {!userSkillId && !model && !error && (
          <div className={styles.loading}>
            <Loader2 size={14} className={styles.spin} /> {t('pluginVersions.loading')}
          </div>
        )}
        {!userSkillId && error && <div className={styles.error} role="alert">{error}</div>}
        {ownError && <div className={styles.error} role="alert" data-testid="own-skills-error">{ownError}</div>}
        {!userSkillId && model?.registryError && (
          <div className={styles.note}>
            {t('pluginVersions.agentCouldNotBeRead')}{model.registryErrorText ? ` (${model.registryErrorText})` : ''}, {t('pluginVersions.factoryTextNotShown')}
          </div>
        )}

        {!userSkillId && model?.scopes.map((scope) => (
          <ScopeSection
            key={`${scope.scopeType}:${scope.scopeOwnerId}`}
            scope={scope}
            model={model}
            busy={busy}
            viewing={viewing}
            setViewing={setViewing}
            onReset={resetScope(scope)}
            onDeleteOne={deleteOne}
            onDeleteAllOld={deleteAllOld(scope)}
            onOpenReview={onOpenReview}
            onReviewAgain={onReviewAgain}
          />
        ))}
      </div>
    </Modal>
  )
}

function ScopeSection({
  scope,
  model,
  busy,
  viewing,
  setViewing,
  onReset,
  onDeleteOne,
  onDeleteAllOld,
  onOpenReview,
  onReviewAgain,
}: {
  scope: ScopeVersions
  model: VersionsModel
  busy: boolean
  viewing: string | null
  setViewing: (id: string | null) => void
  onReset: () => void
  onDeleteOne: (v: VersionRow) => () => void
  onDeleteAllOld: () => void
  onOpenReview?: (id: string) => void
  onReviewAgain?: (id: string) => void
}) {
  const { t, locale } = useI18n()
  const revisions = useMemo(() => scope.versions.filter((v) => v.revision !== null).map((v) => v.revision as number), [scope.versions])
  const maxShown = revisions.length ? Math.max(...revisions) : FACTORY_REVISION
  const numbersSkip = scope.lastRevision > maxShown || revisions.length !== new Set(revisions).size || maxShown - FACTORY_REVISION > revisions.length
  const hasOldApproved = scope.versions.some((v) => v.revision !== null && v.status !== 'active')

  return (
    <section className={styles.scope} data-testid={`scope-${scope.scopeType}`}>
      <h3 className={styles.scopeTitle}>{scope.scopeType === 'user' ? t('pluginVersions.yourVersionsAllProjects') : t('pluginVersions.thisProject')}</h3>

      <div className={styles.row} data-testid="version-factory">
        <div className={styles.rowMain}>
          <span className={styles.vnum}>v{FACTORY_REVISION}</span>
          <span>{t('pluginVersions.factoryText')}{scope.factoryInUse ? ` · ${t('pluginVersions.inUse')}` : ''}</span>
        </div>
      </div>

      {scope.versions.map((v) => (
        <div key={v.changeSetId} className={styles.row} data-testid={`version-${v.changeSetId}`}>
          <div className={styles.rowMain}>
            {v.revision !== null && <span className={styles.vnum}>v{v.revision}</span>}
            <div className={styles.rowText}>
              <div className={styles.rowStatus}>
                {statusLabel(v, scope, t)}
                <PluginBadge label={v.pluginDisplayName} />
              </div>
              {v.note && <div className={styles.rowNote}>{v.note}</div>}
              <div className={styles.rowDate}>{new Date(v.decidedAt ?? v.createdAt).toLocaleDateString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')}</div>
            </div>
          </div>
          <div className={styles.rowActions}>
            {v.status === 'proposed' ? (
              <button type="button" className="secondaryButton" onClick={() => onOpenReview?.(v.changeSetId)}>
                {t('pluginVersions.openReview')}
              </button>
            ) : (
              <>
                {model.factoryText && (
                  <button type="button" className="secondaryButton" onClick={() => setViewing(viewing === v.changeSetId ? null : v.changeSetId)}>
                    {t('pluginVersions.view')}
                  </button>
                )}
                {v.status === 'stale' && v.staleReason === 'factory_changed' && (
                  <button type="button" className="secondaryButton" onClick={() => (onReviewAgain ?? onOpenReview)?.(v.changeSetId)}>
                    {t('pluginVersions.reviewAgain')}
                  </button>
                )}
                {v.status === 'active' && (
                  <button type="button" className="secondaryButton" onClick={onReset} disabled={busy}>
                    {t('pluginVersions.resetToFactory')}
                  </button>
                )}
                {v.status !== 'active' && (
                  <button type="button" className={`secondaryButton ${styles.danger}`} onClick={onDeleteOne(v)} disabled={busy}>
                    {t('pluginVersions.delete')}
                  </button>
                )}
              </>
            )}
          </div>
          {viewing === v.changeSetId && model.factoryText && (
            <div className={styles.view}>
              {v.parts.map((p) => (
                <div key={p.partId}>
                  <div className={styles.partName}>{p.partId}</div>
                  <TextDiff before={model.factoryText![p.partId] ?? ''} after={p.value} beforeLabel={t('pluginVersions.factoryText')} afterLabel={`v${v.revision ?? ''}`} showPlaceholderLegend />
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {scope.versions.length === 0 && <div className={styles.empty}>{t('pluginVersions.noVersions')}</div>}

      {hasOldApproved && (
        <button type="button" className={`secondaryButton ${styles.danger}`} onClick={onDeleteAllOld} disabled={busy}>
          {t('pluginVersions.deleteAllOldVersions')}
        </button>
      )}
      {numbersSkip && (
        <p className={styles.note}>{t('pluginVersions.versionNumbersNeverReused')}</p>
      )}
    </section>
  )
}
