'use client'

import Link from 'next/link'
import { useI18n } from '@/i18n/I18nProvider'
import { ArrowRight, ExternalLink, Network } from 'lucide-react'
import type { ChartColors } from '@/app/insights/utils/chartTheme'
import type { InsightsSummary, SurfaceAnswer } from '@/lib/insights/types'
import type { Disposition } from '@/lib/triage/disposition'
import { Card } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import type { PipelineStatus } from '../../hooks/useInsights'
import { actNow, highSignalTargets, type WorkRow } from '../findings/rows'
import { ActNowTable, BlockersCard, BoardStatus, CveSignalsCard, HighSignalTargets } from './OverviewCards'
import { AssetPath } from './AssetPath'
import { CoverageCard } from './CoverageCard'
import { FindingFlow } from './FindingFlow'

export interface OverviewNav {
  findings: (filters?: { label?: string | null; disp?: Disposition | null; host?: string | null; blocker?: string | null; leads?: boolean }) => void
  openFinding: (r: WorkRow) => void
  cves: () => void
  surface: () => void
}

export function Overview({ projectId, s, rows, boardState, surface, surfaceState, pipelines, pipelineError, c, nav, proofKinds }: {
  projectId: string; s: InsightsSummary; rows: WorkRow[]; boardState: 'ok' | 'loading' | 'forbidden' | 'error'
  surface: SurfaceAnswer | undefined; surfaceState: 'ok' | 'loading' | 'error'
  pipelines: PipelineStatus | undefined; pipelineError: boolean; c: ChartColors; nav: OverviewNav; proofKinds?: Map<string, string>
}) {
  const { t } = useI18n()
  return (
    <div className={cx('grid-main')}>
      <div className={cx('col')}>
        <ActNowTable rows={actNow(rows)} total={s.total} onOpen={nav.openFinding} onAll={() => nav.findings()}
          proofKinds={proofKinds} boardState={boardState} />
        {boardState === 'ok' && <HighSignalTargets targets={highSignalTargets(rows)} c={c} onHost={host => nav.findings({ host })} />}
        <Card icon={Network} title={t('insights.attackSurfaceGlance')} flush
          sub={t('insights.observedInventory')}
          actions={<button type="button" className={cx('link')} onClick={nav.surface}>{t('insights.attackSurface')} <ArrowRight size={12} /></button>}
          foot={<>
            <span>{t('insights.unverifiedNames')}</span>
            <span className={cx('grow')} />
            <Link className={cx('link')} href={`/graph?project=${encodeURIComponent(projectId)}`}>{t('insights.openGraphMap')} <ExternalLink size={11} /></Link>
          </>}>
          {surface ? <AssetPath s={surface} />
            : surfaceState === 'loading' ? <div className={cx('loading')}>{t('insights.readingInventory')}</div>
              : <div className={cx('err')}>{t('insights.inventoryUnreadable')}</div>}
        </Card>
        <FindingFlow flow={s.flow} total={s.total} c={c} drill={{ open: f => nav.findings(f) }} />
      </div>
      <div className={cx('col')}>
        {s.boardRead && s.sections ? <BoardStatus s={s} c={c} projectId={projectId} /> : null}
        <BlockersCard blockers={s.blockers} onBlocker={blocker => nav.findings({ disp: 'candidate', blocker })} />
        <CveSignalsCard s={s} onOpen={nav.cves} />
        <CoverageCard s={s} pipelines={pipelines} pipelineError={pipelineError} c={c} />
      </div>
    </div>
  )
}
