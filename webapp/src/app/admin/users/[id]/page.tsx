'use client'

import { useCallback, useEffect } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useAuth } from '@/providers/AuthProvider'
import { usePasswordPolicy } from '@/hooks/usePasswordPolicy'
import { useAlertModal } from '@/components/ui'
import { IdentityLabel } from '@/components/auth/IdentityLabel'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { UserPermissionsPanel } from '@/components/admin/UserPermissionsPanel'
import { RoleControl } from '@/components/admin/RoleControl'
import { DeviceSessions } from '@/components/admin/DeviceSessions'
import { QuotaUsage } from '@/components/quotas/QuotaUsage'
import { ApiError, fetchJson, fetchOk, toApiError } from '@/lib/apiError'
import type { DirectoryRow } from '@/lib/authz/userDirectory'
import type { AuditRowView } from '@/lib/authz/auditReader'
import { adminKeys } from '../../consoleList'
import { forgetAccount, readAccount, rereadAccount } from '../accountCache'
import { LastLogin, SetsCell, StatusCell, TypeBadge } from '../UserFacts'
import { UserRowActions } from '../UserRowActions'
import { ConsoleHeader } from '../../ConsoleHeader'
import { SECTION_ICONS } from '../../consoleIcons'
import consoleStyles from '../../admin.module.css'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from '../users.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import type { Locale } from '@/i18n/messages'

const dateLocale = (locale: Locale) => locale === 'zh-CN' ? 'zh-CN' : 'en-US'
const when = (iso: string | null, locale: Locale) => (iso ? new Date(iso).toLocaleString(dateLocale(locale), { dateStyle: 'medium', timeStyle: 'short' }) : null)
const day = (iso: string, locale: Locale) => new Date(iso).toLocaleDateString(dateLocale(locale), { dateStyle: 'medium' })

/**
 * One account in the admin console (step 6.2; GV-01, ID-27): its profile and status, its permission
 * sets and overrides with what it holds and why (the Users page's panel), its own and shared
 * projects, its MCP tokens (listed, and revoked by whoever may sign it out), and its latest audit
 * rows as actor or target. The actions are the directory row's. Each section asks its own route,
 * so a section the person may not read says so and the others still show.
 */
export default function AdminUserDetailPage() {
  const { t, locale } = useI18n()
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user: me } = useAuth()
  const policy = usePasswordPolicy(true)
  const queryClient = useQueryClient()

  const detail = useQuery<Awaited<ReturnType<typeof readAccount>>, ApiError>({
    queryKey: adminKeys.user(id),
    queryFn: ({ signal }) => readAccount(id, signal),
    staleTime: 0,
  })
  // Started with the detail, not once it answered (ADM-4): the route needs only the id, and the
  // section is shown to every reader of the page.
  const tokens = useQuery<TokenRow[], ApiError>({
    queryKey: adminKeys.userTokens(id),
    queryFn: async ({ signal }) => (await fetchJson<{ tokens?: TokenRow[] }>(
      tokensUrl(id), { cache: 'no-store', signal }, t('admin.couldNotListMcpTokens'))).tokens ?? [],
    staleTime: 0,
  })

  // A change made here re-reads the account, which also patches its row in the cached directory.
  const reload = useCallback(() => {
    rereadAccount(queryClient, id).catch(() => undefined)
  }, [queryClient, id])
  const deleted = () => {
    forgetAccount(queryClient, id)
    router.push('/admin/users')
  }

  const failure = detail.error ? toApiError(detail.error, t('admin.couldNotReadAccount')) : null
  const permission = failure ? forbiddenPermission(failure) : null
  // Gone is gone, even with an older answer cached; any other failed re-read keeps that answer.
  const missing = failure?.status === 404

  // The directory's "Permissions" link names the section, which exists only once the account is read.
  const ready = !!detail.data && !missing && !permission
  useEffect(() => {
    if (ready && window.location.hash === '#permissions') document.getElementById('permissions')?.scrollIntoView?.()
  }, [ready])

  const back = <Link href="/admin/users" className={styles.back}>← {t('admin.allUsers')}</Link>
  if (permission) return <div className={consoleStyles.page}>{back}<ForbiddenNotice permission={permission} /></div>
  if (missing) {
    return <div className={consoleStyles.page}>{back}<p className={consoleStyles.state} role="alert">{t('admin.accountDoesNotExist')}</p></div>
  }
  if (!detail.data) {
    if (!failure || detail.isFetching) {
      return <div className={consoleStyles.page}>{back}<p className={consoleStyles.state} role="status">{t('admin.loadingAccount')}</p></div>
    }
    return (
      <div className={consoleStyles.page}>
        {back}
        <div className={pageStyles.errorState}>
          <div className={pageStyles.error} role="alert">{failure.message}</div>
          <button type="button" className={pageStyles.actionButton} onClick={() => void detail.refetch()}>{t('admin.retry')}</button>
        </div>
      </div>
    )
  }

  const { user, owned, shared, audit } = detail.data
  const confirmedRoot = me?.accountType === 'root' && me?.rbac?.root?.confirmed === true

  return (
    <div className={consoleStyles.page}>
      {back}
      <ConsoleHeader
        icon={SECTION_ICONS.users}
        title={<>{user.name}{user.self && <span className={pageStyles.selfLabel}>({t('admin.you')})</span>}</>}
        lead={t('admin.accountDetailLead')}
        actions={
          <UserRowActions row={user} policy={policy} permissionsLink={false} onChanged={reload} onDeleted={deleted} />
        }
      />

      <section className={styles.section} aria-labelledby="user-profile">
        <h2 id="user-profile" className={styles.sectionTitle}>{t('admin.profile')}</h2>
        <IdentityLabel name={user.name} email={user.email} accountType={user.accountType} />
        <dl className={styles.facts}>
          <dt>{t('admin.type')}</dt>
          <dd>
            <TypeBadge type={user.accountType} />
            {confirmedRoot && !user.self && user.accountType !== 'root' && (
              <> <RoleControl user={{ id: user.id, name: user.name, role: user.accountType === 'admin' ? 'admin' : 'standard' }} identity className={pageStyles.select} onChanged={reload} /></>
            )}
          </dd>
          <dt>{t('admin.status')}</dt>
          <dd><StatusCell status={user.status} mustChange={user.mustChangePassword} /></dd>
          <dt>{user.accountType === 'admin' ? t('admin.adminProfile') : t('admin.permissionSets')}</dt>
          <dd><SetsCell row={user} /></dd>
          <dt>{t('admin.lastSignIn')}</dt>
          <dd><LastLogin at={user.lastLoginAt} /></dd>
          <dt>{t('admin.accountCreated')}</dt>
          <dd>{day(user.createdAt, locale)}</dd>
        </dl>
      </section>

      <section id="permissions" className={styles.section} aria-labelledby="user-permissions">
        <h2 id="user-permissions" className={styles.sectionTitle}>{t('admin.permissions')}</h2>
        <PermissionsSection user={user} selfId={me?.id} onChanged={reload} />
      </section>

      <section className={styles.section} aria-labelledby="user-projects">
        <h2 id="user-projects" className={styles.sectionTitle}>{t('admin.projects')}</h2>
        <h3 className={pageStyles.label}>{t('admin.owned')} ({owned.length})</h3>
        {owned.length === 0 ? <p className={consoleStyles.state}>{t('admin.accountOwnsNoProjects')}</p> : (
          <div className={styles.tableWrap}>
            <table className={pageStyles.table} aria-label={t('admin.ownedProjects')}>
              <thead>
                <tr>
                  <th scope="col" className={pageStyles.th}>{t('admin.project')}</th>
                  {owned.some((p) => p.targetLabel !== undefined) && <th scope="col" className={pageStyles.th}>{t('admin.scope')}</th>}
                  <th scope="col" className={pageStyles.th}>{t('admin.created')}</th>
                  <th scope="col" className={pageStyles.th}>{t('admin.updated')}</th>
                </tr>
              </thead>
              <tbody>
                {owned.map((p) => (
                  <tr key={p.id} className={pageStyles.tr}>
                    <td className={pageStyles.td}>{p.name}</td>
                    {owned.some((o) => o.targetLabel !== undefined) && <td className={pageStyles.td}>{p.targetLabel}</td>}
                    <td className={pageStyles.td}>{day(p.createdAt, locale)}</td>
                    <td className={pageStyles.td}>{day(p.updatedAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h3 className={pageStyles.label}>{t('admin.sharedWithThisAccount')}</h3>
        {shared.state === 'off' && <p className={consoleStyles.state}>{t('admin.sharingOffNoProjectShared')}</p>}
        {shared.state === 'hidden' && (
          <p className={consoleStyles.state}>{t('admin.rootPolicyHidesSharedProjects')}</p>
        )}
        {shared.state === 'listed' && (shared.projects.length === 0 ? <p className={consoleStyles.state}>{t('admin.noProjectSharedWithAccount')}</p> : (
          <div className={styles.tableWrap}>
            <table className={pageStyles.table} aria-label={t('admin.projectsSharedWithAccount')}>
              <thead>
                <tr>
                  <th scope="col" className={pageStyles.th}>{t('admin.project')}</th>
                  <th scope="col" className={pageStyles.th}>{t('admin.owner')}</th>
                  <th scope="col" className={pageStyles.th}>{t('admin.level')}</th>
                  <th scope="col" className={pageStyles.th}>{t('admin.expires')}</th>
                </tr>
              </thead>
              <tbody>
                {shared.projects.map((p) => (
                  <tr key={p.id} className={pageStyles.tr}>
                    <td className={pageStyles.td}>{p.name}</td>
                    <td className={pageStyles.td}><IdentityLabel name={p.owner.name} email={p.owner.email} /></td>
                    <td className={pageStyles.td}>{p.access === 'write' ? t('admin.write') : t('admin.read')}</td>
                    <td className={pageStyles.td}>{p.expiresAt ? day(p.expiresAt, locale) : t('admin.never')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      <section className={styles.section} aria-labelledby="user-tokens">
        <h2 id="user-tokens" className={styles.sectionTitle}>{t('admin.mcpTokens')}</h2>
        <McpTokensSection user={user} tokens={tokens} canRevoke={user.self || user.actions.includes('revoke_sessions')} />
      </section>

      <QuotaUsage userId={user.id} own={user.self} classes={{ section: styles.section, title: styles.sectionTitle }} />

      <section className={styles.section} aria-labelledby="user-devices">
        <h2 id="user-devices" className={styles.sectionTitle}>{t('admin.deviceSessions')}</h2>
        <DeviceSessionsSection user={user} />
      </section>

      <section className={styles.section} aria-labelledby="user-activity">
        <h2 id="user-activity" className={styles.sectionTitle}>{t('admin.recentActivity')}</h2>
        {'denied' in audit ? <ForbiddenNotice permission={audit.denied} /> : <AuditRows userId={user.id} rows={audit.rows} />}
      </section>
    </div>
  )
}

/**
 * The browsers the account is signed in from (step 6.10), for whoever may sign it out
 * (users:revoke_sessions, and on another admin the hierarchy's rule: the row's `revoke_sessions` action).
 * Revoking an admin's asks for the person's own password.
 */
function DeviceSessionsSection({ user }: { user: DirectoryRow }) {
  const { t } = useI18n()
  if (user.self) return <p className={consoleStyles.state}>{t('admin.ownBrowsersIn')} <Link href="/account">{t('admin.myAccount')}</Link>.</p>
  if (!user.actions.includes('revoke_sessions')) {
    return <p className={consoleStyles.state}>{t('admin.onlySessionRevokersSeeDevices')}</p>
  }
  const id = encodeURIComponent(user.id)
  return (
    <DeviceSessions
      listUrl={`/api/users/${id}/sessions`}
      revokeUrl={(sid) => `/api/users/${id}/sessions/${encodeURIComponent(sid)}`}
      subject={{ name: user.name }}
      stepUp={user.accountType === 'admin'}
    />
  )
}

/** The account's sets, overrides and effective permissions, for whoever may assign them (the Users page's panel). */
function PermissionsSection({ user, selfId, onChanged }: { user: DirectoryRow; selfId: string | undefined; onChanged: () => void }) {
  const { t } = useI18n()
  if (user.accountType === 'root') return <p className={consoleStyles.state}>{t('admin.rootHasEveryPermission')}</p>
  if (user.self) {
    return <p className={consoleStyles.state}>{t('admin.cannotChangeOwnPermissions')} <Link href="/account">{t('admin.myAccount')}</Link>.</p>
  }
  if (user.actions.includes('assign_permissions') && selfId) {
    return <UserPermissionsPanel user={{ id: user.id, name: user.name, email: user.email }} selfId={selfId} onChanged={onChanged} />
  }
  if (user.accountType === 'admin') {
    return (
      <p className={consoleStyles.state}>
        {t('admin.otherAdminPermissionsRule')}
      </p>
    )
  }
  return <ForbiddenNotice permission="users:assign_permissions" />
}

interface TokenRow {
  id: string
  name: string
  tokenPrefix: string
  scopes: string[]
  lastUsedAt: string | null
  expiresAt: string | null
  revokedAt: string | null
  createdAt: string
}

const tokensUrl = (id: string) => `/api/users/${encodeURIComponent(id)}/mcp-tokens`

function tokenState(token: TokenRow, labels: { revoked: string; expired: string; active: string }): string {
  if (token.revokedAt) return labels.revoked
  if (token.expiresAt && new Date(token.expiresAt).getTime() <= Date.now()) return labels.expired
  return labels.active
}

/**
 * The account's MCP tokens (GET /api/users/[id]/mcp-tokens, open to users:read) and their revocation
 * (DELETE .../[tokenId]: users:revoke_sessions on another account, audited `mcp-token.delete`). Root's
 * tokens are Root's own: the route refuses them, and the refusal is shown.
 */
function McpTokensSection({ user, tokens, canRevoke }: {
  user: DirectoryRow
  tokens: UseQueryResult<TokenRow[], ApiError>
  canRevoke: boolean
}) {
  const { t, locale } = useI18n()
  const alerts = useAlertModal()
  const queryClient = useQueryClient()
  const base = tokensUrl(user.id)

  async function revoke(token: TokenRow) {
    const ok = await alerts.dangerConfirm(
      t('admin.revokeMcpTokenConfirm').replace('{token}', token.name).replace('{prefix}', token.tokenPrefix).replace('{user}', user.name),
      t('admin.revokeMcpToken'),
      { confirmLabel: t('admin.revoke') },
    )
    if (!ok) return
    try {
      await fetchOk(`${base}/${encodeURIComponent(token.id)}`, { method: 'DELETE' }, t('admin.couldNotRevokeToken'))
    } catch (err) {
      void alerts.alertError(toApiError(err, t('admin.couldNotRevokeToken')).message, t('admin.mcpToken'))
    }
    await queryClient.invalidateQueries({ queryKey: adminKeys.userTokens(user.id) })
  }

  if (!tokens.data) {
    const failure = tokens.error ? toApiError(tokens.error, t('admin.couldNotListMcpTokens')) : null
    if (!failure || tokens.isFetching) return <p className={consoleStyles.state} role="status">{t('admin.loadingTokens')}</p>
    if (failure.status === 403) {
      const permission = forbiddenPermission(failure)
      return permission ? <ForbiddenNotice permission={permission} /> : <p className={consoleStyles.state} role="alert">{failure.message}</p>
    }
    return (
      <div className={pageStyles.errorState}>
        <div className={pageStyles.error} role="alert">{failure.message}</div>
        <button type="button" className={pageStyles.actionButton} onClick={() => void tokens.refetch()}>{t('admin.retry')}</button>
      </div>
    )
  }
  if (tokens.data.length === 0) return <p className={consoleStyles.state}>{t('admin.noMcpTokens')}</p>
  return (
    <div className={styles.tableWrap}>
      <table className={pageStyles.table} aria-label={t('admin.mcpTokens')}>
        <thead>
          <tr>
            <th scope="col" className={pageStyles.th}>{t('admin.name')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.prefix')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.scopes')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.lastUsed')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.expires')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.state')}</th>
            {canRevoke && <th scope="col" className={pageStyles.th}>{t('admin.actions')}</th>}
          </tr>
        </thead>
        <tbody>
          {tokens.data.map((token) => (
            <tr key={token.id} className={pageStyles.tr}>
              <td className={pageStyles.td}>{token.name}</td>
              <td className={pageStyles.td}><code>{token.tokenPrefix}</code></td>
              <td className={pageStyles.td}>{token.scopes.join(', ')}</td>
              <td className={pageStyles.td}>{when(token.lastUsedAt, locale) ?? t('admin.never')}</td>
              <td className={pageStyles.td}>{token.expiresAt ? day(token.expiresAt, locale) : t('admin.never')}</td>
              <td className={pageStyles.td}>{tokenState(token, { revoked: t('admin.revoked'), expired: t('admin.expired'), active: t('admin.active') })}</td>
              {canRevoke && (
                <td className={pageStyles.td}>
                  <button
                    type="button"
                    className={`${pageStyles.actionButton} ${pageStyles.deleteButton}`}
                    aria-label={`${t('admin.revokeMcpToken')} ${token.name}`}
                    onClick={() => void revoke(token)}
                  >
                    {t('admin.revoke')}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The latest audit rows about the account: who, what and when; the details are the audit viewer's. */
function AuditRows({ userId, rows }: { userId: string; rows: AuditRowView[] }) {
  const { t, locale } = useI18n()
  if (rows.length === 0) return <p className={consoleStyles.state}>{t('admin.noAuditRowsForAccount')}</p>
  const who = (r: AuditRowView) => (r.actorId === userId ? t('admin.thisAccount') : r.actorEmail ?? (r.actorId ? t('admin.anotherAccount') : t('admin.theSystem')))
  const target = (r: AuditRowView) => (r.targetType === 'user' && r.targetId === userId ? t('admin.thisAccount') : r.targetType)
  return (
    <div className={styles.tableWrap}>
      <table className={pageStyles.table} aria-label={t('admin.recentAuditRows')}>
        <thead>
          <tr>
            <th scope="col" className={pageStyles.th}>{t('admin.when')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.action')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.by')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.on')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={pageStyles.tr}>
              <td className={pageStyles.td}><time dateTime={r.createdAt}>{when(r.createdAt, locale)}</time></td>
              <td className={pageStyles.td}><code>{r.action}</code></td>
              <td className={pageStyles.td}>
                {who(r)}
                {r.onBehalfOfUserId && <span className={styles.muted}> ({t('admin.whileActingAsAccount')})</span>}
              </td>
              <td className={pageStyles.td}>{target(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
