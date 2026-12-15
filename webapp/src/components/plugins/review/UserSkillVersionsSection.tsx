'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useAlertModal, useToast } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { PluginBadge } from '@/components/plugins/PluginBadge'
import type { UserSkillVersionsModel } from '@/lib/plugins/userSkillVersionsModel'
import { postUserSkillsChanged } from '@/lib/userSkillsChannel'
import { errorMessage } from '@/lib/apiError'
import { deleteChangeSet, deleteUserSkill, fetchUserSkillVersions } from './overridesClient'
import styles from './SkillVersionsModal.module.css'

const STATUS_KEY: Record<string, MessageKey> = {
  proposed: 'pluginVersions.statusPendingReview',
  adopted: 'userSkillVersions.statusAdopted',
  rejected: 'userSkillVersions.statusRejected',
  withdrawn: 'userSkillVersions.statusWithdrawn',
}

/**
 * The versions window's view of one of the person's own skills: the proposals made from
 * its family, the versions saved from one another, and Delete older versions (keeps the
 * newest and any version on in a project).
 */
export function UserSkillVersionsSection({
  skillId,
  projectId,
  scopeOwnerId,
  onOpenReview,
}: {
  skillId: string
  projectId: string | null
  scopeOwnerId: string | null
  onOpenReview?: (changeSetId: string) => void
}) {
  const { dangerConfirm } = useAlertModal()
  const { t } = useI18n()
  const toast = useToast()
  const [model, setModel] = useState<UserSkillVersionsModel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    setModel(null)
    setError(null)
    fetchUserSkillVersions(skillId, projectId).then(setModel, (e) => setError(errorMessage(e, t('userSkillVersions.loadFailed'))))
  }, [skillId, projectId, t])
  useEffect(() => load(), [load])

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try {
      await fn()
      toast.success(ok)
    } catch (e) {
      toast.error(errorMessage(e, t('userSkillVersions.actionFailed')))
    } finally {
      // Also after a failure part way: what was deleted before it is gone for every window.
      postUserSkillsChanged({})
      setBusy(false)
      load()
    }
  }

  const deleteProposal = async (changeSetId: string) => {
    if (!(await dangerConfirm(t('userSkillVersions.deleteProposalBody'), t('userSkillVersions.deleteProposalTitle'), { confirmLabel: t('pluginVersions.delete') }))) return
    await run(() => deleteChangeSet(changeSetId), t('userSkillVersions.proposalDeleted'))
  }

  const deleteOlder = async () => {
    if (!model || !scopeOwnerId || model.deletable.length === 0) return
    const names = model.family.filter((m) => model.deletable.includes(m.id)).map((m) => `"${m.name}"`).join(', ')
    const ok = await dangerConfirm(
      t('userSkillVersions.deleteOlderBody').replace('{count}', String(model.deletable.length)).replace('{names}', names),
      t('userSkillVersions.deleteOlderTitle'),
      { confirmLabel: t('pluginVersions.delete') },
    )
    if (!ok) return
    await run(async () => {
      for (const id of model.deletable) await deleteUserSkill(scopeOwnerId, id)
    }, t('userSkillVersions.olderVersionsDeleted'))
  }

  if (error) return <div className={styles.error} role="alert">{error}</div>
  if (!model) {
    return (
      <div className={styles.loading}>
        <Loader2 size={14} className={styles.spin} /> {t('pluginVersions.loading')}
      </div>
    )
  }
  return (
    <>
      <section className={styles.scope} data-testid="user-skill-family">
        <h3 className={styles.scopeTitle}>{t('userSkillVersions.versionsTitle')}</h3>
        {model.family.map((m) => (
          <div key={m.id} className={styles.row} data-testid={`family-${m.id}`}>
            <div className={styles.rowMain}>
              {m.version !== null && <span className={styles.vnum}>v{m.version}</span>}
              <div className={styles.rowText}>
                <div className={styles.rowStatus}>
                  {m.name}
                  {m.id === model.skill.id ? ` · ${t('userSkillVersions.thisSkill')}` : ''}
                  {m.quarantined ? ` · ${t('userSkillVersions.quarantined')}` : ''}
                </div>
                <div className={styles.rowDate}>
                  {m.enabledInProject === true ? t('userSkillVersions.onThisProject') : m.enabledProjects ? t('userSkillVersions.onInProjects').replace('{count}', String(m.enabledProjects)) : t('userSkillVersions.offEverywhere')}
                  {' · '}{new Date(m.createdAt).toLocaleDateString()}
                </div>
              </div>
            </div>
          </div>
        ))}
        {model.deletable.length > 0 && scopeOwnerId && (
          <button type="button" className={`secondaryButton ${styles.danger}`} onClick={() => void deleteOlder()} disabled={busy}>
            {t('userSkillVersions.deleteOlderVersions')}
          </button>
        )}
      </section>

      <section className={styles.scope} data-testid="user-skill-proposals">
        <h3 className={styles.scopeTitle}>{t('userSkillVersions.proposalsTitle')}</h3>
        {model.proposals.length === 0 && <div className={styles.empty}>{t('userSkillVersions.noProposal')}</div>}
        {model.proposals.map((p) => (
          <div key={p.changeSetId} className={styles.row} data-testid={`proposal-${p.changeSetId}`}>
            <div className={styles.rowMain}>
              <div className={styles.rowText}>
                <div className={styles.rowStatus}>
                  {p.status === 'adopted' && p.adopted ? t('userSkillVersions.became').replace('{name}', p.adopted.name) : (STATUS_KEY[p.status] ? t(STATUS_KEY[p.status]) : p.status)}
                  {' · '}{t('userSkillVersions.from').replace('{name}', p.sourceName)}
                  <PluginBadge label={p.pluginDisplayName} />
                </div>
                {p.note && <div className={styles.rowNote}>{p.note}</div>}
                <div className={styles.rowDate}>{new Date(p.decidedAt ?? p.createdAt).toLocaleDateString()}</div>
              </div>
            </div>
            <div className={styles.rowActions}>
              {p.status === 'proposed' && (
                <button type="button" className="secondaryButton" onClick={() => onOpenReview?.(p.changeSetId)}>{t('pluginVersions.openReview')}</button>
              )}
              <button type="button" className={`secondaryButton ${styles.danger}`} onClick={() => void deleteProposal(p.changeSetId)} disabled={busy}>
                {t('pluginVersions.delete')}
              </button>
            </div>
          </div>
        ))}
      </section>
    </>
  )
}
