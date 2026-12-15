'use client'

import type { ChartColors } from '@/app/insights/utils/chartTheme'
import { useI18n } from '@/i18n/I18nProvider'
import type { FindingsCharts } from '@/lib/insights/types'
import {
  DISPOSITIONS, LABEL_SHORT, SECRET_BUCKETS, TIERS, sourceLabel, type DecidedBy, type Tier,
} from '@/lib/insights/vocab'
import type { Disposition } from '@/lib/triage/disposition'
import { Legend, SegBar, dispColor, tierColor } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import { useFindingsCharts } from '../../hooks/useInsights'
import { ChartCard, Dots, HBars, HStack, VBars, VStack, type Series } from '../charts/ChartKit'

type Filter = (f: { tier?: Tier | null; disp?: Disposition | null; label?: string | null; source?: string | null; decided?: DecidedBy | null; host?: string | null; blocker?: string | null }) => void

const SECRET_NAME: Record<(typeof SECRET_BUCKETS)[number], [string, keyof ChartColors]> = {
  live: ['insights.secretLive', 'chart-sec-live'],
  no_verdict: ['insights.secretNoVerdict', 'chart-sec-noverdict'],
  never_checked: ['insights.secretNeverChecked', 'chart-sec-never'],
  format_only: ['insights.secretFormatOnly', 'chart-sec-format'],
  rejected: ['insights.secretRejected', 'chart-sec-rejected'],
}
const OPEN: Disposition[] = ['reportable', 'candidate', 'info']
/** A 5-point bin's tier band: 25 x tier + 25 x risk, so no bin straddles two tiers. */
export const bucketTier = (lo: number): Tier => (lo >= 75 ? 'T1' : lo >= 50 ? 'T2' : lo >= 25 ? 'T3' : 'T4')
const sum = (r: Record<string, unknown>, keys: readonly string[]) => keys.reduce((n, k) => n + (Number(r[k]) || 0), 0)
const short = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t)

function series(c: ChartColors, t: (key: import('@/i18n/messages').MessageKey) => string) {
  const dispositionLabels = { reportable: 'insights.reportable', candidate: 'insights.candidates', info: 'insights.info', excluded: 'insights.excluded' } as const
  const tierLabels = { T1: 'insights.actNow', T2: 'insights.actSoon', T3: 'insights.plan', T4: 'insights.track' } as const
  const disp: Series[] = DISPOSITIONS.map(k => ({ key: k, label: t(dispositionLabels[k]), color: dispColor(c, k) }))
  return {
    disp,
    open: disp.filter(x => (OPEN as string[]).includes(x.key)),
    tiers: TIERS.map(tier => ({ key: tier, label: `${tier} · ${t(tierLabels[tier])}`, color: tierColor(c, tier) })),
  }
}

const Unreadable = () => { const { t } = useI18n(); return <div className={cx('err')}>{t('insights.chartUnreadable')}</div> }

function State({ q, isLoading, isError }: { q: string; isLoading: boolean; isError: boolean }) {
  const { t } = useI18n()
  if (isLoading) return <div className={cx('loading')}>{t('insights.chartReading').replace('{item}', q)}</div>
  if (isError) return <div className={cx('err')}>{t('insights.chartCouldNotRead').replace('{item}', q)}</div>
  return null
}

/** Above the worklist: how the board placed the counted findings. Each segment and table row filters the worklist. */
export function FindingsStrip({ projectId, c, filter }: { projectId: string; c: ChartColors; filter: Filter }) {
  const { t } = useI18n()
  const query = useFindingsCharts(projectId)
  const d = query.data
  const { disp } = series(c, t)
  if (!d) return <div className={cx('chart-grid')}><div className={cx('card', 'span-12')}><State q={t('insights.chartFindingCharts')} isLoading={query.isLoading} isError={query.isError} /></div></div>
  const dec = d.decidedBy ?? { rules: 0, review: 0, person: 0 }
  const ai = d.ai ?? { real: 0, doubtful: 0, unclear: 0, false_positive: 0 }
  const decParts = [
    { key: 'rules' as const, label: t('insights.chartRulesOnly'), value: dec.rules, color: c['chart-cat-1'] },
    { key: 'review' as const, label: t('insights.chartReviewSetIt'), value: dec.review, color: c['chart-cat-2'] },
    { key: 'person' as const, label: t('insights.chartPersonDecided'), value: dec.person, color: c['chart-cat-3'] },
  ]
  const aiParts = [
    { label: t('insights.chartReal'), value: ai.real, color: c['chart-cat-1'] },
    { label: t('insights.chartDoubtful'), value: ai.doubtful, color: c['chart-cat-2'] },
    { label: t('insights.chartUnclear'), value: ai.unclear, color: c['chart-cat-3'] },
    { label: t('insights.chartFalsePositive'), value: ai.false_positive, color: c['chart-cat-4'] },
  ]
  const reviewed = aiParts.reduce((n, p) => n + p.value, 0)
  const tierRows = (d.tierDisp ?? []).map(r => ({ ...r, name: `${r.tier} · ${t(({ T1: 'insights.actNow', T2: 'insights.actSoon', T3: 'insights.plan', T4: 'insights.track' } as const)[r.tier])}` }))
  const blockers = d.blockers ?? []
  return (
    <div className={cx('chart-grid')}>
      <ChartCard span={4} source={t('insights.chartPriorityBoard')} q={t('insights.chartWhereRankedSit')} id="chart-tier-disposition"
        sub={t('insights.chartRankedByTier')}
        legend={d.ranked ? disp : undefined}
        table={{ cols: [t('insights.chartTier'), ...disp.map(x => x.label), t('insights.chartTotal')], rows: tierRows.map(r => [r.name, ...DISPOSITIONS.map(k => r[k]), sum(r, DISPOSITIONS)]), onRow: i => filter({ tier: tierRows[i].tier }) }}
        foot={t('insights.chartOnlyRankedTier')}>
        {d.ranked === null || d.tierDisp === null ? <Unreadable />
          : d.ranked ? <VStack c={c} data={tierRows} cat="name" series={disp} height={196} barSize={30} totals
            onClick={(r, key) => filter({ tier: r.tier as Tier, disp: key as Disposition })} />
            : <div className={cx('empty')}>{t('insights.chartNoRank')}</div>}
      </ChartCard>
      <ChartCard span={4} source={t('insights.chartPriorityBoard')} q={t('insights.chartCandidateGate')} id="chart-blockers"
        sub={t('insights.chartFirstGate')}
        table={{ cols: [t('insights.chartBlocker'), t('insights.chartCandidates')], rows: blockers.map(b => [b.blocker, b.count]), onRow: i => filter({ disp: 'candidate', blocker: blockers[i].blocker }) }}
        foot={t('insights.chartBarFilters')}>
        {d.blockers === null ? <Unreadable /> : blockers.length ? <HBars c={c} data={blockers} cat="blocker" val="count" color={dispColor(c, 'candidate')} catWidth={196} barSize={11} name={t('insights.chartCandidates')}
          onClick={r => filter({ disp: 'candidate', blocker: String(r.blocker) })} />
          : <div className={cx('empty')}>{t('insights.chartNoCandidateWaiting')}</div>}
      </ChartCard>
      <ChartCard span={4} source={t('insights.chartPriorityBoard')} q={t('insights.chartWhoRank')} id="chart-decided-by"
        sub={t('insights.chartLayerSetValues')}
        table={{ cols: [t('insights.chartLayerVerdict'), t('insights.chartFindings')], rows: [...decParts.map(p => [p.label, p.value]), ...aiParts.map(p => [t('insights.chartReviewPrefix').replace('{label}', p.label), p.value])], onRow: i => { if (i < 3) filter({ decided: decParts[i].key }) } }}
        foot={t('insights.chartPersonOutranks')}>
        {d.decidedBy === null ? <Unreadable /> : !decParts.some(p => p.value) ? <div className={cx('empty')}>{t('insights.chartNoFinalDecision')}</div> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 2 }}>
            <div><div className={cx('muted')} style={{ fontSize: 11, marginBottom: 6 }}>{t('insights.chartDecidedBy')}</div><SegBar parts={decParts} tall /><div style={{ marginTop: 8 }}><Legend items={decParts} /></div></div>
            <div><div className={cx('muted')} style={{ fontSize: 11, marginBottom: 6 }}>{t('insights.chartReviewVerdicts').replace('{count}', String(reviewed))}</div><SegBar parts={aiParts} /><div style={{ marginTop: 8 }}><Legend items={aiParts} /></div></div>
            <p className={cx('para')} style={{ fontSize: 11, margin: 0 }}>
              {t('insights.chartAiFalsePositive')}
              {d.aiFlagged !== null && ai.false_positive > d.aiFlagged ? ` ${t('insights.chartVerdictsNoLongerApply').replace('{count}', String(ai.false_positive - d.aiFlagged)).replace('{total}', String(ai.false_positive))}` : ''}
            </p>
          </div>
        )}
      </ChartCard>
    </div>
  )
}

/** Below the worklist: how the findings were scored, where they came from, what closes them. */
export function FindingsAnalysis({ projectId, c, filter, open }: { projectId: string; c: ChartColors; filter: Filter; open: (id: string) => void }) {
  const { t } = useI18n()
  const query = useFindingsCharts(projectId)
  const d: FindingsCharts | undefined = query.data
  const { disp, open: openDisp, tiers } = series(c, t)
  if (!d) return null
  const secKeys: Series[] = SECRET_BUCKETS.map(k => ({ key: k, label: t(SECRET_NAME[k][0] as import('@/i18n/messages').MessageKey), color: c[SECRET_NAME[k][1]] }))
  const byLabel = (d.byLabel ?? []).map(r => ({ ...r, name: LABEL_SHORT[r.label] ?? r.label }))
  const sources = (d.sources ?? []).map(r => ({ ...r, name: sourceLabel(r.source) }))
  const secretRows = (d.secretRows ?? []).map(r => ({ ...r, name: LABEL_SHORT[r.label] ?? r.label }))
  const fixes = (d.fixes ?? []).map(g => ({ ...g, name: short(g.fix ?? g.key, 40) }))
  const hosts = (d.hosts ?? []).map(h => ({ ...h, name: short(h.host || t('insights.noHost'), 30) }))
  const hist = (d.hist ?? []).map(h => ({ ...h, bucket: `${h.lo}–${h.lo + 5}` }))
  const scatter = d.scatter ?? []
  return (
    <>
      <section className={cx('chart-group')} aria-label={t('insights.chartBoardScoreAria')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.chartBoardScoreTitle')}</h3><p>{t('insights.chartBoardScoreDesc')}</p></div>
        <div className={cx('chart-grid')}>
          <ChartCard span={7} source={t('insights.chartPriorityBoard')} q={t('insights.chartHowLikelyDamaging')} id="chart-scatter"
            sub={t('insights.chartScatterSub')}
            legend={d.ranked ? tiers : undefined}
            table={{ cols: [t('insights.finding'), 'L', 'I', 'R', t('insights.chartTier')], rows: scatter.slice(0, 40).map(p => [p.name, p.L, p.I, p.R, p.tier]), onRow: i => open(scatter[i].id) }}
            foot={t('insights.chartFinalFactors')}>
            {d.scatter === null ? <Unreadable /> : !d.ranked ? <div className={cx('empty')}>{t('insights.chartNoRank')}</div>
              : <Dots c={c} data={scatter} x="L" y="I" z="R" xLabel="Exploit likelihood (L)" yLabel="Impact (I)" xDomain={[0, 1]} yDomain={[0, 1.2]} refX={0.5} refY={0.5}
                  groupOf={p => String(p.tier)} groups={tiers} height={270} onClick={p => open(String(p.id))}
                  title={p => (<>
                    <div className={cx('tt-h')}>{String(p.host || '')}</div>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>{String(p.name)}</div>
                    <div className={cx('tt-row')}><b>{Number(p.score).toFixed(1)}</b><span>score · {String(p.tier)}</span></div>
                    <div className={cx('tt-row')}><b>{Number(p.L).toFixed(2)}</b><span>L</span><b>{Number(p.I).toFixed(2)}</b><span>I</span><b>{Number(p.R).toFixed(2)}</b><span>R</span></div>
                  </>)} />}
          </ChartCard>
          <ChartCard span={5} source={t('insights.chartPriorityBoard')} q={t('insights.chartScoreDistribution')} id="chart-histogram"
            sub={t('insights.chartFinalPriorityScore')}
            legend={d.ranked ? tiers : undefined}
            table={{ cols: [t('insights.chartScore'), t('insights.chartFindings')], rows: hist.map(h => [h.bucket, h.count]), onRow: i => filter({ tier: bucketTier(hist[i].lo) }) }}
            foot={t('insights.chartBarTier')}>
            {d.hist === null ? <Unreadable /> : !d.ranked ? <div className={cx('empty')}>{t('insights.chartNoRank')}</div> : (
              <VBars c={c} data={hist} cat="bucket" val="count" name={t('insights.chartFindings')} height={270} interval={4}
                tickFmt={v => String(v).split('–')[0]} colorOf={h => tierColor(c, bucketTier(Number(h.lo)))}
                onClick={h => filter({ tier: bucketTier(Number(h.lo ?? 0)) })} />
            )}
          </ChartCard>
        </div>
      </section>

      <section className={cx('chart-group')} aria-label={t('insights.chartWhereFromAria')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.chartWhereFromTitle')}</h3><p>{t('insights.chartWhereFromDesc')}</p></div>
        <div className={cx('chart-grid')}>
          <ChartCard span={4} source={t('insights.chartPriorityBoard')} q={t('insights.chartFindingTypes')} sub={t('insights.chartEightLabels')} legend={disp} id="chart-types"
            table={{ cols: [t('insights.type'), ...disp.map(x => x.label)], rows: byLabel.map(r => [r.name, ...DISPOSITIONS.map(k => r[k])]), onRow: i => filter({ label: byLabel[i].label }) }}
            foot={t('insights.chartSegmentFilters')}>
            {d.byLabel === null ? <Unreadable /> : byLabel.length ? <HStack c={c} data={byLabel} cat="name" series={disp} catWidth={128} onClick={(r, key) => filter({ label: String(r.label), disp: key as Disposition })} />
              : <div className={cx('empty')}>{t('insights.chartNoCountedFinding')}</div>}
          </ChartCard>
          <ChartCard span={4} source={t('insights.chartPriorityBoard')} q={t('insights.chartToolsFound')} sub={t('insights.chartTopSources')} legend={disp} id="chart-sources"
            table={{ cols: [t('insights.source'), ...disp.map(x => x.label)], rows: sources.map(r => [r.name, ...DISPOSITIONS.map(k => r[k])]), onRow: i => filter({ source: sources[i].source }) }}
            foot={t('insights.chartSegmentFilters')}>
            {d.sources === null ? <Unreadable /> : sources.length ? <HStack c={c} data={sources} cat="name" series={disp} catWidth={112} onClick={(r, key) => filter({ source: String(r.source), disp: key as Disposition })} />
              : <div className={cx('empty')} >{t('insights.chartNoCountedFinding')}</div>}
          </ChartCard>
          <ChartCard span={4} source={t('insights.chartGraph')} q={t('insights.chartSecretsLive')} sub={t('insights.chartSecretValidation')} id="chart-secrets"
            legend={secKeys}
            table={{ cols: [t('insights.type'), ...secKeys.map(k => k.label)], rows: secretRows.map(r => [r.name, ...SECRET_BUCKETS.map(k => r[k])]), onRow: i => filter({ label: secretRows[i].label }) }}
            foot={t('insights.chartRejectedCredentials')}>
            {d.secretRows === null ? <Unreadable /> : secretRows.some(r => sum(r, SECRET_BUCKETS) > 0)
              ? <HStack c={c} data={secretRows} cat="name" series={secKeys} catWidth={86} barSize={28} height={150} onClick={r => filter({ label: String(r.label) })} />
              : <div className={cx('empty')}>{t('insights.chartNoSecretValidation')}</div>}
          </ChartCard>
        </div>
      </section>

      <section className={cx('chart-group')} aria-label={t('insights.chartFixFirstAria')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.chartFixFirstTitle')}</h3><p>{t('insights.chartFixFirstDesc')}</p></div>
        <div className={cx('chart-grid')}>
          <ChartCard span={7} source={t('insights.chartPriorityBoard')} q={t('insights.chartFixesClose')} id="chart-fixes"
            sub={t('insights.chartOpenFixGroups')}
            legend={openDisp}
            table={{ cols: [t('insights.chartFix'), t('insights.reportable'), t('insights.chartCandidate'), t('insights.info'), t('insights.chartHost')], rows: fixes.map(g => [g.fix ?? g.key, g.reportable, g.candidate, g.info, g.hosts]), onRow: i => open(fixes[i].best) }}
            foot={t('insights.chartFixBarOpens')}>
            {d.fixes === null ? <Unreadable /> : fixes.length ? <HStack c={c} data={fixes} cat="name" series={openDisp} catWidth={268} barSize={12} onClick={r => open(String(r.best))} />
              : <div className={cx('empty')}>{t('insights.chartNoFixGroups')}</div>}
          </ChartCard>
          <ChartCard span={5} source={t('insights.chartPriorityBoard')} q={t('insights.chartHostsCarry')} id="chart-hosts"
            sub={t('insights.chartCountedHosts')}
            legend={openDisp}
            table={{ cols: [t('insights.chartHost'), t('insights.reportable'), t('insights.chartCandidate'), t('insights.info'), t('insights.chartTotal')], rows: hosts.map(h => [h.host || '(no host)', h.reportable, h.candidate, h.info, h.total]), onRow: i => filter({ host: hosts[i].host }) }}
            foot={t('insights.chartHostBarFilters')}>
            {d.hosts === null ? <Unreadable /> : hosts.length ? <HStack c={c} data={hosts} cat="name" series={openDisp} catWidth={180} barSize={12} onClick={r => filter({ host: String(r.host) })} />
              : <div className={cx('empty')}>{t('insights.chartNoOpenFinding')}</div>}
          </ChartCard>
        </div>
      </section>
    </>
  )
}
