'use client'

import { useEffect, useState } from 'react'
import { List, Loader2, Pencil, RotateCw, Square, Trash2 } from 'lucide-react'
import { Toggle } from '@/components/ui'
import { CredentialShortcut } from '@/components/settings/CredentialShortcut'
import { useCredentialKeys } from '@/hooks/useCredentialKeys'
import { cveIndexHint, isRunning, jobLabel, lastRefreshedOf, relTime, type ResourceView } from '@/lib/tradecraft/client'
import { useEnabledImpactConfirm } from './EnabledImpactAlert'
import { IngestionReport } from './IngestionReport'
import { MapView } from './MapView'
import css from './tradecraft.module.css'
import { useI18n } from '@/i18n/I18nProvider'

export const STALE_TEXT = 'Ingested with older settings'
export const LEGACY_TEXT = 'Ingested before 2.0: refresh for headings, descriptions and search inside pages'
export const CVE_REFRESH_TEXT = 'Refresh to index this archive'
// Where a token goes is in the text itself, not only in the tooltip: a keyboard or touch user never sees a title.
export const CVE_TOKEN_TEXT =
  'Add a GitHub token to index this archive: save the GitHub Access Token below, or set the GitHub token override in Edit > Access, then refresh'
export const CVE_INDEX_WHY = 'An index lets search and Library now find the CVEs this archive holds; without one, a CVE is read only by its id.'
const CVE_HINT_TEXT = { refresh: CVE_REFRESH_TEXT, token: CVE_TOKEN_TEXT } as const

/** The GitHub Access Token field a CVE archive needs. Its own component, so only a card that
 *  asks for the token reads the saved keys. */
function CveTokenField({ userId }: { userId: string }) {
  const keys = useCredentialKeys(userId)
  return (
    <div className={css.cardTokenField} data-testid="tc-cve-token-field">
      <CredentialShortcut settingsKey="githubAccessToken" keys={keys} optional compact />
    </div>
  )
}

export interface ResourceCardProps {
  /** The account: the Enabled alert reads its projects. */
  userId: string
  resource: ResourceView
  /** A Refresh or a Cancel this card sent and the server has not answered yet. */
  busy?: boolean
  onRefresh: (r: ResourceView) => void
  onCancel: (r: ResourceView) => void
  onEdit: (r: ResourceView) => void
  onDelete: (r: ResourceView) => void
  onToggleEnabled: (r: ResourceView, next: boolean) => void
}

/**
 * One 2.0 resource: its state, its job's stage, Refresh, which becomes Cancel while a job runs
 * (§4.7), the Map view (§6.10) and the full ingestion report (§3.3).
 */
export function ResourceCard({ userId, resource: r, busy = false, onRefresh, onCancel, onEdit, onDelete, onToggleEnabled }: ResourceCardProps) {
  const { t, locale } = useI18n()
  const [mapOpen, setMapOpen] = useState(false)
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock is read after mount, never during render.
    setNow(Date.now())
  }, [])
  const running = isRunning(r.job)
  const confirmEnabled = useEnabledImpactConfirm(userId)
  const refreshedAt = lastRefreshedOf(r)
  const report = r.report
  const cveHint = cveIndexHint(r)
  return (
    <div className={`${css.card} ${r.enabled ? '' : css.cardDisabled}`} data-testid={`tc-card-${r.id}`}>
      <div className={css.cardHead}>
        <span className={css.cardName}>{r.name}</span>
        <span className={css.badge}>{r.storageMode === 'stored' ? t('settings.resourceStored') : t('settings.resourceLive')}</span>
        <span className={css.badge}>{r.forcedType || r.resourceType}</span>
        {r.stale && (
          <span className={`${css.badge} ${css.badgeWarn}`}>
            {t('settings.resourceStale')}
            {!running && (
              <button type="button" className={css.linkButton} onClick={() => onRefresh(r)} disabled={busy}>{t('settings.refresh')}</button>
            )}
          </span>
        )}
        {r.mapVersion === 2 && <span className={`${css.badge} ${css.badgeInfo}`}>{t('settings.resourceLegacy')}</span>}
        {cveHint && (
          <span className={`${css.badge} ${css.badgeInfo}`} title={t('settings.resourceCveIndexWhy')} data-testid="tc-cve-index-hint">
            {t(cveHint === 'refresh' ? 'settings.resourceRefreshCve' : 'settings.resourceAddGithubToken')}
          </span>
        )}
        <div className={css.cardActions}>
          <Toggle
            checked={r.enabled} size="small" aria-label={t('settings.enabledResource').replace('{name}', r.name)}
            onChange={async next => { if (await confirmEnabled(r, next)) onToggleEnabled(r, next) }}
          />
          {running ? (
            <button type="button" className="secondaryButton" onClick={() => onCancel(r)} disabled={busy || r.job?.cancelRequested}>
              <Square size={12} /> {t('settings.cancel')}
            </button>
          ) : (
            <button type="button" className="secondaryButton" onClick={() => onRefresh(r)} disabled={busy}>
              {busy ? <Loader2 size={12} className={css.spin} /> : <RotateCw size={12} />} {t('settings.refresh')}
            </button>
          )}
          <button type="button" className="secondaryButton" onClick={() => setMapOpen(true)} aria-label={t('settings.mapOf').replace('{name}', r.name)}>
            <List size={12} /> {t('settings.map')}
          </button>
          <button type="button" className="iconButton" onClick={() => onEdit(r)} aria-label={t('settings.editResource').replace('{name}', r.name)} disabled={running}>
            <Pencil size={14} />
          </button>
          <button type="button" className="iconButton" onClick={() => onDelete(r)} aria-label={t('settings.deleteResource').replace('{name}', r.name)}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <span className={css.cardUrl}>{r.url}</span>
      {cveHint === 'token' && <CveTokenField userId={userId} />}
      {r.job && running && (
        <div className={css.stage} role="status">
          <Loader2 size={12} className={css.spin} /> {jobLabel(r.job)}
        </div>
      )}
      {r.job && (r.job.status === 'failed' || r.job.status === 'cancelled') && (
        <div className={css.failure} role="status">{jobLabel(r.job)}</div>
      )}
      <div className={css.meta}>
        <span>{now === null ? t('settings.lastRefreshed').replace('{time}', '—') : t('settings.lastRefreshed').replace('{time}', relTime(refreshedAt, now, locale))}</span>
        <span>{r.entryCount} {t(r.entryCount === 1 ? 'settings.entry' : 'settings.entries')}</span>
      </div>
      {report && <IngestionReport report={report} testId="tc-report" short />}
      {mapOpen && <MapView userId={userId} resource={r} onClose={() => setMapOpen(false)} />}
    </div>
  )
}
