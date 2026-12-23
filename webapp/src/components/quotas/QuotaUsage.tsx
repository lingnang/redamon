'use client'

import { useCallback, useEffect, useState } from 'react'
import { readApiError } from '@/lib/apiError'
import { failureText } from '@/components/settings/failureText'
import { ForbiddenNotice, forbiddenPermission } from '@/components/auth/ForbiddenNotice'
import { QUOTA_FIELD_SPECS, type QuotaField } from '@/app/admin/instance/quotaModel'
import { useI18n } from '@/i18n/I18nProvider'

type Source = { kind: 'user' | 'default' | 'off' | 'root' } | { kind: 'set'; setId: string; setName?: string }

export interface QuotaReportView {
  enforced: boolean
  quota: Record<QuotaField, number | null>
  sources: Record<QuotaField, Source>
  use: Partial<Record<QuotaField, number>>
}

type View =
  | { kind: 'loading' }
  | { kind: 'hidden' }
  | { kind: 'denied'; permission: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; report: QuotaReportView }

function fromWords(s: Source, own: boolean, labels: { setForYou: string; setForAccount: string; permissionSetLabel: string; instanceDefault: string }): string {
  switch (s.kind) {
    case 'user': return own ? labels.setForYou : labels.setForAccount
    case 'set': return `${labels.permissionSetLabel} ${s.setName ?? s.setId}`
    case 'default': return labels.instanceDefault
    default: return ''
  }
}

/**
 * One account's quota and use (step 6.8): My account shows the person's own (`own`), the admin user
 * detail another account's. Reads GET /api/users/[id]/quota; with RBAC_GOVERNANCE_ENABLED off that
 * route answers 404 and nothing is shown.
 */
export function QuotaUsage({ userId, own, classes = {} }: {
  userId: string
  own: boolean
  /** The host page's section and heading classes, so the section looks like its neighbours. */
  classes?: { section?: string; title?: string }
}) {
  const { t } = useI18n()
  const quotaSourceLabels = { setForYou: t('admin.quotaSetForYou'), setForAccount: t('admin.quotaSetForAccount'), permissionSetLabel: t('admin.permissionSet'), instanceDefault: t('admin.instanceDefault') }
  const [view, setView] = useState<View>({ kind: 'loading' })

  const load = useCallback(async () => {
    setView({ kind: 'loading' })
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}/quota`, { cache: 'no-store' })
      if (res.status === 404) {
        setView({ kind: 'hidden' })
        return
      }
      if (!res.ok) {
        const err = await readApiError(res, t('admin.quotaLoadFailed'))
        const permission = forbiddenPermission(err)
        setView(permission ? { kind: 'denied', permission } : { kind: 'error', message: err.message })
        return
      }
      const report = await res.json() as Partial<QuotaReportView> | null
      if (!report || typeof report.quota !== 'object' || typeof report.sources !== 'object' || !report.quota || !report.sources) {
        setView({ kind: 'error', message: `${t('admin.quotaLoadFailed')} (unexpected_answer)` })
        return
      }
      setView({ kind: 'ready', report: { enforced: report.enforced === true, quota: report.quota, sources: report.sources, use: report.use ?? {} } })
    } catch (err) {
      setView({ kind: 'error', message: failureText(t('admin.quotaLoadFailed'), err) })
    }
  }, [userId, t])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch in an effect: load() also serves Retry, so it starts from the loading state
  useEffect(() => { load() }, [load])

  if (view.kind === 'hidden') return null
  return (
    <section className={classes.section} aria-labelledby={`quota-${userId}-title`}>
      <h2 id={`quota-${userId}-title`} className={classes.title}>{t('admin.quota')}</h2>
      {view.kind === 'loading' && <p role="status">{t('admin.loadingQuota')}</p>}
      {view.kind === 'denied' && <ForbiddenNotice permission={view.permission} />}
      {view.kind === 'error' && (
        <div role="alert">
          {view.message}. <button type="button" className="textButton" onClick={load}>{t('admin.retry')}</button>
        </div>
      )}
      {view.kind === 'ready' && !view.report.enforced && (
        <p>{view.report.sources.maxProjects?.kind === 'root' ? t('admin.rootQuotaUnlimited') : t('admin.noQuotaApplies')}</p>
      )}
      {view.kind === 'ready' && view.report.enforced && (
        <table className="table">
          <thead>
            <tr><th scope="col">{t('admin.limit')}</th><th scope="col">{t('admin.value')}</th><th scope="col">{t('admin.inUse')}</th><th scope="col">{t('admin.from')}</th></tr>
          </thead>
          <tbody>
            {QUOTA_FIELD_SPECS.map((spec) => {
              const limit = view.report.quota[spec.field]
              const used = view.report.use[spec.field]
              return (
                <tr key={spec.field}>
                  <th scope="row">{({ maxProjects: t('admin.quotaProjectsOwned'), maxConcurrentScans: t('admin.quotaScansAtOnce'), maxConcurrentAgentRuns: t('admin.quotaAgentRunsAtOnce'), maxMcpTokens: t('admin.quotaMcpTokens'), maxMcpTokenExpiryDays: t('admin.quotaMcpTokenLifetime'), llmDailyCalls: t('admin.quotaModelCallsPerDay') } as Record<QuotaField, string>)[spec.field]}</th>
                  <td>{limit === null ? t('admin.unlimited') : `${limit} ${({ projects: t('admin.projectsUnit'), scans: t('admin.scansUnit'), runs: t('admin.runsUnit'), tokens: t('admin.tokensUnit'), days: t('admin.daysUnit'), calls: t('admin.callsUnit') } as Record<string, string>)[spec.unit] ?? spec.unit}`}</td>
                  <td>{used === undefined ? t('admin.countedWhenStarts') : String(used)}</td>
                  <td>{fromWords(view.report.sources[spec.field], own, quotaSourceLabels)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
