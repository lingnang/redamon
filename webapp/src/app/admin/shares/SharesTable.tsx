'use client'

import Link from 'next/link'
import type { AdminShareRow } from '@/lib/authz/adminShares'
import { ForcedAction } from '../projects/ForcedAction'
import { shareLevelLabel, whenLabel } from './shareWords'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from '../projects/overview.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface SharesTableProps {
  shares: AdminShareRow[]
  /** The confirmed Root's force-revoke (the server says whether it is offered). */
  canRevoke: boolean
  /** Links to the account pages (the Users section is open to the viewer). */
  linkUsers: boolean
  /** Hidden inside one project's row, where the project is already named. */
  showProject?: boolean
  caption: string
  onRevoked: (share: AdminShareRow, socketsClosed: boolean) => void
}

function Person({ person, link }: { person: { id: string; name: string; email: string }; link: boolean }) {
  return (
    <span className={pageStyles.cellStack}>
      {link ? <Link href={`/admin/users/${encodeURIComponent(person.id)}`} className={styles.nameLink}>{person.name}</Link> : <span>{person.name}</span>}
      <span className={pageStyles.email}>{person.email}</span>
    </span>
  )
}

/**
 * The shares as a table (step 6.4; GV-05): project, owner, the person it is shared with, level and
 * toggles, expiry, when it was granted, and Root's Revoke. Used by the Shares page and by a project's
 * row on the Projects page.
 */
export function SharesTable({ shares, canRevoke, linkUsers, showProject = true, caption, onRevoked }: SharesTableProps) {
  const { t } = useI18n()
  const collaboratorStatus = (status: string) => status === 'active' ? t('admin.active')
    : status === 'invited' ? t('admin.invited')
      : status === 'disabled' ? t('admin.disabled') : status
  return (
    <div className={styles.tableWrap}>
      <table className={pageStyles.table} aria-label={caption}>
        <thead>
          <tr>
            {showProject && <th scope="col" className={pageStyles.th}>{t('admin.project')}</th>}
            {showProject && <th scope="col" className={pageStyles.th}>{t('admin.owner')}</th>}
            <th scope="col" className={pageStyles.th}>{t('admin.sharedWith')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.level')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.expires')}</th>
            <th scope="col" className={pageStyles.th}>{t('admin.sharedOn')}</th>
            {canRevoke && <th scope="col" className={pageStyles.th}>{t('admin.actions')}</th>}
          </tr>
        </thead>
        <tbody>
          {shares.map((s) => (
            <tr key={`${s.project.id}:${s.collaborator.id}`} className={pageStyles.tr}>
              {showProject && <td className={pageStyles.td}>{s.project.name}</td>}
              {showProject && <td className={pageStyles.td}><Person person={s.owner} link={linkUsers} /></td>}
              <td className={pageStyles.td}>
                <Person person={s.collaborator} link={linkUsers} />
                {s.collaborator.status !== 'active' && <span className={styles.muted}> ({collaboratorStatus(s.collaborator.status)})</span>}
              </td>
              <td className={pageStyles.td}>{shareLevelLabel(s.access, s.toggles, { read: t('admin.read'), readWrite: t('admin.readWrite'), rawData: t('admin.rawData'), runScans: t('admin.runScans'), useAgent: t('admin.useAgent'), exploitationShells: t('admin.exploitationShells'), manage: t('admin.manageCoOwner'), unknownLevel: t('admin.unknownAccessLevel').replace('{access}', '{access}') })}</td>
              <td className={pageStyles.td}>
                {s.expiresAt ? <time dateTime={s.expiresAt}>{whenLabel(s.expiresAt, t('admin.never'))}</time> : t('admin.never')}
                {s.expired && <span className={pageStyles.badgeWarn}> {t('admin.expired')}</span>}
              </td>
              <td className={pageStyles.td}><time dateTime={s.createdAt}>{whenLabel(s.createdAt, '')}</time></td>
              {canRevoke && (
                <td className={pageStyles.td}>
                  <ForcedAction
                    label={t('admin.revoke')}
                    ariaLabel={`${t('admin.revoke')} ${s.collaborator.name} ${t('admin.shareOf')} ${s.project.name}`}
                    confirmTitle={t('admin.revokeThisShare')}
                    confirmMessage={t('admin.revokeShareConfirm').replace('{person}', s.collaborator.name).replace('{email}', s.collaborator.email).replace('{project}', s.project.name).replace('{owner}', s.owner.name)}
                    stepUpMessage={t('admin.revokeShareStepUp')}
                    confirmLabel={t('admin.revokeShare')}
                    url={`/api/admin/shares/${encodeURIComponent(s.project.id)}/${encodeURIComponent(s.collaborator.id)}`}
                    failure={t('admin.revokeShareFailed')}
                    onDone={(answer) => onRevoked(s, answer.socketsClosed !== false)}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
