'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Modal, useAlertModal } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { errorMessage, readApiError, toApiError } from '@/lib/apiError'
import type { RbacFlags } from '@/lib/authz/flags'
import type { DeletionPerson, DeletionPlan, SharedProjectPlan } from '@/lib/authz/userDeletion'
import styles from './DeleteUserWizard.module.css'

/** The wizard replaces the plain delete confirmation only with write sharing switched on (DV-30). */
export function deletionWizardInForce(flags: Readonly<RbacFlags> | null): boolean {
  return flags?.sharingWrite === true
}

type Mode = 'offer' | 'force' | 'delete'
type Choice = { mode: Mode | null; toUserId: string }
type Pending =
  | { kind: 'offer' | 'force'; project: SharedProjectPlan; toUserId: string }
  | { kind: 'cancel'; project: SharedProjectPlan }
  | { kind: 'delete' }

interface Props {
  isOpen: boolean
  userId: string
  userName: string
  /** Another admin's account: its deletion and the actions on its projects take the deleter's own password. */
  targetIsAdmin: boolean
  onClose: () => void
  onDeleted: () => void
}

const who = (p: DeletionPerson | null | undefined, t: ReturnType<typeof useI18n>['t']) => (p ? p.name || p.email || p.id : t('admin.deleteWizard.someone'))
const day = (iso: string, locale: string) => new Date(iso).toLocaleDateString(locale)
const count = (n: number, noun: string, t: ReturnType<typeof useI18n>['t']) => t(`admin.deleteWizard.count.${noun}.${n === 1 ? 'one' : 'many'}` as Parameters<typeof t>[0]).replace('{count}', String(n))

/**
 * Deleting an account (step 5.13; SH-16, SH-17): the deletion plan says what the deletion does, and each
 * project the account shares with other people is resolved first: offered to a collaborator (they accept
 * or decline), given now by Root without the acceptance, or deleted anyway. The delete stays disabled
 * until every shared project is resolved; the server refuses it too (409 deletion_plan_unresolved).
 */
export function DeleteUserWizard({ isOpen, userId, userName, targetIsAdmin, onClose, onDeleted }: Props) {
  const { t } = useI18n()
  const { confirm, dangerConfirm } = useAlertModal()
  const [plan, setPlan] = useState<DeletionPlan | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading')
  const [loadError, setLoadError] = useState('')
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [actionError, setActionError] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setState((s) => (s === 'ready' ? s : 'loading'))
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}/deletion-plan`, { cache: 'no-store' })
      if (!res.ok) {
        const err = await readApiError(res, t('admin.deleteWizard.readPlanFailed'))
        setLoadError(err.message)
        setState(res.status === 403 ? 'denied' : 'error')
        return
      }
      const body = await res.json() as { plan: DeletionPlan }
      setPlan(body.plan)
      setState('ready')
    } catch (err) {
      setLoadError(errorMessage(err, t('admin.deleteWizard.readPlanFailed')))
      setState('error')
    }
  }, [userId, t])

  useEffect(() => {
    if (!isOpen) return
    setPlan(null)
    setChoices({})
    setActionError('')
    setStatus('')
    setState('loading')
    void load()
  }, [isOpen, load])

  const choiceOf = (projectId: string): Choice => choices[projectId] ?? { mode: null, toUserId: '' }
  const choose = (projectId: string, change: Partial<Choice>) =>
    setChoices((all) => ({ ...all, [projectId]: { ...choiceOf(projectId), ...change } }))

  const shared = plan?.sharedProjects ?? []
  const deleteAnyway = shared.filter((p) => !p.offer && choiceOf(p.id).mode === 'delete')
  const resolved = shared.every((p) => !p.offer && choiceOf(p.id).mode === 'delete')

  async function act(body: Record<string, unknown>): Promise<void> {
    const res = await fetch(`/api/users/${encodeURIComponent(userId)}/deletion-plan`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (!res.ok) throw await readApiError(res, t('admin.deleteWizard.changePlanFailed'))
  }

  async function runPending(password?: string): Promise<void> {
    if (!pending) return
    if (pending.kind === 'delete') {
      await runDelete(password)
      return
    }
    const { project } = pending
    const recipient = pending.kind === 'cancel' ? null : project.collaborators.find((c) => c.id === pending.toUserId)
    await act({
      action: pending.kind, projectId: project.id,
      ...(pending.kind === 'cancel' ? {} : { toUserId: pending.toUserId }),
      ...(password ? { stepUpPassword: password } : {}),
    })
    setStatus(pending.kind === 'offer'
      ? t('admin.deleteWizard.offerSent').replace('{project}', project.name).replace('{who}', who(recipient, t))
      : pending.kind === 'force'
        ? t('admin.deleteWizard.transferDone').replace('{project}', project.name).replace('{who}', who(recipient, t))
        : t('admin.deleteWizard.offerWithdrawn').replace('{project}', project.name))
    setActionError('')
    await load()
  }

  async function withdraw(project: SharedProjectPlan) {
    if (targetIsAdmin) {
      setPending({ kind: 'cancel', project })
      return
    }
    const ok = await confirm(t('admin.deleteWizard.withdrawConfirm').replace('{project}', project.name).replace('{who}', who(project.offer?.to, t)), t('admin.deleteWizard.withdrawOffer'), { confirmLabel: t('admin.deleteWizard.withdraw') })
    if (!ok) return
    try {
      await act({ action: 'cancel', projectId: project.id })
      setStatus(t('admin.deleteWizard.offerWithdrawn').replace('{project}', project.name))
      setActionError('')
      await load()
    } catch (err) {
      setActionError(errorMessage(err, t('admin.deleteWizard.withdrawFailed')))
    }
  }

  async function runDelete(password?: string): Promise<void> {
    setDeleting(true)
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deleteAnyway: deleteAnyway.map((p) => p.id), ...(password ? { stepUpPassword: password } : {}) }),
      })
      if (!res.ok) {
        const err = await readApiError(res, t('admin.deleteWizard.deleteFailed'))
        // Shared since the plan was read, or an offer accepted meanwhile: show the plan as it is now.
        if (err.code === 'deletion_plan_unresolved') await load()
        throw err
      }
      onDeleted()
    } finally {
      setDeleting(false)
    }
  }

  async function startDelete() {
    if (deleteAnyway.length > 0) {
      const ok = await dangerConfirm(
        <div>
          <p>{t('admin.deleteWizard.sharedProjectsWarning')}</p>
          <ul>{deleteAnyway.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
        </div>,
        t('admin.deleteWizard.deleteSharedAnyway'),
        { confirmLabel: t('admin.deleteWizard.deleteWithAccount') },
      )
      if (!ok) return
    }
    if (targetIsAdmin) {
      setPending({ kind: 'delete' })
      return
    }
    try {
      await runDelete()
    } catch (err) {
      setActionError(toApiError(err, t('admin.deleteWizard.deleteFailed')).message)
    }
  }

  // `pending` is set only for an action that takes the admin's own password.
  const stepUp = pending
  const stepUpText: Record<Pending['kind'], { title: string; message: ReactNode; confirm: string }> = {
    offer: { title: t('admin.deleteWizard.offerProject'), message: t('admin.deleteWizard.confirmOffer'), confirm: t('admin.deleteWizard.sendOffer') },
    force: {
      title: t('admin.deleteWizard.transferWithoutAcceptance'),
      message: t('admin.deleteWizard.confirmTransfer'),
      confirm: t('admin.deleteWizard.transferNow'),
    },
    cancel: { title: t('admin.deleteWizard.withdrawOffer'), message: t('admin.deleteWizard.confirmOwnPassword'), confirm: t('admin.deleteWizard.withdraw') },
    delete: { title: t('admin.deleteWizard.deleteAdmin'), message: t('admin.deleteWizard.deleteAdminConfirm').replace('{name}', userName), confirm: t('admin.deleteWizard.deleteAccount') },
  }

  return (
    <>
      <Modal isOpen={isOpen && !stepUp} onClose={deleting ? () => {} : onClose} title={t('admin.deleteWizard.title').replace('{name}', userName)} size="large">
        <div className={styles.wizard}>
          {state === 'loading' && <p className={styles.state} role="status">{t('admin.deleteWizard.readingPlan')}</p>}
          {state === 'denied' && (
            <p className={styles.error} role="alert">{t('admin.deleteWizard.cannotDelete')} {loadError}</p>
          )}
          {state === 'error' && (
            <div className={styles.error} role="alert">
              <span>{loadError}</span>{' '}
              <button type="button" className={styles.button} onClick={() => void load()}>{t('admin.deleteWizard.tryAgain')}</button>
            </div>
          )}
          {state === 'ready' && plan && (
            <>
              <p className={styles.hint}>{plan.account.email}</p>
              <div aria-live="polite">
                {status && <p className={styles.status}>{status}</p>}
                {actionError && <p className={styles.error} role="alert">{actionError}</p>}
              </div>

              <section aria-labelledby="del-shared">
                <h3 id="del-shared" className={styles.heading}>{t('admin.deleteWizard.sharedProjects')}</h3>
                {shared.length === 0
                  ? <p className={styles.state}>{t('admin.deleteWizard.noSharedProjects')}</p>
                  : <p className={styles.hint}>{t('admin.deleteWizard.resolveEachProject')}</p>}
                {!plan.transfers.available && shared.length > 0 && (
                  <p className={styles.hint}>{t('admin.deleteWizard.readOnlyPolicy')}</p>
                )}
                {shared.map((p) => (
                  <SharedProject
                    key={p.id}
                    project={p}
                    choice={choiceOf(p.id)}
                    transfersAvailable={plan.transfers.available}
                    mayForce={plan.transfers.mayForce}
                    onChoose={(change) => choose(p.id, change)}
                    onSend={(kind, toUserId) => setPending({ kind, project: p, toUserId })}
                    onWithdraw={() => void withdraw(p)}
                  />
                ))}
              </section>

              <section aria-labelledby="del-unshared">
                <h3 id="del-unshared" className={styles.heading}>{t('admin.deleteWizard.deletedWithAccount')}</h3>
                {plan.unsharedProjects.length === 0
                  ? <p className={styles.state}>{t('admin.deleteWizard.noOtherProjects')}</p>
                  : (
                    <ul className={styles.list}>
                      {plan.unsharedProjects.map((p) => (
                        <li key={p.id}>{p.name}{p.running ? <span className={styles.hint}> ({t('admin.deleteWizard.runningNowStopped').replace('{running}', p.running)})</span> : null}</li>
                      ))}
                    </ul>
                  )}
              </section>

              <section aria-labelledby="del-elsewhere">
                <h3 id="del-elsewhere" className={styles.heading}>{t('admin.deleteWizard.sharesElsewhere')}</h3>
                {plan.memberships.length === 0
                  ? <p className={styles.state}>{t('admin.deleteWizard.none')}</p>
                  : (
                    <ul className={styles.list}>
                      {plan.memberships.map((m) => (
                        <li key={m.project.id}>{m.project.name} <span className={styles.hint}>({t('admin.deleteWizard.ownedBy')} {who(m.owner, t)}, {m.access === 'write' ? t('admin.deleteWizard.readWrite') : t('admin.deleteWizard.read')}): {t('admin.deleteWizard.endsWithAccount')}</span></li>
                      ))}
                    </ul>
                  )}
              </section>

              <section aria-labelledby="del-also">
                <h3 id="del-also" className={styles.heading}>{t('admin.deleteWizard.also')}</h3>
                <ul className={styles.list}>
                  <li>{t('admin.deleteWizard.reassignedConversations').replace('{count}', count(plan.conversationsReassigned, 'conversation', t))}</li>
                  <li>
                    {t('admin.deleteWizard.liveWorkSummary').replace('{agentRuns}', plan.liveWork.agentRuns === null ? t('admin.deleteWizard.agentRunsUnknown') : count(plan.liveWork.agentRuns, 'agentRun', t)).replace('{queuedScans}', count(plan.liveWork.queuedScans, 'queuedScan', t)).replace('{schedules}', count(plan.liveWork.schedules, 'schedule', t))}
                  </li>
                  <li>{t('admin.deleteWizard.tokensAndSessions').replace('{tokens}', count(plan.endsWithAccount.mcpTokens, 'mcpToken', t)).replace('{sessions}', count(plan.endsWithAccount.deviceSessions, 'deviceSession', t))}</li>
                  <li>{t('admin.deleteWizard.templatesMove').replace('{count}', count(plan.endsWithAccount.nucleiTemplates, 'nucleiTemplate', t))}</li>
                  <li>{t('admin.deleteWizard.aiNavigatorDeleted')}</li>
                  <li>{t('admin.deleteWizard.auditRecorded')}</li>
                </ul>
              </section>

              {!resolved && <p id="del-unresolved" className={styles.hint}>{t('admin.deleteWizard.resolveFirst')}</p>}
              <div className={styles.actions}>
                <button type="button" className={styles.button} onClick={() => void load()} disabled={deleting}>{t('admin.deleteWizard.refresh')}</button>
                <button type="button" className={styles.button} onClick={onClose} disabled={deleting}>{t('admin.deleteWizard.cancel')}</button>
                <button
                  type="button"
                  className={styles.danger}
                  onClick={() => void startDelete()}
                  disabled={!resolved || deleting}
                  aria-describedby={resolved ? undefined : 'del-unresolved'}
                >
                  {deleting ? t('admin.deleteWizard.deleting') : t('admin.deleteWizard.deleteAccount')}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      <StepUpModal
        isOpen={!!stepUp}
        title={stepUp ? stepUpText[stepUp.kind].title : ''}
        message={stepUp ? stepUpText[stepUp.kind].message : ''}
        confirmLabel={stepUp ? stepUpText[stepUp.kind].confirm : ''}
        onConfirm={async (password) => runPending(password)}
        onClose={() => setPending(null)}
      />
    </>
  )
}

function SharedProject({ project, choice, transfersAvailable, mayForce, onChoose, onSend, onWithdraw }: {
  project: SharedProjectPlan
  choice: Choice
  transfersAvailable: boolean
  mayForce: boolean
  onChoose: (change: Partial<Choice>) => void
  onSend: (kind: 'offer' | 'force', toUserId: string) => void
  onWithdraw: () => void
}) {
  const { t, locale } = useI18n()
  const active = project.collaborators.filter((c) => c.active)
  const canGive = transfersAvailable && active.length > 0
  const name = `del-choice-${project.id}`
  const selectId = `del-to-${project.id}`
  const { offer } = project
  return (
    <fieldset className={styles.project}>
      <legend className={styles.legend}>{project.name}</legend>
      <p className={styles.hint}>
        {t('admin.deleteWizard.sharedWith')} {project.collaborators.map((c) => `${who(c, t)}${c.active ? '' : ` (${t('admin.deleteWizard.inactive')})`}`).join(', ')}
      </p>
      {project.running && <p className={styles.hint}>{t('admin.deleteWizard.runningWait').replace('{running}', project.running)}</p>}
      {offer ? (
        <div className={styles.offer}>
          <span>
            {t('admin.deleteWizard.offerStatus').replace('{who}', who(offer.to, t)).replace('{status}', offer.status === 'failed' ? t('admin.deleteWizard.offerFailed').replace('{error}', offer.error ?? 'unknown') : t('admin.deleteWizard.offerWaiting').replace('{date}', day(offer.expiresAt, locale)))}
          </span>
          <button type="button" className={styles.button} onClick={onWithdraw}>{t('admin.deleteWizard.withdrawOffer')}</button>
        </div>
      ) : (
        <div className={styles.choices}>
          <label className={styles.radio}>
            <input type="radio" name={name} value="offer" checked={choice.mode === 'offer'} disabled={!canGive}
              onChange={() => onChoose({ mode: 'offer' })} />
            {t('admin.deleteWizard.offerToCollaborator')}
          </label>
          {mayForce && (
            <label className={styles.radio}>
              <input type="radio" name={name} value="force" checked={choice.mode === 'force'} disabled={!canGive}
                onChange={() => onChoose({ mode: 'force' })} />
              {t('admin.deleteWizard.forceTransfer')}
            </label>
          )}
          <label className={styles.radio}>
            <input type="radio" name={name} value="delete" checked={choice.mode === 'delete'}
              onChange={() => onChoose({ mode: 'delete' })} />
            {t('admin.deleteWizard.deleteAnyway')}
          </label>
          {(choice.mode === 'offer' || choice.mode === 'force') && (
            <div className={styles.send}>
              <label htmlFor={selectId} className={styles.label}>{t('admin.deleteWizard.collaborator')}</label>
              <select id={selectId} className={styles.select} value={choice.toUserId} onChange={(e) => onChoose({ toUserId: e.target.value })}>
                <option value="">{t('admin.deleteWizard.choose')}</option>
                {active.map((c) => <option key={c.id} value={c.id}>{who(c, t)}</option>)}
              </select>
              <button type="button" className={styles.button} disabled={!choice.toUserId}
                onClick={() => onSend(choice.mode as 'offer' | 'force', choice.toUserId)}>
                {choice.mode === 'offer' ? t('admin.deleteWizard.sendOffer') : t('admin.deleteWizard.transferNow')}
              </button>
            </div>
          )}
        </div>
      )}
    </fieldset>
  )
}
