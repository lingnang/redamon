'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import { Drawer } from '@/components/ui'
import { useRbacFlags } from '@/hooks/useCan'
import { errorMessage, fetchJson, readApiError, toApiError, type ApiError } from '@/lib/apiError'
import type { PluginDetail } from '@/lib/plugins/pageModel'
import { downloadPluginExport } from './exportDownload'
import { PluginAccessRulesSection } from './PluginAccessRulesSection'
import styles from './plugins.module.css'

const LOG_LINES = 200

interface PluginDetailsDrawerProps {
  pluginId: string
  isOpen: boolean
  onClose: () => void
  onRollback: (pluginId: string, toVersion: string) => void
  busy?: boolean
}

// The codes of a runner that could not give the log; anything else (a refusal, a webapp
// failure) is not the runner's fault and is not framed as one.
const RUNNER_DOWN = new Set(['runner_unavailable', 'runner_misconfigured', 'runner_error'])

async function readLogs(pluginId: string, fallback: string): Promise<{ lines: string[] } | { unavailable: ApiError }> {
  let res: Response
  try {
    res = await fetch(`/api/plugins/${pluginId}/logs?lines=${LOG_LINES}`, { cache: 'no-store' })
  } catch (e) {
    return { unavailable: toApiError(e, fallback) }
  }
  if (!res.ok) return { unavailable: await readApiError(res, fallback) }
  const body = (await res.json().catch(() => null)) as { lines?: unknown } | null
  return { lines: Array.isArray(body?.lines) ? (body.lines as string[]) : [] }
}

const n = (x: number) => x.toLocaleString(undefined)
const mb = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`

/**
 * The admin's view of one plugin (README.PLUGIN_SDK.md §12): what failed last, what is on disk,
 * what it was granted, who may use it (with RBAC_GOVERNANCE_ENABLED on), how much it stores,
 * whether a rollback is possible, an export, and the last lines of its log from the runner's ring
 * buffer.
 */
export function PluginDetailsDrawer({ pluginId, isOpen, onClose, onRollback, busy = false }: PluginDetailsDrawerProps) {
  const { t } = useI18n()
  const detail = useQuery<PluginDetail>({
    queryKey: ['plugins', 'detail', pluginId],
    queryFn: () => fetchJson<PluginDetail>(`/api/plugins/${pluginId}`, { cache: 'no-store' }, t('plugins.detailsLoadFailed')),
    enabled: isOpen,
  })
  const logs = useQuery<{ lines: string[] } | { unavailable: ApiError }>({
    queryKey: ['plugins', 'logs', pluginId],
    queryFn: () => readLogs(pluginId, t('plugins.logReadFailed')),
    enabled: isOpen,
  })
  const allowlists = useRbacFlags()?.governance === true
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const exportData = async () => {
    setExporting(true)
    setExportError(null)
    try {
      await downloadPluginExport(pluginId)
    } catch (e) {
      setExportError(errorMessage(e, t('plugins.exportDownloadFailed')))
    } finally {
      setExporting(false)
    }
  }

  const d = detail.data
  const admin = d?.admin
  const installed = d?.plugin.installed
  const rollback = admin?.rollback
  return (
    <Drawer isOpen={isOpen} onClose={onClose} position="right" mode="overlay" width="560px" title={t('plugins.detailsTitle').replace('{name}', d?.plugin.displayName ?? pluginId)}>
      {detail.isLoading && <div className="skeleton skeletonCard" />}
      {detail.isError && (
        <div className={styles.error} role="alert">
          {errorMessage(detail.error, t('plugins.detailsLoadFailed'))}
        </div>
      )}
      {admin && (
        <div className={styles.meta}>
          {admin.lastError && (
            <section>
              <h4>{t('plugins.lastError')}</h4>
              <div className={styles.error}>{admin.lastError}</div>
            </section>
          )}
          <section data-testid="plugin-versions">
            <h4>{t('plugins.versionsOnDisk')}</h4>
            {admin.versionsOnDisk.length === 0 ? (
              <p className={styles.notice}>{t('plugins.noCodeOnVolume')}</p>
            ) : (
              <ul>
                {admin.versionsOnDisk.map((v) => (
                  <li key={v}>
                    {v}
                    {v === installed?.version ? ` (${t('plugins.activeVersion')})` : v === installed?.previousVersion ? ` (${t('plugins.previousVersion')})` : ''}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h4>{t('plugins.grantedPermissions')}</h4>
            {admin.grantedPermissions.length === 0 ? (
              <p className={styles.notice}>{t('plugins.none')}</p>
            ) : (
              <div className={styles.permissions}>
                {admin.grantedPermissions.map((p) => (
                  <span key={p.id} className="chip chipSecondary" title={p.consent}>
                    {p.title}
                  </span>
                ))}
              </div>
            )}
          </section>
          {allowlists && <PluginAccessRulesSection pluginId={pluginId} displayName={d?.plugin.displayName ?? pluginId} />}
          <section data-testid="plugin-data">
            <h4>{t('plugins.data')}</h4>
            <p>
              {t('plugins.dataRows').replace('{used}', n(admin.data.rows)).replace('{maximum}', n(admin.data.maxRows))} · {mb(admin.data.bytes)} / {mb(admin.data.maxBytes)}
            </p>
          </section>
          <section data-testid="plugin-overrides">
            <h4>{t('plugins.approvedSkillVersions')}</h4>
            <p>
              {admin.activeVersions === 0
                ? t('plugins.none')
                : admin.dormantVersions > 0
                  ? t('plugins.dormantVersions').replace('{count}', String(admin.dormantVersions)).replace('{state}', d?.plugin.state.replace('_', ' ') ?? '')
                  : `${admin.activeVersions} ${t('plugins.applied')}`}
            </p>
          </section>
          {admin.userSkillProposals && (admin.userSkillProposals.waiting > 0 || admin.userSkillProposals.saved > 0) && (
            <section data-testid="plugin-user-skill-proposals">
              <h4>{t('plugins.userSkillProposals')}</h4>
              <p>
                {t('plugins.proposalsSummary').replace('{waiting}', String(admin.userSkillProposals.waiting)).replace('{saved}', String(admin.userSkillProposals.saved))}
              </p>
            </section>
          )}
          <section>
            <h4>{t('plugins.rollback')}</h4>
            {rollback?.possible && installed?.previousVersion ? (
              <>
                {rollback.migrates && (
                  <p className={styles.notice}>{t('plugins.downMigrationNote')}</p>
                )}
                <button
                  type="button"
                  className="secondaryButton"
                  disabled={busy}
                  onClick={() => onRollback(pluginId, installed.previousVersion!)}
                >
                  {t('plugins.rollbackTo').replace('{version}', installed.previousVersion)}
                </button>
              </>
            ) : rollback && !rollback.possible ? (
              <p className={styles.notice}>
                {rollback.reason === 'no_down_migration'
                  ? t('plugins.rollbackNoDownMigration').replace('{version}', installed?.version ?? '').replace('{missing}', rollback.missing?.length ? ` (${rollback.missing.join(', ')})` : '')
                  : rollback.reason === 'platform_incompatible'
                    ? t('plugins.rollbackPlatformIncompatible').replace('{version}', installed?.previousVersion ?? '').replace('{platform}', rollback.platform ?? t('plugins.platformRange'))
                    : 'No previous version on disk to roll back to.'}
              </p>
            ) : null}
          </section>
          <section>
            <button type="button" className="secondaryButton" onClick={() => void exportData()} disabled={exporting}>
              Export data
            </button>
            {exportError && (
              <p className={styles.error} role="alert">
                {exportError}
              </p>
            )}
            <p className={styles.notice}>{t('plugins.ownSkillTextExcluded')}</p>
          </section>
        </div>
      )}
      <section className={styles.meta}>
        <div className={styles.titleRow}>
          <h4>{t('plugins.logLastLines').replace('{count}', String(LOG_LINES))}</h4>
          <button type="button" className="iconButton" onClick={() => logs.refetch()} title={t('plugins.refreshLog')} aria-label={t('plugins.refreshLog')}>
            <RefreshCw size={14} />
          </button>
        </div>
        {logs.data && 'unavailable' in logs.data ? (
          <p className={styles.notice} data-testid="plugin-log-unavailable">
            {RUNNER_DOWN.has(logs.data.unavailable.code ?? '')
              ? t('plugins.runnerLogUnavailable').replace('{message}', logs.data.unavailable.message)
              : logs.data.unavailable.message}
          </p>
        ) : logs.data && logs.data.lines.length === 0 ? (
          <p className={styles.notice}>{t('plugins.nothingLogged')}</p>
        ) : (
          <pre data-testid="plugin-log" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 'var(--text-xs)' }}>
            {logs.data && 'lines' in logs.data ? logs.data.lines.join('\n') : ''}
          </pre>
        )}
      </section>
    </Drawer>
  )
}
