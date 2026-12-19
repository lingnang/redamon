'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { KeyRound, RotateCcwKey, Search, ShieldCheck, Trash2, UserPlus } from 'lucide-react'
import { useAuth } from '@/providers/AuthProvider'
import { useCan, useRbacFlags } from '@/hooks/useCan'
import { useUsers, useCreateUser, useDeleteUser, useChangePassword } from '@/hooks/useUsers'
import { Modal, WikiInfoButton } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { LegacyAccessCard } from '@/components/admin/LegacyAccessCard'
import { WhatChangedCard } from '@/components/admin/WhatChangedCard'
import { AccountStatusActions } from '@/components/admin/AccountStatusActions'
import { RoleControl } from '@/components/admin/RoleControl'
import { RootTransferAction } from '@/components/admin/RootTransferAction'
import { InviteRowActions, InviteUserModal } from '@/components/admin/InviteUserModal'
import { ResetCredentialsModal } from '@/components/admin/ResetCredentialsModal'
import { ActionLabel } from '@/components/admin/ActionLabel'
import { DeleteUserWizard, deletionWizardInForce } from '@/components/admin/DeleteUserWizard'
import { UserPermissionsPanel } from '@/components/admin/UserPermissionsPanel'
import { InitialSetPicker, NO_INITIAL_SET, initialSetFields, type InitialSetChoice } from '@/components/admin/InitialSetPicker'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { opensOwnPasswordDialog } from '@/components/auth/ownPasswordDialog'
import { IdentityLabel, accountTypeFor, type AccountType } from '@/components/auth/IdentityLabel'
import { BASE_PASSWORD_POLICY, validateNewPassword } from '@/lib/authz/passwordPolicy'
import { usePasswordPolicy } from '@/hooks/usePasswordPolicy'
import styles from './page.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type ModalState =
  | { type: 'none' }
  | { type: 'create' }
  | { type: 'invite' }
  | { type: 'password'; userId: string; userName: string; userEmail: string; targetIsAdmin: boolean }
  | { type: 'reset'; userId: string; userName: string; userEmail: string; targetIsAdmin: boolean }
  | { type: 'delete'; userId: string; userName: string }
  | { type: 'deleteAdmin'; userId: string; userName: string }
  | { type: 'deleteWizard'; userId: string; userName: string; targetIsAdmin: boolean }
  | { type: 'permissions'; userId: string; userName: string; userEmail: string }
  | { type: 'changeOwn' }

export default function UsersPage() {
  const { t } = useI18n()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user: authUser, isLoading: authLoading } = useAuth()
  // The page is the user directory's; each action shows only to whoever holds its permission.
  const canReadUsers = useCan('users:read')
  const canCreateUsers = useCan('users:create')
  const canDeleteUsers = useCan('users:delete')
  const canSwitchUser = useCan('users:impersonate')
  // Step 3.13: the permission panel, with the permissions switch on; an admin's is Root's or an
  // admins:manage holder's (the panel's API decides which admins).
  const permissionsOn = useRbacFlags()?.permissions === true
  const canAssignMembers = useCan('users:assign_permissions')
  const canManageAdmins = useCan('admins:manage')
  // Step 5.13: with write sharing switched on a delete goes through the deletion plan.
  const deletionWizard = deletionWizardInForce(useRbacFlags())
  const { data: users, isLoading, error: usersError, refetch: refetchUsers } = useUsers()
  const createUser = useCreateUser()
  const deleteUser = useDeleteUser()
  const changePasswordMutation = useChangePassword()
  // The policy in force (identity switch on); null keeps Phase 1's floor and shows no text.
  const passwordPolicy = usePasswordPolicy(authUser?.flags?.identity === true)
  const policyInForce = passwordPolicy ?? BASE_PASSWORD_POLICY

  const [modal, setModal] = useState<ModalState>({ type: 'none' })
  const [query, setQuery] = useState('')
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')

  // Form fields
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState('standard')
  const [currentPassword, setCurrentPassword] = useState('')
  // The acting admin's own password, for a reset of another admin (step-up).
  const [stepUpPassword, setStepUpPassword] = useState('')
  // Identity switch on: a password set for someone else is temporary unless unticked (step 2.8).
  const [requireChange, setRequireChange] = useState(true)
  // Identity switch on, someone else's password: a reset, whose reason the person reads (step 2.10).
  const [reason, setReason] = useState('')
  // Permissions switch on: the set a new member starts with (step 3.13, ID-28).
  const [setChoice, setSetChoice] = useState<InitialSetChoice>(NO_INITIAL_SET)

  const wantsPasswordChange = searchParams.get('changePassword') === 'true'
  // Step 4.12 (ID-12, D-12): with sharing in force the create form stops offering passwordless
  // (managed) accounts; the route still takes one (OQ-12).
  const sharingInForce = authUser?.sharing?.enabled === true

  // Handle ?changePassword=true from UserSelector for standard users
  useEffect(() => {
    if (wantsPasswordChange && authUser) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the ?changePassword=true link opens the dialog once, and the same effect strips it from the URL
      setModal({ type: 'changeOwn' })
      router.replace('/settings/users', { scroll: false })
    }
  }, [wantsPasswordChange, authUser, router])

  // Redirect anyone who may not read the directory to graph (unless they came for password change)
  useEffect(() => {
    if (!authLoading && !canReadUsers && !wantsPasswordChange && modal.type !== 'changeOwn') {
      router.push('/graph')
    }
  }, [authLoading, canReadUsers, wantsPasswordChange, modal, router])

  function resetForm() {
    setName('')
    setEmail('')
    setPassword('')
    setConfirmPassword('')
    setRole('standard')
    setCurrentPassword('')
    setStepUpPassword('')
    setRequireChange(true)
    setReason('')
    setSetChoice(NO_INITIAL_SET)
    setFormError('')
    setFormSuccess('')
  }

  function openModal(state: ModalState) {
    resetForm()
    setModal(state)
  }

  function closeModal() {
    setModal({ type: 'none' })
    resetForm()
  }

  async function handleCreateUser() {
    setFormError('')
    if (!name || !email) {
      setFormError(t('users.nameEmailRequired'))
      return
    }
    if (sharingInForce && !password) {
      setFormError(t('users.passwordRequiredSharing'))
      return
    }
    if (password) {
      const check = validateNewPassword(password, policyInForce, { email })
      if (!check.ok) {
        setFormError(check.message)
        return
      }
    }
    if (password && password !== confirmPassword) {
      setFormError(t('users.passwordMismatch'))
      return
    }

    // With the identity switch on only Root creates an admin, with its own password.
    const rootCreatesAdmin = authUser?.rbac?.identity === true && role === 'admin'
    if (rootCreatesAdmin && !stepUpPassword) {
      setFormError(t('users.confirmAdminCreate'))
      return
    }
    // The picker shows for a member only; an admin's sets are set afterwards in its panel.
    const setFields = role === 'standard' ? initialSetFields(setChoice) : {}
    if ('error' in setFields) {
      setFormError(setFields.error)
      return
    }

    try {
      await createUser.mutateAsync({
        name,
        email,
        password: password || undefined,
        role,
        ...(rootCreatesAdmin ? { stepUpPassword } : {}),
        ...(authUser?.rbac?.identity === true && password ? { requirePasswordChange: requireChange } : {}),
        ...setFields,
      })
      closeModal()
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('users.createFailed'))
    }
  }

  async function handleSetPassword() {
    setFormError('')
    setFormSuccess('')
    if (modal.type !== 'password') return
    const check = validateNewPassword(password, policyInForce, { email: modal.userEmail })
    if (!check.ok) {
      setFormError(check.message)
      return
    }
    if (password !== confirmPassword) {
      setFormError(t('users.passwordMismatch'))
      return
    }

    const isOwnRow = modal.userId === authUser?.id
    if (isOwnRow && !currentPassword) {
      setFormError(t('users.currentPasswordRequired'))
      return
    }
    if (!isOwnRow && modal.targetIsAdmin && !stepUpPassword) {
      setFormError(t('users.confirmAdminReset'))
      return
    }

    try {
      await changePasswordMutation.mutateAsync({
        userId: modal.userId,
        data: isOwnRow
          ? { newPassword: password, currentPassword }
          : {
              newPassword: password,
              ...(modal.targetIsAdmin ? { stepUpPassword } : {}),
              ...(authUser?.rbac?.identity === true ? { requirePasswordChange: requireChange } : {}),
              ...(authUser?.rbac?.identity === true && reason.trim() ? { reason: reason.trim() } : {}),
            },
      })
      setFormSuccess(t('users.passwordUpdated'))
      setPassword('')
      setConfirmPassword('')
      setCurrentPassword('')
      setStepUpPassword('')
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('users.changePasswordFailed'))
    }
  }

  async function handleChangeOwnPassword() {
    setFormError('')
    setFormSuccess('')
    if (!currentPassword) {
      setFormError(t('users.currentPasswordRequired'))
      return
    }
    const check = validateNewPassword(password, policyInForce, { email: authUser?.email })
    if (!check.ok) {
      setFormError(check.message)
      return
    }
    if (password !== confirmPassword) {
      setFormError(t('users.passwordMismatch'))
      return
    }
    if (!authUser) return

    try {
      await changePasswordMutation.mutateAsync({
        userId: authUser.id,
        data: { newPassword: password, currentPassword },
      })
      setFormSuccess(t('users.passwordUpdated'))
      setCurrentPassword('')
      setPassword('')
      setConfirmPassword('')
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('users.changePasswordFailed'))
    }
  }

  async function handleDeleteUser() {
    if (modal.type !== 'delete') return
    setFormError('')

    try {
      await deleteUser.mutateAsync(modal.userId)
      closeModal()
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : t('users.deleteFailed'))
    }
  }

  // ?changePassword=true opens it by the rule the user menu's Change Password follows.
  const ownPasswordOpen = modal.type === 'changeOwn'
    && opensOwnPasswordDialog({ readUsers: canReadUsers, switchUser: canSwitchUser, permissionsOn })
  const ownPasswordModal = (
        <Modal isOpen={ownPasswordOpen} onClose={closeModal} title={t('users.changePassword')}>
          <div className={styles.form}>
            {formError && <div className={styles.error}>{formError}</div>}
            {formSuccess && <div className={styles.success}>{formSuccess}</div>}
            <div className={styles.field}>
              <label className={styles.label} htmlFor="change-own-current">{t('users.currentPassword')}</label>
              <input
                id="change-own-current"
                type="password"
                className={styles.input}
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="change-own-new">{t('users.newPassword')}</label>
              <input
                id="change-own-new"
                type="password"
                className={styles.input}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="new-password"
                aria-describedby={passwordPolicy ? 'change-own-policy' : undefined}
              />
              {passwordPolicy && <span id="change-own-policy" className={styles.hint}>{passwordPolicy.description}</span>}
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="change-own-confirm">{t('users.confirmNewPassword')}</label>
              <input
                id="change-own-confirm"
                type="password"
                className={styles.input}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className={styles.modalActions}>
              <button className={styles.actionButton} onClick={closeModal}>{t('users.cancel')}</button>
              <button
                className="primaryButton"
                onClick={handleChangeOwnPassword}
                disabled={changePasswordMutation.isPending}
              >
                {changePasswordMutation.isPending ? t('users.saving') : t('users.changePassword')}
              </button>
            </div>
          </div>
        </Modal>
  )

  // Without the directory the dialog is the whole page; with it, the dialog opens over the directory.
  if (!canReadUsers && ownPasswordOpen) return <div className={styles.page}>{ownPasswordModal}</div>

  if (!canReadUsers) return null

  const setOwnRow = modal.type === 'password' && modal.userId === authUser?.id
  const setAnotherAdmin = modal.type === 'password' && !setOwnRow && modal.targetIsAdmin
  // Identity switch on: other admins' accounts are the confirmed Root's, with its password (step 2.6).
  const identity = authUser?.rbac?.identity === true
  const confirmedRoot = identity && authUser?.accountType === 'root' && authUser?.rbac?.root?.confirmed === true
  const manageAdmins = !identity || confirmedRoot
  const createsAdminWithPassword = identity && role === 'admin'
  // Identity switch on (step 2.11, ID-31): a dialog acting on an account names it by email and type.
  const targetId = identity && (modal.type === 'password' || modal.type === 'delete') ? modal.userId : null
  const modalTarget = targetId ? users?.find(u => u.id === targetId) ?? null : null
  // Nobody changes their own permissions, nor Root's (step 3.11); My account lists one's own.
  const mayAssign = (u: { id: string; role: string; email: string }) => {
    if (!permissionsOn || u.id === authUser?.id) return false
    const type = accountTypeFor(u, authUser?.rbac?.root)
    return type === 'member' ? canAssignMembers : type === 'admin' && canManageAdmins
  }
  const targetLabel = modalTarget && (
    <p className={styles.target}>
      <IdentityLabel
        name={modalTarget.name}
        email={modalTarget.email}
        accountType={accountTypeFor(modalTarget, authUser?.rbac?.root)}
      />
    </p>
  )

  const needle = query.trim().toLowerCase()
  const shown = (users ?? []).filter(u => !needle || u.name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle))

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>{t('users.title')}</h1>
            <WikiInfoButton target="settingsUsers" title={t('users.openIamWiki')} size={15} />
          </div>
          <p className={styles.subtitle}>{t('users.subtitle')}</p>
        </div>
        {!canCreateUsers ? null : identity ? (
          // Step 2.9 (ID-36): a link is the default, so the admin never knows a working password.
          <div className={styles.headerActions}>
            <button className="primaryButton" onClick={() => openModal({ type: 'invite' })}>
              <UserPlus size={14} /> {t('users.inviteUser')}
            </button>
            <button className="secondaryButton" onClick={() => openModal({ type: 'create' })}>
              <KeyRound size={14} /> {t('users.createWithTemporaryPassword')}
            </button>
          </div>
        ) : (
          <button className="primaryButton" onClick={() => openModal({ type: 'create' })}>
            <UserPlus size={14} /> {t('users.createUser')}
          </button>
        )}
      </div>

      <WhatChangedCard />
      <LegacyAccessCard />

      {isLoading ? (
        <div className={styles.tableCard}><div className={styles.empty} role="status">{t('users.loading')}</div></div>
      ) : forbiddenPermission(usersError) ? (
        <ForbiddenNotice permission={forbiddenPermission(usersError)!} />
      ) : usersError ? (
        <div className={`${styles.tableCard} ${styles.cardPadded}`}>
          <div className={styles.errorState}>
            <div className={styles.error} role="alert">{usersError.message}</div>
            <button type="button" className={styles.actionButton} onClick={() => void refetchUsers?.()}>{t('users.retry')}</button>
          </div>
        </div>
      ) : !users || users.length === 0 ? (
        <div className={styles.tableCard}><div className={styles.empty}>{t('users.noneFound')}</div></div>
      ) : (
        <div className={styles.tableCard}>
          <div className={styles.toolbar}>
            <h2 className={styles.toolbarTitle}>
              {t('users.accounts')} <span className={styles.count}>{users.length}</span>
            </h2>
            <div className={styles.search}>
              <Search size={14} className={styles.searchIcon} />
              <input
                type="search"
                className={styles.input}
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t('users.searchPlaceholder')}
                aria-label={t('users.searchAccounts')}
              />
            </div>
          </div>
          <div className={styles.tableScroll}>
            <table className={styles.userTable}>
              <thead>
                <tr>
                  <th>{t('users.name')}</th>
                  <th>{t('users.email')}</th>
                  {/* Identity switch on: Root, Admin or Member (ID-31); off, Phase 1's stored role. */}
                  <th className={styles.fit}>{identity ? t('users.type') : t('users.role')}</th>
                  <th className={styles.fit}>{t('users.status')}</th>
                  <th className={styles.fit}>{t('users.password')}</th>
                  <th className={styles.fit}>{t('users.projects')}</th>
                  <th className={styles.fit}>{t('users.lastLogin')}</th>
                  <th className={`${styles.fit} ${styles.alignEnd}`}>{t('users.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={8} className={styles.noMatch}>{t('users.noAccountMatches').replace('{query}', query.trim())}</td>
                  </tr>
                )}
                {shown.map(user => {
                  const isSelf = user.id === authUser?.id
                  return (
                    <tr key={user.id}>
                      <td>
                        <div className={styles.identity}>
                          <span className={`${styles.avatar}${isSelf ? ` ${styles.avatarSelf}` : ''}`} aria-hidden="true">
                            {initialsOf(user.name, user.email)}
                          </span>
                          <span className={styles.userName}>{user.name}</span>
                          {isSelf && <span className={styles.youChip}>{t('users.you')}</span>}
                        </div>
                      </td>
                      <td>
                        <span className={styles.emailCell} title={user.email}>{user.email}</span>
                      </td>
                      <td className={styles.fit}>
                        {manageAdmins && !isSelf ? (
                          <RoleControl
                            user={user}
                            identity={identity}
                            className={`${styles.select} ${styles.roleSelect}`}
                            onChanged={() => void refetchUsers?.()}
                          />
                        ) : identity ? (
                          <AccountTypeBadge
                            type={accountTypeFor(user, authUser?.rbac?.root)}
                            unconfirmed={authUser?.rbac?.root?.confirmed === false}
                          />
                        ) : (
                          <span className={`${styles.badge} ${user.role === 'admin' ? styles.badgeAdmin : styles.badgeStandard}`}>
                            {user.role}
                          </span>
                        )}
                      </td>
                      <td className={styles.fit}>
                        <AccountStatusCell status={user.status} mustChange={identity && user.mustChangePassword === true} />
                      </td>
                      <td className={styles.fit}>
                        {user.hasPassword ? (
                          <span className={`${styles.badge} ${styles.badgeYes}`}>{t('users.set')}</span>
                        ) : (
                          <span className={styles.badgeNo}>{t('users.notSet')}</span>
                        )}
                      </td>
                      <td className={styles.fit}><span className={styles.number}>{user._count?.projects ?? 0}</span></td>
                      <td className={styles.fit}><LastLogin at={user.lastLoginAt} /></td>
                      <td className={styles.fit}>
                        {/* The destructive actions (Cancel invite, Disable, Delete) come last, set apart. */}
                        <div className={styles.rowActions}>
                          {identity && user.status === 'invited' && (
                            <InviteRowActions
                              user={user}
                              buttonClassName={styles.iconAction}
                              dangerClassName={styles.iconActionDanger}
                              onChanged={() => void refetchUsers?.()}
                            />
                          )}
                          {(isSelf || user.role !== 'admin' || manageAdmins) && !(identity && user.status === 'invited') && (
                            <button
                              type="button"
                              className={styles.iconAction}
                              onClick={() => openModal({
                                type: 'password', userId: user.id, userName: user.name, userEmail: user.email,
                                targetIsAdmin: user.role === 'admin',
                              })}
                            >
                              <ActionLabel icon={KeyRound}>{t('users.setPassword')}</ActionLabel>
                            </button>
                          )}
                          {identity && !isSelf && user.status !== 'invited' && (user.role !== 'admin' || confirmedRoot) && (
                            <button
                              type="button"
                              className={styles.iconAction}
                              aria-label={`${t('users.resetCredentials')}: ${user.name}`}
                              onClick={() => openModal({
                                type: 'reset', userId: user.id, userName: user.name, userEmail: user.email,
                                targetIsAdmin: user.role === 'admin',
                              })}
                            >
                              <ActionLabel icon={RotateCcwKey}>{t('users.resetCredentials')}</ActionLabel>
                            </button>
                          )}
                          {mayAssign(user) && (
                            <button
                              type="button"
                              className={styles.iconAction}
                              aria-label={`${t('users.permissions')}: ${user.name}`}
                              onClick={() => openModal({ type: 'permissions', userId: user.id, userName: user.name, userEmail: user.email })}
                            >
                              <ActionLabel icon={ShieldCheck}>{t('users.permissions')}</ActionLabel>
                            </button>
                          )}
                          {confirmedRoot && isSelf && (
                            <RootTransferAction selfId={user.id} users={users} className={styles.iconAction} />
                          )}
                          <AccountStatusActions
                            user={user}
                            selfId={authUser?.id}
                            identity={identity}
                            manageAdmins={confirmedRoot}
                            buttonClassName={styles.iconAction}
                            dangerClassName={styles.iconActionDanger}
                            onChanged={() => void refetchUsers?.()}
                          />
                          {canDeleteUsers && !isSelf && (user.role !== 'admin' || manageAdmins) && (
                            <button
                              type="button"
                              className={`${styles.iconAction} ${styles.iconActionDanger}`}
                              onClick={() => openModal(deletionWizard
                                ? { type: 'deleteWizard', userId: user.id, userName: user.name, targetIsAdmin: user.role === 'admin' }
                                : { type: user.role === 'admin' ? 'deleteAdmin' : 'delete', userId: user.id, userName: user.name })}
                            >
                              <ActionLabel icon={Trash2}>{t('users.delete')}</ActionLabel>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {ownPasswordModal}

      <InviteUserModal isOpen={modal.type === 'invite'} onClose={closeModal} onInvited={() => void refetchUsers?.()} selfId={authUser?.id} />

      <Modal
        isOpen={modal.type === 'permissions'}
        onClose={closeModal}
        title={`${t('users.permissions')} - ${modal.type === 'permissions' ? modal.userName : ''}`}
        size="large"
      >
        {modal.type === 'permissions' && authUser && (
          <UserPermissionsPanel
            user={{ id: modal.userId, name: modal.userName, email: modal.userEmail }}
            selfId={authUser.id}
            onChanged={() => void refetchUsers?.()}
          />
        )}
      </Modal>

      {modal.type === 'reset' && (
        <ResetCredentialsModal
          isOpen
          user={{ id: modal.userId, name: modal.userName, email: modal.userEmail }}
          targetIsAdmin={modal.targetIsAdmin}
          policy={passwordPolicy}
          onClose={closeModal}
          onDone={() => void refetchUsers?.()}
        />
      )}

      {/* Create User Modal */}
      <Modal isOpen={modal.type === 'create'} onClose={closeModal} title={t('users.createUser')}>
        <div className={styles.form}>
          {formError && <div className={styles.error}>{formError}</div>}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="create-user-name">{t('users.name')} *</label>
            <input
              id="create-user-name"
              className={styles.input}
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={t('users.namePlaceholder')}
              autoFocus
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="create-user-email">{t('users.email')} *</label>
            <input
              id="create-user-email"
              type="email"
              className={styles.input}
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="john@example.com"
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="create-user-password">{sharingInForce ? `${t('users.password')} *` : t('users.password')}</label>
            <input
              id="create-user-password"
              type="password"
              className={styles.input}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={sharingInForce ? undefined : t('users.leaveEmptyPasswordless')}
              required={sharingInForce}
              autoComplete="new-password"
              aria-describedby={passwordPolicy ? 'create-user-password-hint create-user-password-policy' : 'create-user-password-hint'}
            />
            <span id="create-user-password-hint" className={styles.hint}>
              {sharingInForce
                ? t('users.sharingPasswordHint')
                : t('users.passwordlessHint')}
            </span>
            {passwordPolicy && <span id="create-user-password-policy" className={styles.hint}>{passwordPolicy.description}</span>}
          </div>
          {password && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="create-user-confirm">{t('users.confirmPassword')}</label>
              <input
                id="create-user-confirm"
                type="password"
                className={styles.input}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
              />
            </div>
          )}
          {password && identity && (
            <RequireChangeField id="create-user-require-change" checked={requireChange} onChange={setRequireChange} />
          )}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="create-user-role">{t('users.role')}</label>
            <select id="create-user-role" className={styles.select} value={role} onChange={e => setRole(e.target.value)}>
              <option value="standard">{t('users.standard')}</option>
              {manageAdmins && <option value="admin">{t('users.admin')}</option>}
            </select>
            {!manageAdmins && <span className={styles.hint}>{t('users.onlyRootCreatesAdmins')}</span>}
          </div>
          {role === 'standard' && (
            <InitialSetPicker idPrefix="create-user" selfId={authUser?.id} value={setChoice} onChange={setSetChoice} />
          )}
          {createsAdminWithPassword && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="create-user-step-up">{t('users.yourPassword')}</label>
              <input
                id="create-user-step-up"
                type="password"
                className={styles.input}
                value={stepUpPassword}
                onChange={e => setStepUpPassword(e.target.value)}
                autoComplete="current-password"
              />
              <span className={styles.hint}>{t('users.confirmAdminWithOwnPassword')}</span>
            </div>
          )}
          <div className={styles.modalActions}>
            <button className={styles.actionButton} onClick={closeModal}>{t('users.cancel')}</button>
            <button
              className="primaryButton"
              onClick={handleCreateUser}
              disabled={createUser.isPending}
            >
              {createUser.isPending ? t('users.creating') : t('users.createUser')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Set Password Modal */}
      <Modal
        isOpen={modal.type === 'password'}
        onClose={closeModal}
        title={`${t('users.setPassword')} - ${modal.type === 'password' ? modal.userName : ''}`}
      >
        <div className={styles.form}>
          {targetLabel}
          {formError && <div className={styles.error}>{formError}</div>}
          {formSuccess && <div className={styles.success}>{formSuccess}</div>}
          {setOwnRow && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="set-password-current">{t('users.currentPassword')}</label>
              <input
                id="set-password-current"
                type="password"
                className={styles.input}
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
              />
            </div>
          )}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="set-password-new">{t('users.newPassword')}</label>
            <input
              id="set-password-new"
              type="password"
              className={styles.input}
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
              autoFocus={!setOwnRow}
              aria-describedby={passwordPolicy ? 'set-password-policy' : undefined}
            />
            {passwordPolicy && <span id="set-password-policy" className={styles.hint}>{passwordPolicy.description}</span>}
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="set-password-confirm">{t('users.confirmPassword')}</label>
            <input
              id="set-password-confirm"
              type="password"
              className={styles.input}
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          {identity && modal.type === 'password' && !setOwnRow && (
            <RequireChangeField id="set-password-require-change" checked={requireChange} onChange={setRequireChange} />
          )}
          {identity && modal.type === 'password' && !setOwnRow && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="set-password-reason">{t('users.reason')}</label>
              <textarea
                id="set-password-reason"
                className={styles.input}
                value={reason}
                onChange={e => setReason(e.target.value)}
                maxLength={500}
                rows={2}
                aria-describedby="set-password-reason-hint"
              />
              <span id="set-password-reason-hint" className={styles.hint}>
                Setting someone&apos;s password resets their credentials: required once they have signed in before.
                They will read it at their next sign-in.
              </span>
            </div>
          )}
          {setAnotherAdmin && (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="set-password-step-up">{t('users.yourPassword')}</label>
              <input
                id="set-password-step-up"
                type="password"
                className={styles.input}
                value={stepUpPassword}
                onChange={e => setStepUpPassword(e.target.value)}
                autoComplete="current-password"
              />
              <span className={styles.hint}>{t('users.confirmAdminResetHint')}</span>
            </div>
          )}
          <div className={styles.modalActions}>
            <button className={styles.actionButton} onClick={closeModal}>{t('users.cancel')}</button>
            <button
              className="primaryButton"
              onClick={handleSetPassword}
              disabled={changePasswordMutation.isPending}
            >
              {changePasswordMutation.isPending ? t('users.saving') : t('users.setPassword')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={modal.type === 'delete'}
        onClose={closeModal}
        title={t('users.deleteUser')}
        size="small"
      >
        <div className={styles.form}>
          {targetLabel}
          {formError && <div className={styles.error}>{formError}</div>}
          <p className={styles.message}>
            {t('users.deleteConfirm').replace('{name}', modal.type === 'delete' ? modal.userName : '')}
          </p>
          <div className={styles.modalActions}>
            <button className={styles.actionButton} onClick={closeModal}>{t('users.cancel')}</button>
            <button
              className={styles.dangerButton}
              onClick={handleDeleteUser}
              disabled={deleteUser.isPending}
            >
              {deleteUser.isPending ? t('users.deleting') : t('users.deleteUser')}
            </button>
          </div>
        </div>
      </Modal>

      <StepUpModal
        isOpen={modal.type === 'deleteAdmin'}
        title={t('users.deleteAdmin')}
        message={t('users.deleteAdminConfirm').replace('{name}', modal.type === 'deleteAdmin' ? modal.userName : '')}
        confirmLabel={t('users.deleteUser')}
        onConfirm={async (pw) => {
          if (modal.type !== 'deleteAdmin') return
          await deleteUser.mutateAsync({ userId: modal.userId, stepUpPassword: pw })
        }}
        onClose={closeModal}
      />

      {modal.type === 'deleteWizard' && (
        <DeleteUserWizard
          isOpen
          userId={modal.userId}
          userName={modal.userName}
          targetIsAdmin={modal.targetIsAdmin}
          onClose={closeModal}
          onDeleted={() => {
            closeModal()
            void refetchUsers()
          }}
        />
      )}
    </div>
  )
}

/** The row avatar's letters: the first two words' initials, else the first letter of the name or address. */
function initialsOf(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? email).slice(0, 1)
  return letters.toUpperCase()
}

const TYPE_BADGE: Record<AccountType, string> = {
  root: styles.badgeRoot,
  admin: styles.badgeAdmin,
  member: styles.badgeStandard,
}

/** Root, Admin or Member (identity switch on). An unconfirmed Root has no Root powers yet (step 2.5). */
function AccountTypeBadge({ type, unconfirmed }: { type: AccountType; unconfirmed: boolean }) {
  const { t } = useI18n()
  return (
    <span className={styles.cellStack}>
      <span className={`${styles.badge} ${TYPE_BADGE[type]}`}>{type === 'root' ? t('users.root') : type === 'admin' ? t('users.admin') : t('users.member')}</span>
      {type === 'root' && unconfirmed && <span className={styles.hint}>{t('users.unconfirmed')}</span>}
    </span>
  )
}

/** The account's status; a row from an older server has none and reads as active. */
function AccountStatusCell({ status, mustChange }: { status?: string; mustChange: boolean }) {
  const { t } = useI18n()
  const STATUS: Record<string, { label: string; tone: string }> = {
    active: { label: t('users.active'), tone: styles.badgeYes },
    invited: { label: t('users.invited'), tone: styles.badgeStandard },
    disabled: { label: t('users.disabled'), tone: styles.badgeWarn },
  }
  const known = STATUS[status || 'active'] ?? { label: status ?? '', tone: styles.badgeStandard }
  return (
    <span className={styles.statusStack}>
      <span className={`${styles.badge} ${known.tone}`}><span className={styles.dot} aria-hidden="true" />{known.label}</span>
      {mustChange && <span className={`${styles.badge} ${styles.badgeWarn}`} >{t('users.mustChangePassword')}</span>}
    </span>
  )
}

/**
 * The last sign-in (ID-27). Sign-ins are recorded from the identity schema on (step 2.2), so an
 * account without one may have signed in before that: "Not recorded", never "Never".
 */
function LastLogin({ at }: { at?: string | null }) {
  const { t, locale } = useI18n()
  const when = at ? new Date(at) : null
  if (!when || Number.isNaN(when.getTime())) {
    return <span className={styles.muted} title={t('users.noSignInRecorded')}>{t('users.notRecorded')}</span>
  }
  return (
    <time className={styles.when} dateTime={when.toISOString()} title={when.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')}>
      <span className={styles.whenDate}>{when.toLocaleDateString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', { dateStyle: 'medium' })}</span>{' '}
      <span className={styles.whenTime}>{when.toLocaleTimeString(locale === 'zh-CN' ? 'zh-CN' : 'en-US', { timeStyle: 'short' })}</span>
    </time>
  )
}

/** "{t('users.requireChangeFirstSignIn')}": the person replaces the password the admin chose (step 2.8). */
function RequireChangeField({ id, checked, onChange }: { id: string; checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useI18n()
  return (
    <div className={styles.field}>
      <label className={styles.checkboxLabel} htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} aria-describedby={`${id}-hint`} />
        {' '}{t('users.requireChangeFirstSignIn')}
      </label>
      <span id={`${id}-hint`} className={styles.hint}>
        {t('users.requireChangeHint')}
      </span>
    </div>
  )
}
