'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAlertModal } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { AccountStatusActions } from '@/components/admin/AccountStatusActions'
import { InviteRowActions } from '@/components/admin/InviteUserModal'
import { ResetCredentialsModal } from '@/components/admin/ResetCredentialsModal'
import { useProject } from '@/providers/ProjectProvider'
import { fetchOk, toApiError } from '@/lib/apiError'
import type { DirectoryRow } from '@/lib/authz/userDirectory'
import type { PasswordPolicyView } from '@/hooks/usePasswordPolicy'
import { EditAccountModal } from './EditAccountModal'
import pageStyles from '@/app/settings/users/page.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface Props {
  row: DirectoryRow
  /** The password policy in force, for a temporary password. */
  policy: PasswordPolicyView | null
  /** The directory links to the detail's permissions; the detail shows them itself. */
  permissionsLink: boolean
  /** The account changed: read it again. */
  onChanged: () => void
  /** The account is gone. */
  onDeleted: () => void
}

/**
 * An account's actions in the admin console (step 6.2): exactly those the server listed for the
 * signed-in person on this account (`row.actions`, hierarchy.ts), and on the person's own row
 * "Sign out everywhere". Each action is its existing route's, which decides again; every
 * confirmation goes through the app's dialog, and an action on another admin asks for the person's
 * own password, as the server does.
 */
export function UserRowActions({ row, policy, permissionsLink, onChanged, onDeleted }: Props) {
  const { t } = useI18n()
  const alerts = useAlertModal()
  const { setUserId } = useProject()
  const [editing, setEditing] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [deletingAdmin, setDeletingAdmin] = useState(false)
  const can = new Set(row.actions)
  const admin = row.accountType === 'admin'
  const url = `/api/users/${encodeURIComponent(row.id)}`

  async function actAs() {
    const refusal = await setUserId(row.id, {
      target: { id: row.id, name: row.name, email: row.email, accountType: row.accountType },
    })
    if (refusal) void alerts.alertError(refusal.message, `${t('admin.actAs')} ${row.name}`)
  }

  async function removeMember() {
    const ok = await alerts.dangerConfirm(
      t('admin.deleteMemberConfirm').replace('{name}', row.name).replace('{email}', row.email),
      t('admin.deleteAccount'),
      { confirmLabel: t('admin.delete') },
    )
    if (!ok) return
    try {
      await fetchOk(url, { method: 'DELETE' }, t('admin.couldNotDeleteAccount'))
      onDeleted()
    } catch (err) {
      void alerts.alertError(toApiError(err, t('admin.couldNotDeleteAccount')).message, row.name)
    }
  }

  const label = (verb: string) => `${verb} ${row.name}`

  return (
    <div className={pageStyles.actions}>
      {can.has('create') && (
        <InviteRowActions
          user={row}
          buttonClassName={pageStyles.actionButton}
          dangerClassName={pageStyles.deleteButton}
          onChanged={onChanged}
        />
      )}
      {can.has('edit') && (
        <button type="button" className={pageStyles.actionButton} aria-label={label(t('admin.edit'))} onClick={() => setEditing(true)}>
          {t('admin.edit')}
        </button>
      )}
      {permissionsLink && can.has('assign_permissions') && (
        <Link
          href={`/admin/users/${encodeURIComponent(row.id)}#permissions`}
          className={pageStyles.actionButton}
          aria-label={`${t('admin.permissions')} ${t('admin.of')} ${row.name}`}
        >
          {t('admin.permissions')}
        </Link>
      )}
      {can.has('reset_credentials') && (
        <button type="button" className={pageStyles.actionButton} aria-label={`${t('admin.resetCredentials')} ${t('admin.of')} ${row.name}`} onClick={() => setResetting(true)}>
          {t('admin.resetCredentials')}
        </button>
      )}
      {can.has('impersonate') && (
        <button type="button" className={pageStyles.actionButton} aria-label={label(t('admin.actAs'))} onClick={() => void actAs()}>
          {t('admin.actAs')}
        </button>
      )}
      {(row.self || can.has('disable') || can.has('enable') || can.has('revoke_sessions')) && (
        <AccountStatusActions
          user={{ id: row.id, name: row.name, role: admin ? 'admin' : 'standard', status: row.status }}
          selfId={row.self ? row.id : undefined}
          identity
          manageAdmins={admin && !row.self}
          allowed={{ disable: can.has('disable'), enable: can.has('enable'), revoke: row.self || can.has('revoke_sessions') }}
          buttonClassName={pageStyles.actionButton}
          dangerClassName={pageStyles.deleteButton}
          onChanged={onChanged}
        />
      )}
      {can.has('delete') && (
        <button
          type="button"
          className={`${pageStyles.actionButton} ${pageStyles.deleteButton}`}
          aria-label={label(t('admin.delete'))}
          onClick={() => (admin ? setDeletingAdmin(true) : void removeMember())}
        >
          {t('admin.delete')}
        </button>
      )}

      {editing && <EditAccountModal isOpen row={row} onClose={() => setEditing(false)} onSaved={onChanged} />}
      {resetting && (
        <ResetCredentialsModal
          isOpen
          user={{ id: row.id, name: row.name, email: row.email }}
          targetIsAdmin={admin}
          policy={policy}
          onClose={() => setResetting(false)}
          onDone={onChanged}
        />
      )}
      {admin && (
        <StepUpModal
          isOpen={deletingAdmin}
          title={t('admin.deleteAdmin')}
          message={t('admin.deleteAdminConfirm').replace('{name}', row.name).replace('{email}', row.email)}
          confirmLabel={t('admin.delete')}
          onConfirm={async (stepUpPassword) => {
            await fetchOk(url, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ stepUpPassword }),
            }, t('admin.couldNotDeleteAccount'))
            onDeleted()
          }}
          onClose={() => setDeletingAdmin(false)}
        />
      )}
    </div>
  )
}
