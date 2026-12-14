'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useToast } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { readApiError } from '@/lib/apiError'
import { failureText } from '@/components/settings/failureText'
import { DEFAULT_MEMBER_SET_ID } from '@/lib/authz/builtinSets'
import { FieldRow, Panel, RootOnlyNote, Rows } from './Panel'
import styles from './instance.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface SetRow { id: string; name: string; description: string | null; builtin: boolean; holders: number }

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'denied'; permission: string }
  | { kind: 'ready'; sets: SetRow[]; current: string }

const SETS_URL = '/api/admin/permission-sets'
/**
 * The defaults for new members: the member permission set a member gets while never assigned one
 * (step 3.11, PE-17). Read from the permission sets list (roles:manage or users:assign_permissions)
 * and changed through `PUT /api/admin/permission-sets/[id] {instanceDefault: true}`: the confirmed
 * Root's, with its password. No stored default reads as the built-in Default member set.
 */
export function DefaultSetPanel({ canEdit, unconfirmedRoot }: { canEdit: boolean; unconfirmedRoot: boolean }) {
  const { t } = useI18n()
  const toast = useToast()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [pick, setPick] = useState('')
  const [confirming, setConfirming] = useState(false)

  const load = useCallback(async () => {
    setView({ kind: 'loading' })
    try {
      const res = await fetch(SETS_URL, { cache: 'no-store' })
      if (!res.ok) {
        const err = await readApiError(res, t('admin.couldNotListPermissionSets'))
        const permission = forbiddenPermission(err)
        setView(permission ? { kind: 'denied', permission } : { kind: 'error', message: err.message })
        return
      }
      const body = await res.json() as { sets?: SetRow[]; instanceDefaultSetId?: string | null }
      const current = body.instanceDefaultSetId ?? DEFAULT_MEMBER_SET_ID
      setView({ kind: 'ready', sets: body.sets ?? [], current })
      setPick(current)
    } catch (err) {
      setView({ kind: 'error', message: failureText(t('admin.couldNotListPermissionSets'), err) })
    }
  }, [t])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch in an effect: load() also serves Retry, so it starts from the loading state
  useEffect(() => { load() }, [load])

  const lead = t('admin.defaultMemberSetLead')
  if (view.kind === 'loading') {
    return <Panel id="default-set" title={t('admin.defaultsForNewMembers')} lead={lead}><p className={styles.state} role="status">{t('admin.loadingPermissionSets')}</p></Panel>
  }
  if (view.kind === 'denied') {
    return <Panel id="default-set" title={t('admin.defaultsForNewMembers')} lead={lead}><ForbiddenNotice permission={view.permission} /></Panel>
  }
  if (view.kind === 'error') {
    return (
      <Panel id="default-set" title={t('admin.defaultsForNewMembers')} lead={lead}>
        <div className={styles.error} role="alert">
          {view.message}.{' '}
          <button type="button" className="textButton" onClick={load}>{t('admin.retry')}</button>
        </div>
      </Panel>
    )
  }

  const nameOf = (id: string) => view.sets.find((s) => s.id === id)?.name ?? id
  if (!canEdit) {
    return (
      <Panel id="default-set" title={t('admin.defaultsForNewMembers')} lead={lead}>
        <dl className={styles.readList}>
          <dt>{t('admin.defaultMemberSet')}</dt>
          <dd>{nameOf(view.current)}</dd>
        </dl>
        <RootOnlyNote unconfirmedRoot={unconfirmedRoot} />
      </Panel>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (pick && pick !== view.current) setConfirming(true)
  }

  return (
    <Panel id="default-set" title={t('admin.defaultsForNewMembers')} lead={lead}>
      <form onSubmit={submit} className={styles.page}>
        <Rows>
          <FieldRow
            id="default-member-set"
            label={t('admin.defaultMemberSet')}
            hint={t('admin.defaultSetChangeSignsOutHint')}
          >
            <select
              id="default-member-set"
              className="select"
              value={pick}
              aria-describedby="default-member-set-hint"
              onChange={(e) => setPick(e.target.value)}
            >
              {view.sets.map((s) => (
                <option key={s.id} value={s.id}>{s.name}{s.builtin ? ` (${t('admin.builtIn')})` : ''}</option>
              ))}
            </select>
          </FieldRow>
        </Rows>
        <div className={styles.actions}>
          <button type="submit" className="primaryButton" disabled={!pick || pick === view.current}>{t('admin.makeDefault')}</button>
          <span className={styles.hint}>{t('admin.savingNeedsPassword')}</span>
        </div>
      </form>
      <StepUpModal
        isOpen={confirming}
        title={t('admin.changeDefaultMemberSet')}
        message={t('admin.changeDefaultSetConfirm').replace('{new}', nameOf(pick)).replace('{old}', nameOf(view.current))}
        confirmLabel={t('admin.makeDefault')}
        onConfirm={async (password) => {
          const res = await fetch(`${SETS_URL}/${encodeURIComponent(pick)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ instanceDefault: true, stepUpPassword: password }),
          })
          if (!res.ok) throw await readApiError(res, t('admin.defaultSetNotChanged'))
          const body = await res.json() as { signedOut?: number }
          toast.success(body.signedOut
            ? t('admin.defaultSetChangedWithSignOut').replace('{count}', String(body.signedOut))
            : t('admin.defaultSetChanged'))
          setView((v) => (v.kind === 'ready' ? { ...v, current: pick } : v))
        }}
        onClose={() => setConfirming(false)}
      />
    </Panel>
  )
}
