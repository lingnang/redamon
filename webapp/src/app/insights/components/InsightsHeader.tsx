'use client'

import Link from 'next/link'
import { Boxes, ExternalLink, Globe, KeyRound, Layers, RefreshCw, Server, Shield } from 'lucide-react'
import { WikiInfoButton } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { priorityBoardHref } from '@/app/graph/deepLinks'
import type { InsightsSummary } from '@/lib/insights/types'
import { ago, Select, type SelectOption } from '../ui/primitives'
import { cx } from '../ui/cx'

export type ProjectMode = 'domain' | 'batch' | 'ip'

export const MODE_LABEL: Record<ProjectMode, string> = { domain: 'Single domain', batch: 'Domain batch', ip: 'IP targets' }
const modeLabel = (mode: ProjectMode, t: (key: import('@/i18n/messages').MessageKey) => string) =>
  t(({ domain: 'insights.singleDomain', batch: 'insights.domainBatch', ip: 'insights.ipTargets' } as const)[mode])
export const MODE_ICON = { domain: Globe, batch: Boxes, ip: Server } as const

export function modeOf(p: { ipMode?: boolean | null; domainBatchMode?: boolean | null }): ProjectMode {
  return p.ipMode ? 'ip' : p.domainBatchMode ? 'batch' : 'domain'
}

/** The run chip: the latest published run, its score model and how it ended (plan §3 states). */
export function RunChip({ s }: { s: InsightsSummary | undefined }) {
  const { t } = useI18n()
  if (!s) return null
  if (s.liveRun) {
    return <span className={cx('ins-run', 'live')}><span className={cx('dot')} />{t('insights.triageRunning').replace('{phase}', s.liveRun.phase ?? s.liveRun.status)}</span>
  }
  if (s.triaged === null) return <span className={cx('ins-run', 'none')}><span className={cx('dot')} />{t('insights.triageUnknown')}</span>
  if (!s.triaged) return <span className={cx('ins-run', 'none')}><span className={cx('dot')} />{t('insights.noTriageRun')}</span>
  const r = s.run
  // Triaged rows without a TriageRun row: an imported project, or runs trimmed by retention.
  if (!r) return <span className={cx('ins-run')}><span className={cx('dot')} />{t('insights.triagedNoRunRecord')}</span>
  const partial = r.status === 'completed_partial'
  return (
    <span className={cx('ins-run', partial && 'partial')} title={`Triage run ${r.id} · ${r.status}`}>
      <span className={cx('dot')} />{t('insights.triageRun').replace('{ago}', ago(r.finishedAt ?? r.startedAt))}{partial ? ` · ${t('insights.partial')}` : ''}
      {r.scoreModelVersion ? ` · ${t('insights.scoreModel').replace('{version}', r.scoreModelVersion)}` : ''}
    </span>
  )
}

export function InsightsHeader({ projectId, name, mode, target, summary, projects, onProject, onPortfolio, onRefresh }: {
  projectId: string; name: string; mode: ProjectMode; target: string; summary: InsightsSummary | undefined
  projects: SelectOption[]; onProject: (id: string) => void; onPortfolio: () => void; onRefresh: () => void
}) {
  const { t } = useI18n()
  const ModeIcon = MODE_ICON[mode]
  const access = summary?.access
  return (
    <>
      <div className={cx('ins-titlebar')}>
        <h1 className={cx('ins-title')}>{t('insights.insights')}</h1>
        <WikiInfoButton target="insights" title={t('insights.insightsWiki')} />
        <span className={cx('ins-crumb')}>
          <ModeIcon size={14} aria-label={modeLabel(mode, t)} />
          <span>{name}</span>
          {target && <><span className={cx('sep')}>/</span><span className={cx('crumb-target')}>{target}</span></>}
        </span>
        <span className={cx('grow')} />
        <RunChip s={summary} />
        <button type="button" className={cx('icon-btn')} title={t('insights.refresh')} aria-label={t('insights.refresh')} onClick={onRefresh}>
          <RefreshCw size={14} />
        </button>
      </div>
      <div className={cx('ins-scopebar')}>
        <Select label={t('insights.project')} value={projectId} width={300} onChange={onProject} options={projects} />
        <button type="button" className={cx('btn')} onClick={onPortfolio}><Layers size={13} />{t('insights.portfolio')}</button>
        {access && (
          <span className={cx('access-chip')} title={access.raw
            ? t('insights.rawAccessTitle')
            : t('insights.noRawAccessTitle')}>
            <KeyRound size={12} />{access.level === 'owner' ? t('insights.owner') : access.level === 'write' ? t('insights.editor') : access.level === 'read' ? t('insights.viewer') : access.level}{access.raw ? '' : t('insights.rawHidden')}
          </span>
        )}
        <span className={cx('grow')} style={{ flex: 1 }} />
        <Link className={cx('btn')} href={priorityBoardHref(projectId)}><ExternalLink size={13} />{t('insights.openBoard')}</Link>
        <Link className={cx('btn')} href="/reports"><Shield size={13} />{t('insights.openReports')}</Link>
      </div>
      <div className={cx('ins-tagline')}><p>{t('insights.tagline')}</p></div>
    </>
  )
}
