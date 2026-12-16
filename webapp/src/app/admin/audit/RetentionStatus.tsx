'use client'

import { History } from 'lucide-react'
import { GuardedLink } from '@/components/GuardedLink'
import { retentionOf, type RetentionView } from '../instance/AuditRetentionPanel'
import type { InstanceSettingsView } from '../instance/instanceView'
import { useInstanceSettings } from '../instance/useInstanceSettings'
import styles from './audit.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })

function retentionStatusOf(settings: InstanceSettingsView): { retention: RetentionView; canManage: boolean } | null {
  const retention = retentionOf(settings)
  return retention ? { retention, canManage: settings.canManageAuditRetention === true } : null
}

/**
 * One line on the audit viewer: how long rows are kept, and a change waiting its delay, from the
 * cached instance settings (administrators, governance switch on). Says nothing when they cannot be read:
 * the viewer works without it. Root, who changes it, gets the link to the Instance page.
 */
export function RetentionStatus() {
  const { t } = useI18n()
  const state = useInstanceSettings({ select: retentionStatusOf }).data ?? null
  if (!state) return null
  const { retention, canManage } = state
  const kept = (days: number | null) => days === null ? t('admin.keptForever') : t('admin.deletedAfterDays').replace('{days}', String(days))
  return (
    <p className={styles.retention} role="status">
      <History size={14} aria-hidden="true" className={styles.retentionIcon} />
      {t('admin.retentionStatus').replace('{retention}', kept(retention.days))}
      {retention.pending && ` ${t('admin.retentionPendingChange').replace('{date}', day(retention.pending.effectiveAt)).replace('{retention}', kept(retention.pending.days))}`}
      {canManage && <> <GuardedLink href="/admin/instance#retention" >{t('admin.changeAuditRetention')}</GuardedLink></>}
    </p>
  )
}
