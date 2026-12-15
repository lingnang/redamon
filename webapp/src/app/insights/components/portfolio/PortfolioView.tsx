'use client'

import { useMemo, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { useQueries } from '@tanstack/react-query'
import { queryClass } from '@/lib/queryKeys'
import { AlertTriangle, ArrowLeft, ArrowUpRight, CircleDashed, Flame, Info, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { fetchJson } from '@/lib/apiError'
import type { ProjectListItem } from '@/hooks/useProjects'
import { projectTargetLabel } from '@/lib/projectSummary'
import type { InsightsSummary } from '@/lib/insights/types'
import { DISPOSITIONS } from '@/lib/insights/vocab'
import { Select, activate, ago, dispColor, fmt, useChartColors } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import type { InsightsState } from '../../insightsUrl'
import { ChartCard, HStack } from '../charts/ChartKit'
import { MODE_ICON, modeOf, type ProjectMode } from '../InsightsHeader'

/** At most this many summary reads in flight: the portfolio must not stampede the graph. */
export const PORTFOLIO_CONCURRENCY = 4

/** A queue that runs at most `n` tasks at once, in order. */
export function createLimiter(n: number) {
  let running = 0
  const queue: (() => void)[] = []
  const next = () => {
    if (running >= n || !queue.length) return
    running++
    queue.shift()!()
  }
  return function limit<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        task().then(resolve, reject).finally(() => { running--; next() })
      })
      next()
    })
  }
}

const limiter = createLimiter(PORTFOLIO_CONCURRENCY)

/**
 * The projects a portfolio link names, intersected with the list the server
 * scoped to the person (visibleProjects) BEFORE any read: an id the person
 * cannot open, or one that no longer exists, is never asked for.
 */
export function portfolioProjects<P extends { id: string }>(visible: P[], requested: string[] | null): P[] {
  if (!requested) return visible
  const wanted = new Set(requested)
  return visible.filter(p => wanted.has(p.id))
}

/** Blocks the summary could not read: "unknown" is never zero, and a project with any is flagged. */
export function unknownBlocks(s: InsightsSummary): number {
  const keys: (keyof InsightsSummary)[] = ['disposition', 'judged', 'flow', 'leadsPending', 'cveSignals', 'coverage']
  return keys.filter(k => s[k] === null).length + (s.triaged === null ? 1 : 0)
}

interface Row { project: ProjectListItem; mode: ProjectMode; target: string; s: InsightsSummary | undefined; error: unknown; loading: boolean }

export function PortfolioView({ state, projects, listState, onOpen, onBack }: {
  state: InsightsState; projects: ProjectListItem[]; listState: 'ok' | 'loading' | 'error'
  onOpen: (id: string) => void; onBack: () => void
}) {
  const { t } = useI18n()
  const c = useChartColors()
  const [q, setQ] = useState('')
  const [mode, setMode] = useState('')
  const scoped = useMemo(() => portfolioProjects(projects, state.projects), [projects, state.projects])
  const results = useQueries({
    queries: scoped.map(p => ({
      queryKey: ['insights-v2', 'summary', p.id],
      queryFn: () => limiter(() => fetchJson<InsightsSummary>(`/api/insights/summary?projectId=${encodeURIComponent(p.id)}`, undefined, t('insights.readFailed'))),
      ...queryClass.project,
      retry: 1,
    })),
  })
  const all: Row[] = scoped.map((p, i) => ({
    project: p, mode: modeOf(p), target: projectTargetLabel(p) || p.targetDomain || '',
    s: results[i]?.data, error: results[i]?.error, loading: !!results[i]?.isLoading,
  }))
  const rows = all.filter(r => (!mode || r.mode === mode) &&
    (!q || `${r.project.name} ${r.target} ${(r.project.domainBatchHosts ?? []).join(' ')} ${(r.project.targetIps ?? []).join(' ')} ${r.project.description ?? ''}`
      .toLowerCase().includes(q.toLowerCase())))
  const read = rows.filter(r => r.s)
  const triaged = read.filter(r => r.s!.triaged)
  const sum = (fn: (s: InsightsSummary) => number | null | undefined) =>
    read.reduce((n, r) => n + (fn(r.s!) ?? 0), 0)
  const attention = rows.filter(r => r.error || (r.s && (!r.s.triaged || unknownBlocks(r.s) > 0))).length
  const failed = rows.filter(r => r.error).length
  const disp = DISPOSITIONS.map(k => ({ key: k, label: t(({ reportable: 'insights.dispositionReportable', candidate: 'insights.dispositionCandidate', info: 'insights.dispositionInfo', excluded: 'insights.dispositionExcluded' } as const)[k]), color: dispColor(c, k) }))
  const chartRows = read.filter(r => r.s!.disposition).map(r => ({ name: r.project.name, id: r.project.id, ...r.s!.disposition! }))
  const sorted = [...rows].sort((a, b) => (b.s?.disposition?.reportable ?? -1) - (a.s?.disposition?.reportable ?? -1) ||
    (b.s?.tiers?.T1 ?? -1) - (a.s?.tiers?.T1 ?? -1) || a.project.name.localeCompare(b.project.name))
  const refresh = () => { for (const r of results) void r.refetch() }
  return (
    <>
      <div className={cx('eyebrow')}>{t('insights.portfolioEyebrow')}</div>
      <div className={cx('ins-titlebar')} style={{ marginTop: 4 }}>
        <h1 className={cx('ins-title')}>{t('insights.exposureAcrossProjects')}</h1>
        <span className={cx('grow')} />
        <button type="button" className={cx('btn')} onClick={onBack}><ArrowLeft size={13} />{t('insights.backToProject')}</button>
        <button type="button" className={cx('btn')} onClick={refresh}><RefreshCw size={13} />{t('insights.refreshPortfolio')}</button>
      </div>
      <p className={cx('muted')} style={{ margin: '4px 0 0', fontSize: 13 }}>
        {t('insights.portfolioDescription')}
      </p>
      <div className={cx('ins-scopebar')} style={{ marginTop: 14 }}>
        <label className={cx('search')} style={{ maxWidth: 420 }}><Search size={13} />
          <input aria-label={t('insights.searchProjects')} placeholder={t('insights.projectSearchPlaceholder')} value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <Select label={t('insights.targetMode')} value={mode} onChange={setMode}
          options={[{ value: '', label: t('common.all') }, { value: 'domain', label: t('insights.singleDomain') }, { value: 'batch', label: t('insights.domainBatch') }, { value: 'ip', label: t('insights.ipTargets') }]} />
        <span className={cx('faint')} style={{ fontSize: 11.5 }}>
          {t('insights.projectsWithTriage').replace('{projects}', String(rows.length)).replace('{triaged}', String(triaged.length)).replace('{failed}', String(failed))}
        </span>
      </div>
      {listState === 'error' && <div className={cx('callout')} role="alert" style={{ margin: '12px 0 0' }}><b>{t('insights.projectListUnreadable')}</b></div>}
      {listState === 'loading' && <div className={cx('loading')}>{t('insights.readingProjects')}</div>}

      <div className={cx('portfolio-cards')}>
        <div className={cx('pc')}><div className={cx('l')}>{t('insights.reportable')} <ShieldCheck size={15} /></div><div className={cx('v')}>{fmt(sum(s => s.disposition?.reportable))}</div><div className={cx('d')}>{t('insights.provenOrConfirmed').replace('{triaged}', String(triaged.length)).replace('{projects}', String(rows.length))}</div></div>
        <div className={cx('pc')}><div className={cx('l')}>{t('insights.actNow')} <Flame size={15} /></div><div className={cx('v')}>{fmt(sum(s => s.tiers?.T1))}</div><div className={cx('d')}>{t('insights.portfolioT1Description')}{read.some(r => r.s!.tiers === null) ? ` · ${t('insights.someProjectsHideBoardData')}` : ''}</div></div>
        <div className={cx('pc')}><div className={cx('l')}>{t('insights.candidates')} <CircleDashed size={15} /></div><div className={cx('v')}>{fmt(sum(s => s.disposition?.candidate))}</div><div className={cx('d')}>{t('insights.needValidationBeforeReport')}</div></div>
        <div className={cx('pc')}><div className={cx('l')}>{t('insights.needAttention')} <AlertTriangle size={15} /></div><div className={cx('v')}>{fmt(attention)}</div><div className={cx('d')}>{t('insights.attentionReasons')}</div></div>
      </div>

      <div className={cx('chart-grid')} style={{ marginTop: 16 }}>
        <ChartCard span={12} source="Priority Board" q={t('insights.whereProvenExposure')} id="chart-portfolio"
          sub={t('insights.findingsByDisposition')}
          legend={disp} table={{ cols: [t('insights.project'), ...disp.map(x => x.label)], rows: chartRows.map(r => [r.name, ...DISPOSITIONS.map(k => r[k])]), onRow: i => onOpen(chartRows[i].id) }}
          foot={t('insights.barOpensProject')}>
          {chartRows.length ? <HStack c={c} data={chartRows} cat="name" catWidth={200} series={disp} barSize={16} onClick={r => onOpen(String(r.id))} />
            : <div className={cx('empty')}>{rows.length ? t('insights.readingProjects') : t('insights.noProjectToShow')}</div>}
        </ChartCard>
      </div>

      <section className={cx('card')} style={{ marginTop: 16 }} aria-label={t('insights.projectsNextActions')}>
        <header className={cx('card-h')}><div><h2 className={cx('card-t')}>{t('insights.projectsNextActions')}</h2><div className={cx('card-s')}>{t('insights.orderedByExposure')}</div></div></header>
        <div className={cx('tbl-wrap')}>
          <table className={cx('tbl')}>
            <thead><tr>
              <th scope="col">{t('insights.projectScope')}</th><th scope="col" className={cx('r')}>{t('insights.reportable')}</th><th scope="col" className={cx('r')}>{t('insights.actNow')}</th>
              <th scope="col" className={cx('r')}>{t('insights.candidates')}</th><th scope="col" className={cx('r')}>{t('insights.notTriagedLabel')}</th><th scope="col">{t('insights.lastTriage')}</th>
              <th scope="col">{t('insights.nucleiCoverage')}</th><th scope="col" className={cx('r')}>{t('insights.chains')}</th><th scope="col">{t('insights.dataAvailability')}</th><th aria-label={t('common.open')} />
            </tr></thead>
            <tbody>
              {sorted.map(r => {
                const Icon = MODE_ICON[r.mode]
                const s = r.s
                const nu = s?.coverage?.nuclei
                const nuTotal = nu && nu.recorded ? nu.complete + nu.partial + nu.no_input + nu.failed + nu.not_scanned : 0
                const open = () => onOpen(r.project.id)
                const unknown = s ? unknownBlocks(s) : 0
                return (
                  <tr key={r.project.id} className={cx('click')} tabIndex={0} onClick={open} onKeyDown={activate(open)} aria-label={t('insights.openInsights').replace('{name}', r.project.name)} data-project={r.project.id}>
                    <td>
                      <div className={cx('t1')}>{r.project.name}</div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
                        <span className={cx('mode-chip')}><Icon size={11} />{t(r.mode === 'domain' ? 'insights.singleDomain' : r.mode === 'batch' ? 'insights.domainBatch' : 'insights.ipTargets')}</span>
                        <span className={cx('mono', 'faint')} style={{ fontSize: 11 }}>{r.target}</span>
                      </div>
                    </td>
                    <td className={cx('r', 'num')}>{s?.triaged ? fmt(s.disposition?.reportable) : <span className={cx('faint')} title={t('insights.neverTriagedUnknown')}>—</span>}</td>
                    <td className={cx('r', 'num')}>{s?.triaged && s.tiers ? (s.tiers.T1 ? <span className={cx('chip', 'T1', 'sm')}>{s.tiers.T1}</span> : 0) : <span className={cx('faint')}>—</span>}</td>
                    <td className={cx('r', 'num')}>{s ? fmt(s.disposition?.candidate) : '—'}</td>
                    <td className={cx('r', 'num')}>{s?.sections ? (s.sections[1] || <span className={cx('faint')}>0</span>) : <span className={cx('faint')}>—</span>}</td>
                    <td className={cx('muted')}>{!s ? '—' : s.run ? ago(s.run.finishedAt ?? s.run.startedAt) : s.triaged ? t('insights.runRecordNotKept') : <span className={cx('status', 'unknown')}>{t('insights.never')}</span>}</td>
                    <td>{nu && nu.recorded && nuTotal ? <span className={cx('num')}>{Math.round((nu.complete / nuTotal) * 100)}% {t('insights.complete')}</span> : <span className={cx('faint')}>{t('insights.notRecorded')}</span>}</td>
                    <td className={cx('r', 'num')}>{s ? fmt(s.chains) : '—'}</td>
                    <td>{r.loading ? <span className={cx('faint')}>{t('insights.reading')}</span>
                      : r.error ? <span className={cx('status', 'unknown')}>{t('insights.couldNotRead')}</span>
                        : unknown ? <span className={cx('status', 'unknown')}>{t('insights.unknownBlocksCount').replace('{count}', String(unknown))}</span>
                          : <span className={cx('status', 'completed')}>{t('insights.allBlocksRead')}</span>}</td>
                    <td className={cx('r')}><button type="button" className={cx('open-btn')} tabIndex={-1} aria-hidden="true"><ArrowUpRight size={13} /></button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className={cx('note')} style={{ borderTop: '1px solid var(--border-subtle)' }}>
          <Info size={13} />
          <span><b>{t('insights.leadershipConclusion')}</b> {t('insights.leadershipSummary')}</span>
        </div>
      </section>
    </>
  )
}
