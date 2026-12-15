'use client'

import { Fragment, useState, type ReactNode } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, ChevronRight, Info, Lightbulb, Link2, Route } from 'lucide-react'
import type { ChartColors } from '@/app/insights/utils/chartTheme'
import type { ChainsAnswer } from '@/lib/insights/types'
import { PROOF_TYPES } from '@/lib/insights/vocab'
import { Card, activate, ago, fmt } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import { useChains } from '../../hooks/useInsights'
import { ChartCard, HBars, HStack, VStack, type Series } from '../charts/ChartKit'

const PHASES = ['informational', 'exploitation', 'post_exploitation']
const isProof = (t: string | null) => !!t && (PROOF_TYPES as readonly string[]).includes(t)

function ChainDetail({ projectId, chainId, raw, onOpenFinding }: { projectId: string; chainId: string; raw: boolean; onOpenFinding: (id: string) => void }) {
  const { t } = useI18n()
  const hiddenRaw = <span className={cx('hidden-raw')}>{t('insights.hiddenBelowRaw')}</span>
  const q = useChains(projectId, chainId)
  if (q.isLoading) return <div className={cx('loading')}>{t('insights.readingSteps')}</div>
  if (q.isError || !q.data?.steps) return <div className={cx('err')}>{t('insights.stepsUnreadable')}</div>
  const d = q.data
  const hidden = (v: string | null): ReactNode => (v ?? (raw ? <span className={cx('faint')}>—</span> : hiddenRaw))
  return (
    <div className={cx('expander-inner')}>
      <div>
        <div className={cx('muted')} style={{ fontSize: 11, marginBottom: 6 }}>{t('insights.recordedSteps').replace('{count}', String(d.steps!.length))}{d.steps!.length >= 200 ? ` ${t('insights.first200')}` : ''}</div>
        <ol className={cx('steps')}>
          {d.steps!.map((st, i) => (
            <li key={`${st.iteration ?? 'x'}-${i}`} className={cx(st.success === false && 'fail')}>
              <span className={cx('it')}>#{st.iteration ?? '?'}</span>
              <span className={cx('tool')}>{st.tool ?? '—'}</span>
              <span className={cx('out')}>
                {st.targets[0] && <span className={cx('tgt')}>{st.targets[0]}</span>}
                {hidden(st.output)}
                {st.produced.map((p, j) => (
                  <span key={j} className={cx('chip', 'sm', isProof(p.type) && 'reportable')} style={{ marginLeft: 6 }}>{t('insights.produced')} {p.type}</span>
                ))}
              </span>
            </li>
          ))}
          {!d.steps!.length && <li><span className={cx('faint')}>{t('insights.noStepRecorded')}</span></li>}
        </ol>
        {d.finalOutcome !== undefined && (
          <div className={cx('muted')} style={{ fontSize: 11.5, marginTop: 8 }}>{t('insights.finalOutcome')} {hidden(d.finalOutcome ?? null)}</div>
        )}
      </div>
      <div>
        <div className={cx('muted')} style={{ fontSize: 11, marginBottom: 6 }}>{t('insights.findingsProduced')}</div>
        {(d.chainFindings ?? []).map((f, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'baseline', padding: '5px 0', fontSize: 12, borderBottom: '1px solid var(--border-subtle)' }}>
            <span className={cx('chip', 'sm', isProof(f.type) && 'reportable')}>{(f.type ?? 'finding').replace(/_/g, ' ')}</span>
            <span style={{ flex: 1 }}>{f.title ?? ''}</span>
            {f.confirms && <button type="button" className={cx('link')} onClick={() => onOpenFinding(f.confirms!)}><Link2 size={11} />{t('insights.confirms')}</button>}
            {f.board && <span className={cx('muted')} data-testid="on-board-as">{t('insights.onBoardAs').replace('{name}', f.board)}</span>}
          </div>
        ))}
        {!d.chainFindings?.length && <div className={cx('faint')} style={{ fontSize: 12 }}>{t('insights.noneRecorded')}</div>}
        <div className={cx('muted')} style={{ fontSize: 11, margin: '12px 0 6px' }}>{t('insights.lessonsFromFailures')}</div>
        {(d.chainFailures ?? []).map((f, i) => (
          <div key={i} style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55, padding: '3px 0' }}>
            <span className={cx('mono')} style={{ color: 'var(--text-primary)' }}>{f.type ?? t('insights.failure')}</span> · {f.tool ?? '—'} · {hidden(f.lesson)}
          </div>
        ))}
        {!d.chainFailures?.length && <div className={cx('faint')} style={{ fontSize: 12 }}>{t('insights.noneRecorded')}</div>}
      </div>
    </div>
  )
}

/** `raw` is the summary's word on raw-data access; until it answers, the chains answer's own `raw` stands in (the same check). */
export function ChainsTab({ projectId, raw, c, onOpenFinding }: { projectId: string; raw?: boolean; c: ChartColors; onOpenFinding: (id: string) => void }) {
  const { t } = useI18n()
  const q = useChains(projectId)
  const [open, setOpen] = useState<string | null>(null)
  const v: ChainsAnswer | undefined = q.data
  if (!v) return <Card>{q.isError ? <div className={cx('err')}>{t('insights.agentChainsUnreadable')}</div> : <div className={cx('loading')}>{t('insights.readingAgentChains')}</div>}</Card>
  if (!v.chains.length && !v.kpis.chains) {
    return <Card><div className={cx('empty')}><Route size={22} /><b>{t('insights.noAgentChains')}</b>{t('insights.attackChainSession')}</div></Card>
  }
  const k = v.kpis
  const outcome: Series[] = [{ key: 'ok', label: t('insights.succeeded'), color: c['chart-ok'] }, { key: 'failed', label: t('insights.failed'), color: c['chart-fail'] }]
  const kindColor = (t: string) => (isProof(t) ? c['chart-ev-proven'] : c['chart-ev-general'])
  return (
    <div className={cx('col')}>
      <section className={cx('card')} aria-label={t('insights.attackChainFigures')}>
        <div className={cx('stats')} style={{ '--cols': 4 } as React.CSSProperties}>
          <div className={cx('stat')}><div className={cx('v')}>{fmt(k.chains)}</div><div className={cx('l')}>{t('insights.attackChains')}</div><div className={cx('d')}>{t('insights.activeCompletedAborted').replace('{active}', fmt(k.active)).replace('{completed}', fmt(k.completed)).replace('{aborted}', fmt(k.aborted))}</div></div>
          <div className={cx('stat')}><div className={cx('v')}>{fmt(k.steps)}</div><div className={cx('l')}>{t('insights.toolSteps')}</div><div className={cx('d')}>{t('insights.succeededFailed').replace('{ok}', fmt(k.ok)).replace('{failed}', fmt(k.failed))}</div></div>
          <div className={cx('stat')}><div className={cx('v')}>{fmt(k.findings)}</div><div className={cx('l')}>{t('insights.agentFindings')}</div><div className={cx('d')}>{t('insights.agentReportedProof').replace('{count}', fmt(k.promoted))}</div></div>
          <div className={cx('stat')}><div className={cx('v', 'proof-ink')}>{fmt(k.confirmsProof)}</div><div className={cx('l')}>{t('insights.reconFindingsProven')}</div><div className={cx('d')}>{t('insights.confirmedProofThreshold').replace('{count}', fmt(k.confirms))}</div></div>
        </div>
      </section>

      <div className={cx('chart-grid')}>
        <ChartCard span={8} source="Agent" q={t('insights.agentActivity')} id="chart-activity"
          sub={t('insights.stepsPerDay')}
          legend={outcome} table={{ cols: [t('insights.day'), t('insights.succeeded'), t('insights.failed'), t('insights.findings')], rows: v.activity.map(a => [a.date, a.succeeded, a.failed, a.findings]) }}
          foot={t('insights.chainCreatedByDay')}>
          <VStack c={c} data={v.activity} cat="date" height={210} barSize={14} tickFmt={x => x.slice(5)}
            series={[{ key: 'succeeded', label: t('insights.succeeded'), color: c['chart-ok'] }, { key: 'failed', label: t('insights.failed'), color: c['chart-fail'] }]} />
        </ChartCard>
        <ChartCard span={4} source="Agent" q={t('insights.whichToolsSucceed')} id="chart-tools"
          sub={t('insights.successByTool')}
          legend={outcome} table={{ cols: [t('settings.tool'), t('insights.uses'), t('insights.succeeded')], rows: v.tools.map(t => [t.tool, t.uses, t.succeeded]) }}>
          {v.tools.length ? <HStack c={c} data={v.tools.map(t => ({ tool: t.tool, ok: t.succeeded, failed: t.uses - t.succeeded }))} cat="tool" catWidth={118} barSize={11} series={outcome} />
            : <div className={cx('empty')}>{t('insights.noAgentSteps')}</div>}
        </ChartCard>
      </div>

      <Card icon={Route} title={t('insights.attackChainsTitle')} flush
        sub={t('insights.oneChainPerSession')}
        foot={<><Info size={12} /><span>{t('insights.successfulStepEvidence')} {v.raw ? t('insights.rawOutputVisible') : t('insights.rawOutputHidden')}</span></>}>
        <div className={cx('tbl-wrap')}>
          <table className={cx('tbl')}>
            <thead><tr><th style={{ width: 28 }} aria-label={t('insights.expand')} /><th scope="col">{t('insights.chain')}</th><th scope="col">{t('insights.status')}</th><th scope="col">{t('insights.phasesReached')}</th><th scope="col" className={cx('r')}>{t('insights.stepsOkTotal')}</th><th scope="col" className={cx('r')}>{t('insights.findings')}</th><th scope="col" className={cx('r')} title={t('insights.boardFindings')}>{t('insights.boardFindings')}</th><th scope="col" className={cx('r')}>{t('insights.failures')}</th><th scope="col">{t('insights.updated')}</th></tr></thead>
            <tbody>
              {v.chains.map(ch => {
                const isOpen = open === ch.chainId
                const toggle = () => setOpen(isOpen ? null : ch.chainId)
                return (
                  <Fragment key={ch.chainId}>
                    <tr className={cx('click')} tabIndex={0} aria-expanded={isOpen} onClick={toggle} onKeyDown={activate(toggle)} data-chain={ch.chainId}>
                      <td>{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td><div className={cx('t1')}>{ch.title}</div><div className={cx('t2')}>{ch.chainId}{ch.pathType ? ` · ${ch.pathType}` : ''}</div></td>
                      <td><span className={cx('status', ch.status ?? 'unknown')}>{ch.status ?? 'unknown'}</span></td>
                      <td><span className={cx('phase-pills')}>{PHASES.map(p => <span key={p} className={cx(ch.phases.includes(p) && 'on')}>{t(p === 'informational' ? 'insights.phaseInformational' : p === 'exploitation' ? 'insights.phaseExploitation' : 'insights.phasePostExploitation')}</span>)}</span></td>
                      <td className={cx('r', 'num')}>{ch.ok} / {ch.steps}</td>
                      <td className={cx('r', 'num')}>{ch.findings}</td>
                      <td className={cx('r', 'num')}>{ch.boardFindings || <span className={cx('faint')}>0</span>}</td>
                      <td className={cx('r', 'num')}>{ch.failures}</td>
                      <td className={cx('muted')} style={{ whiteSpace: 'nowrap' }}>{ago(ch.updatedAt)}</td>
                    </tr>
                    {isOpen && (
                      <tr className={cx('expander')}><td colSpan={9}>
                        <ChainDetail projectId={projectId} chainId={ch.chainId} raw={raw ?? v.raw} onOpenFinding={onOpenFinding} />
                      </td></tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className={cx('chart-grid')}>
        <ChartCard span={6} source="Agent" q={t('insights.whatAgentFound')} id="chart-agent-findings"
          sub={t('insights.agentFindingTypes')}
          legend={[{ label: t('insights.proofType'), color: c['chart-ev-proven'] }, { label: t('insights.observation'), color: c['chart-ev-general'] }]}
          table={{ cols: [t('insights.findingType'), t('insights.kind'), t('insights.findings')], rows: v.findingTypes.map(row => [row.type.replace(/_/g, ' '), row.proof ? t('insights.proof') : t('insights.observation'), row.count]) }}
          foot={t('insights.agentProofOnlyOnConfirmation')}>
          {v.findingTypes.length ? <HBars c={c} data={v.findingTypes.map(row => ({ ...row, label: row.type.replace(/_/g, ' ') }))} cat="label" val="count"
            colorOf={t => kindColor(String(t.type))} catWidth={170} name={t('insights.findings')} />
            : <div className={cx('empty')}>{t('insights.agentNoFinding')}</div>}
        </ChartCard>
        <Card className={cx('span-6')} icon={Lightbulb} title={t('insights.failureLessons')} flush
          sub={v.raw ? t('insights.newestFirstLessons') : t('insights.failureMetadataOnly')}>
          {v.failures.map((f, i) => (
            <div key={i} className={cx('kv')} style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 12 }}><span className={cx('mono')} style={{ fontSize: 11 }}>{f.type ?? 'failure'}</span> <span className={cx('faint')}>· {f.tool ?? '—'} · {f.chain}</span></span>
              <span className={cx('muted')} style={{ fontSize: 11.5, lineHeight: 1.5 }}>{f.lesson ?? (v.raw ? '—' : t('insights.hiddenBelowRaw'))}</span>
            </div>
          ))}
          {!v.failures.length && <div className={cx('note')}><Info size={13} />{t('insights.noFailureRecorded')}</div>}
        </Card>
      </div>
    </div>
  )
}
