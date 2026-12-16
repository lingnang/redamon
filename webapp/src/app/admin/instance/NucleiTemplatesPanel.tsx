'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAlertModal, useToast } from '@/components/ui'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { readApiError } from '@/lib/apiError'
import { failureText } from '@/components/settings/failureText'
import { Panel } from './Panel'
import styles from './instance.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface Template {
  id: string
  name: string
  severity: string
  path: string
  ownership: 'own' | 'instance' | 'other'
  owner?: string | null
}

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'denied'; permission: string }
  | { kind: 'ready'; templates: Template[] }

const TEMPLATES_URL = '/api/nuclei-templates'
const MANAGE_ALL = 'platform:nuclei_templates'

function ownerText(template: Template, labels: { instance: string; you: string; deleted: string }): string {
  if (template.ownership === 'instance') return labels.instance
  if (template.ownership === 'own') return labels.you
  return template.owner ?? labels.deleted
}

/**
 * The custom Nuclei templates (step 1.12, HD-08) for whoever manages every one
 * (platform:nuclei_templates): the instance templates every project may select, and each account's
 * own. A template becomes an instance template (PATCH, promote) or is deleted (DELETE); both are
 * the templates route's, which checks the permission and audits each change. Uploading stays in a
 * project's Nuclei settings.
 */
export function NucleiTemplatesPanel() {
  const { t } = useI18n()
  const ownerLabels = { instance: t('admin.instance'), you: t('admin.you'), deleted: t('admin.deletedAccountNoEmail') }
  const toast = useToast()
  const alerts = useAlertModal()
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [busy, setBusy] = useState<string | null>(null)

  const adopt = useCallback((body: { templates?: Template[]; canManageAll?: boolean }) => {
    setView(body.canManageAll === true
      ? { kind: 'ready', templates: body.templates ?? [] }
      : { kind: 'denied', permission: MANAGE_ALL })
  }, [])

  const load = useCallback(async () => {
    setView({ kind: 'loading' })
    try {
      const res = await fetch(TEMPLATES_URL, { cache: 'no-store' })
      if (!res.ok) throw await readApiError(res, t('admin.couldNotLoadNucleiTemplates'))
      adopt(await res.json())
    } catch (err) {
      setView({ kind: 'error', message: failureText(t('admin.couldNotLoadNucleiTemplates'), err) })
    }
  }, [adopt, t])

  useEffect(() => { load() }, [load])

  const act = useCallback(async (template: Template, action: 'promote' | 'delete') => {
    const ok = action === 'promote'
      ? await alerts.confirm(
        t('admin.promoteNucleiTemplateConfirm').replace('{path}', template.path).replace('{owner}', ownerText(template, ownerLabels)),
        t('admin.promoteNucleiTemplate'),
        { confirmLabel: t('admin.promoteNucleiTemplate') },
      )
      : await alerts.dangerConfirm(
        t('admin.deleteNucleiTemplateConfirm').replace('{path}', template.path),
        t('admin.deleteThisTemplate'),
        { confirmLabel: t('admin.delete') },
      )
    if (!ok) return
    setBusy(template.path)
    try {
      const res = action === 'promote'
        ? await fetch(TEMPLATES_URL, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: template.path, promote: true }) })
        : await fetch(`${TEMPLATES_URL}?path=${encodeURIComponent(template.path)}`, { method: 'DELETE' })
      const failure = action === 'promote' ? t('admin.nucleiTemplatePromoteFailed') : t('admin.nucleiTemplateDeleteFailed')
      if (!res.ok) {
        const err = await readApiError(res, failure)
        const permission = forbiddenPermission(err)
        await alerts.alertError(permission ? t('admin.nucleiTemplatePermissionRequired').replace('{failure}', failure).replace('{permission}', permission) : err.message)
        return
      }
      adopt(await res.json())
      toast.success(action === 'promote' ? t('admin.nucleiTemplatePromoted') : t('admin.nucleiTemplateDeleted'))
    } catch (err) {
      await alerts.alertError(failureText(action === 'promote' ? t('admin.nucleiTemplatePromoteFailed') : t('admin.nucleiTemplateDeleteFailed'), err))
    } finally {
      setBusy(null)
    }
  }, [alerts, toast, adopt, t, ownerLabels])

  const lead = t('admin.nucleiTemplatesLead')
  let body
  if (view.kind === 'loading') body = <p className={styles.state} role="status">{t('admin.loadingNucleiTemplates')}</p>
  else if (view.kind === 'denied') body = <ForbiddenNotice permission={view.permission} />
  else if (view.kind === 'error') {
    body = (
      <div className={styles.error} role="alert">
        {view.message}.{' '}
        <button type="button" className="textButton" onClick={load}>{t('admin.retry')}</button>
      </div>
    )
  } else if (view.templates.length === 0) {
    body = <p className={styles.note}>{t('admin.noCustomNucleiTemplates')}</p>
  } else {
    body = (
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className={styles.note}>{t('admin.nucleiTemplateCount').replace('{count}', String(view.templates.length))}</caption>
          <thead>
            <tr><th scope="col">{t('admin.template')}</th><th scope="col">{t('admin.severity')}</th><th scope="col">{t('admin.owner')}</th><th scope="col">{t('admin.actions')}</th></tr>
          </thead>
          <tbody>
            {view.templates.map((template) => (
              <tr key={template.path}>
                <td><code>{template.path}</code>{template.name && <><br /><span className={styles.hint}>{template.name}</span></>}</td>
                <td><span className={styles.badge}>{template.severity}</span></td>
                <td>{ownerText(template, ownerLabels)}</td>
                <td>
                  <div className={styles.actions}>
                    {template.ownership !== 'instance' && (
                      <button
                        type="button"
                        className="secondaryButton"
                        disabled={busy !== null}
                        aria-label={t('admin.promoteNucleiTemplateNamed').replace('{path}', template.path)}
                        onClick={() => act(template, 'promote')}
                      >
                        {t('admin.promoteNucleiTemplate')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondaryButton"
                      disabled={busy !== null}
                      aria-label={`${t('admin.delete')} ${template.path}`}
                      onClick={() => act(template, 'delete')}
                    >
                      {t('admin.delete')}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return <Panel id="nuclei" title={t('admin.nucleiTemplates')} lead={lead}>{body}</Panel>
}
