'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { Radar } from 'lucide-react'
import type { ChartColors } from '@/app/insights/utils/chartTheme'
import type { CoverageCounts } from '@/lib/coverageStamps'
import type { InsightsSummary } from '@/lib/insights/types'
import { COVERAGE_BUCKETS } from '@/lib/insights/vocab'
import { Card, Legend, SegBar, ago } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import type { PipelineState, PipelineStatus } from '../../hooks/useInsights'

/** Validated together (stack order): complete | no input | partial | not scanned | failed. */
export const COVERAGE_PARTS: { key: (typeof COVERAGE_BUCKETS)[number]; label: string; token: keyof ChartColors }[] = [
  { key: 'complete', label: 'complete', token: 'chart-cov-complete' },
  { key: 'no_input', label: 'no input', token: 'chart-cov-noinput' },
  { key: 'partial', label: 'partial', token: 'chart-cov-partial' },
  { key: 'not_scanned', label: 'not scanned', token: 'chart-cov-notscanned' },
  { key: 'failed', label: 'failed', token: 'chart-cov-failed' },
]

export const COVERAGE_LABEL: Record<string, string> = { nuclei: 'Nuclei', js_recon: 'JS analysis' }

/** True when any collection source answered "unknown" (the orchestrator could not be read). */
export function anyUnreachable(p: PipelineStatus | undefined): boolean {
  return !!p && Object.values(p).some(v => (v as { reachable?: boolean } | null)?.reachable === false)
}

function PipelineLine({ name, st }: { name: string; st: PipelineState | null | undefined }) {
  const { t } = useI18n()
  const unreachable = (st as { reachable?: boolean } | null)?.reachable === false
  const status = (st as { status?: string } | null)?.status
  const completedAt = (st as { completedAt?: string | null } | null)?.completedAt
  return (
    <div className={cx('kv')}>
      <span className={cx('k')}>{name}</span>
      <span className={cx('v')}>
        {unreachable ? <span className={cx('status', 'unknown')}>{t('insights.unknown')} · {(st as { code: string }).code}</span>
          : status ? <span className={cx('status', status)}>{status}{completedAt ? ` · ${ago(completedAt)}` : ''}</span>
            : <span className={cx('status', 'unknown')}>{t('insights.coverageUnknown')}</span>}
      </span>
    </div>
  )
}

function CoverageRow({ module, x, c, compact }: { module: string; x: CoverageCounts | undefined; c: ChartColors; compact?: boolean }) {
  const { t } = useI18n()
  const label = t(module === 'nuclei' ? 'insights.coverageNuclei' : module === 'js_recon' ? 'insights.coverageJsAnalysis' : 'insights.coverageOther')
  if (!x || !x.recorded) {
    return (
      <div className={cx('kv')}>
        <span className={cx('k')}>{label}</span>
        <span className={cx('v')}><span className={cx('status', 'unknown')}>{t('insights.coverageNotRecorded')}</span></span>
      </div>
    )
  }
  const parts = COVERAGE_PARTS.map(p => ({ label: t(p.key === 'complete' ? 'insights.coverageComplete' : p.key === 'no_input' ? 'insights.coverageNoInput' : p.key === 'partial' ? 'insights.coveragePartial' : p.key === 'not_scanned' ? 'insights.coverageNotScanned' : 'insights.coverageFailed'), value: x[p.key], color: c[p.token] }))
  const total = parts.reduce((s, q) => s + q.value, 0)
  return (
    <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
      <div style={{ display: 'flex', fontSize: 12, marginBottom: 6 }}>
        <span className={cx('muted')}>{label} · {t('insights.perBaseUrl')}</span>
        <span className={cx('num')} style={{ marginLeft: 'auto', fontWeight: 600 }}>{x.complete}/{total}</span>
      </div>
      <SegBar parts={parts} />
      {!compact && <div style={{ marginTop: 6 }}><Legend items={parts.filter(q => q.value)} /></div>}
    </div>
  )
}

export function ReconGapsList({ gaps }: { gaps: InsightsSummary['reconGaps'] }) {
  const { t } = useI18n()
  if (!gaps || (!gaps.gaps.length && !gaps.skippedHosts && !gaps.nucleiTruncated)) return null
  return (
    <div style={{ padding: '10px 16px', fontSize: 11.5 }}>
      <div className={cx('muted')} style={{ marginBottom: 4 }}>{t('insights.reconGaps')}</div>
      {gaps.gaps.map((g, i) => (
        <div key={`${g.source}-${i}`} style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <span className={cx('mono')} style={{ color: 'var(--text-primary)' }}>{g.source}</span>
          {g.module ? ` · ${g.module}` : ''}{g.reason ? ` · ${g.reason}` : ''}{g.hosts ? ` · ${g.hosts} hosts` : ''}
        </div>
      ))}
      {gaps.skippedHosts > 0 && (
        <div style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {t('insights.skippedUnreachable').replace('{count}', String(gaps.skippedHosts))}
        </div>
      )}
      {gaps.nucleiTruncated && <div style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>{t('insights.nucleiTargetCap')}</div>}
    </div>
  )
}

export function CoverageCard({ s, pipelines, pipelineError, c }: {
  s: InsightsSummary; pipelines: PipelineStatus | undefined; pipelineError: boolean; c: ChartColors
}) {
  const { t } = useI18n()
  return (
    <Card icon={Radar} title={t('insights.collectionCoverage')} sub={t('insights.collectionCoverageSub')} flush>
      {pipelineError ? <div className={cx('kv')}><span className={cx('k')}>{t('insights.collectionStatus')}</span><span className={cx('v')}><span className={cx('status', 'unknown')}>{t('insights.unknownUnreadable')}</span></span></div> : (
        <>
          <PipelineLine name={t('insights.recon')} st={pipelines?.recon} />
          <PipelineLine name="GVM" st={pipelines?.gvm} />
          <PipelineLine name={t('insights.githubHunt')} st={pipelines?.githubHunt} />
        </>
      )}
      {s.coverage === null ? (
        <div className={cx('kv')}><span className={cx('k')}>{t('insights.coverage')}</span><span className={cx('v')}><span className={cx('status', 'unknown')}>{t('insights.couldNotBeRead')}</span></span></div>
      ) : (
        <>
          <CoverageRow module="nuclei" x={s.coverage.nuclei} c={c} compact />
          <CoverageRow module="js_recon" x={s.coverage.js_recon} c={c} compact />
        </>
      )}
      <ReconGapsList gaps={s.reconGaps} />
    </Card>
  )
}
