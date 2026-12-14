'use client'

import { Modal } from '@/components/ui'
import { PERMISSIONS } from '@/lib/authz/permissions'
import { groupByArea } from '@/lib/authz/permissionAreas'
import { setRelations, type SetOption } from './permissionModel'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from './UserPermissions.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface SetPermissionsModalProps {
  /** The set or admin profile shown; null keeps the dialog closed. */
  set: SetOption | null
  /** Every set of the list, to say which ones this one contains, sits inside or equals. */
  all: readonly SetOption[]
  onClose: () => void
}

const names = (sets: readonly SetOption[]) => sets.map((s) => s.name).join(', ')

/**
 * One permission set's contents, by area, opened from the permission panel. Sets only grant, and an
 * account holds every permission of every set ticked, so the dialog also says how this set overlaps
 * the others: the ones it contains whole, the ones it sits inside, and the ones identical to it.
 *
 * Rendered from inside another dialog: Escape closes this one only (Modal's key handler would
 * otherwise bubble through the React tree to the dialog that opened it).
 */
export function SetPermissionsModal({ set, all, onClose }: SetPermissionsModalProps) {
  const { t } = useI18n()
  const relations = set ? setRelations(set, all) : null
  const groups = set ? groupByArea(set.permissions.map((permission) => ({ permission }))) : []
  const permissionDescription = (id: string) => t(`admin.permissionDescription.${id}` as never)
  const what = set?.kind === 'admin' ? t('admin.profile') : t('admin.set')
  const areaLabel = (area: { id: string; title: string }) => ({ administration: t('admin.areaAdministration'), platform: t('admin.areaPlatform'), self: t('admin.areaSelf'), projects: t('admin.areaProjects'), recon: t('admin.areaRecon'), agent: t('admin.areaAgent'), workspace: t('admin.areaWorkspace'), graph: t('admin.areaGraph'), triage: t('admin.areaTriage'), reports: t('admin.areaReports'), traffic: t('admin.areaTraffic'), plugins: t('admin.areaPlugins') }[area.id] ?? area.title)

  return (
    <div className={styles.portalHost} onKeyDown={(e) => { if (e.key === 'Escape') e.stopPropagation() }}>
      <Modal
        isOpen={set !== null}
        onClose={onClose}
        title={set ? `${set.name}: ${t('admin.permissionsCount').replace('{count}', String(set.permissions.length))}` : ''}
        size="large"
        footer={<button type="button" className="secondaryButton" onClick={onClose}>{t('admin.close')}</button>}
      >
        {set && relations && (
          <div className={styles.panel}>
            <div className={styles.setSummary}>
              {set.description && <p className={pageStyles.message}>{set.description}</p>}
              <div className={styles.tags}>
                <span className={styles.tag}>{set.builtin ? t('admin.builtIn') : t('admin.custom')}</span>
                {set.instanceDefault && <span className={styles.tag}>{t('admin.instanceDefault')}</span>}
              </div>
            </div>

            {(relations.same.length > 0 || relations.includes.length > 0 || relations.within.length > 0) && (
              <ul className={styles.relations} aria-label={t('admin.setOverlap')}>
                {relations.same.length > 0 && (
                  <li><strong>{t('admin.identicalTo')}</strong> {names(relations.same)}: {t('admin.tickingBothAddsNothing')}</li>
                )}
                {relations.includes.length > 0 && (
                  <li><strong>{t('admin.containsEverythingIn')}</strong> {names(relations.includes)}: {t('admin.tickingThoseWithThisAddsNothing').replace('{kind}', what)}.</li>
                )}
                {relations.within.length > 0 && (
                  <li><strong>{t('admin.fullyInside')}</strong> {names(relations.within)}: {t('admin.withOneTickedAddsNothing').replace('{kind}', what)}.</li>
                )}
              </ul>
            )}

            {set.permissions.length === 0 ? (
              <p className={pageStyles.hint}>
                {t('admin.emptySetGrantsNothing').replace('{kind}', what)}
              </p>
            ) : (
              <div className={styles.areas}>
                {groups.map(({ area, items }) => (
                  <section key={area.id} className={styles.area} aria-label={areaLabel(area)}>
                    <h4 className={styles.areaTitle}>{areaLabel(area)} <span className={styles.areaCount}>{items.length}</span></h4>
                    <ul className={styles.list}>
                      {items.map(({ permission }) => (
                        <li key={permission} className={styles.item}>
                          <span>
                            <code className={styles.permission}>{permission}</code>
                            {PERMISSIONS[permission].level === 'W+X' && <span className={`${styles.tag} ${styles.tagDanger}`}>{t('admin.exploitation')}</span>}
                            {PERMISSIONS[permission].crossTenant && <span className={`${styles.tag} ${styles.tagDanger}`}>{t('admin.platformTool')}</span>}
                          </span>
                          <span className={styles.description}>{permissionDescription(permission)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}

export default SetPermissionsModal
