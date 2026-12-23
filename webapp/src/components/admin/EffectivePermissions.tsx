'use client'

import { useId, useState } from 'react'
import { PERMISSIONS, type PermissionId } from '@/lib/authz/permissions'
import { groupByArea } from '@/lib/authz/permissionAreas'
import { reasonText, type ExplanationView } from './permissionModel'
import styles from './UserPermissions.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface EffectivePermissionsProps {
  /** Every permission with its reasons (`explain` of GET /api/users/[id]/permissions). */
  explain: readonly ExplanationView[]
  /** The line shown when nothing is held. */
  emptyText?: string
  /**
   * A preview against what is saved: the permissions a change adds are tagged, and the ones it takes
   * away stay listed (tagged) even while the permissions not held are hidden.
   */
  changes?: { gained: ReadonlySet<PermissionId>; lost: ReadonlySet<PermissionId> }
}

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * What an account holds now, by area, each permission with its "because" lines (PE-16, UI-12):
 * the set, override, legacy grant or Root standing that gives it, and an override's expiry and
 * reason. "{t('admin.showPermissionsNotHeld')}" adds the others with why not (no set in force holds it,
 * a deny, an instance switch, the account's status).
 */
export function EffectivePermissions({ explain, emptyText, changes }: EffectivePermissionsProps) {
  const { t, locale } = useI18n()
  const areaLabel = (id: string, fallback: string) => ({
    administration: t('admin.areaAdministration'), platform: t('admin.areaPlatform'), self: t('admin.areaSelf'),
    projects: t('admin.areaProjects'), recon: t('admin.areaRecon'), agent: t('admin.areaAgent'),
    workspace: t('admin.areaWorkspace'), graph: t('admin.areaGraph'), triage: t('admin.areaTriage'),
    reports: t('admin.areaReports'), traffic: t('admin.areaTraffic'), plugins: t('admin.areaPlugins'),
  }[id] ?? fallback)
  const reasonLabels: Record<string, string> = {
    assigned: t('admin.assigned'), instanceDefaultNoSet: t('admin.instanceDefaultNoSet'), defaultNoSet: t('admin.defaultNoSet'), allAssignedSetsGone: t('admin.allAssignedSetsGone'), until: t('admin.until'),
    adminProfile: t('admin.adminProfile'), set: t('admin.set'), reasonRoot: t('admin.reasonRoot'), reasonRootUnconfirmedGrant: t('admin.reasonRootUnconfirmedGrant'),
    reasonRootUnconfirmedDeny: t('admin.reasonRootUnconfirmedDeny'), reasonGrantedBySet: t('admin.reasonGrantedBySet'), reasonLegacyGrant: t('admin.reasonLegacyGrant'),
    reasonPhase1Admin: t('admin.reasonPhase1Admin'), reasonOverrideGranted: t('admin.reasonOverrideGranted'), reasonOverrideDenied: t('admin.reasonOverrideDenied'),
    reasonInstanceDisabled: t('admin.reasonInstanceDisabled'), MCP_SERVER_ENABLED: t('admin.reasonMcpDisabled'), AGENT_IN_THE_LOOP_ENABLED: t('admin.reasonAgentLoopDisabled'),
    reasonInactive: t('admin.reasonInactive'), reasonNoSetHolds: t('admin.reasonNoSetHolds'), reasonNoSetHoldsSimple: t('admin.reasonNoSetHoldsSimple'),
  }
  const permissionDescription = (id: string) => t(`admin.permissionDescription.${id}` as never)
  const toggleId = useId()
  const [showAll, setShowAll] = useState(false)
  const held = explain.filter((e) => e.held)
  const shown = showAll ? explain : explain.filter((e) => e.held || changes?.lost.has(e.permission))
  const groups = groupByArea(shown)

  return (
    <div className={styles.section}>
      <label className={styles.choice} htmlFor={toggleId}>
        <input id={toggleId} type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
        {t('admin.showPermissionsNotHeld')}
      </label>
      {held.length === 0 && <p className={styles.description} role="status">{emptyText ?? t('admin.accountHoldsNoPermission')}</p>}
      <div className={styles.scroll}>
        {groups.map(({ area, items }) => (
          <section key={area.id} className={styles.area} aria-label={area.title}>
            <h4 className={styles.areaTitle}>{areaLabel(area.id, area.title)}</h4>
            <ul className={styles.list}>
              {items.map((e) => (
                <li
                  key={e.permission}
                  className={`${styles.item}${changes?.gained.has(e.permission) ? ` ${styles.itemGained}` : ''}${changes?.lost.has(e.permission) ? ` ${styles.itemLost}` : ''}`}
                  aria-label={`${e.permission} ${e.held ? t('admin.held') : t('admin.notHeld')}`}
                >
                  <span>
                    <code className={styles.permission}>{e.permission}</code>
                    {changes?.gained.has(e.permission) && <span className={`${styles.tag} ${styles.tagGained}`}>{t('admin.added')}</span>}
                    {changes?.lost.has(e.permission) && <span className={`${styles.tag} ${styles.tagLost}`}>{t('admin.removed')}</span>}
                    {!e.held && !changes?.lost.has(e.permission) && <span className={styles.tag}>{t('admin.notHeld')}</span>}
                  </span>
                  <span className={styles.description}>{permissionDescription(e.permission)}</span>
                  {e.reasons.length > 0 && (
                    <ul className={styles.because}>
                      {e.reasons.map((r, i) => (
                        <li key={i} className={r.effect === 'deny' ? styles.deny : undefined}>
                          {e.held ? `${t('admin.because')} ${reasonText(r, reasonLabels, locale)}` : capitalized(reasonText(r, reasonLabels))}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

export default EffectivePermissions
