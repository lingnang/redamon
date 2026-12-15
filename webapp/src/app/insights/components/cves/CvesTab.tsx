'use client'

import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { ArrowUpRight, Bug, ChevronLeft, ChevronRight, Search, ShieldCheck } from 'lucide-react'
import type { ChartColors } from '@/app/insights/utils/chartTheme'
import type { CvesAnswer } from '@/lib/insights/types'
import { AGENT_SOURCE, GRADES, sourceLabel, type Grade } from '@/lib/insights/vocab'
import { Card, Segmented, activate, fmt } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import { useCves } from '../../hooks/useInsights'
import { ChartCard, Dots, HBars, HStack, type Series } from '../charts/ChartKit'

const EVIDENCE: Record<Grade, { cls: string; text: MessageKey }> = {
  proven: { cls: 'reportable', text: 'cve.provenOnTarget' },
  scanner: { cls: 'candidate', text: 'cve.scannerHit' },
  association: { cls: '', text: 'cve.associationOnly' },
}
/** `scanner` means a counted finding cites the CVE, and that finding may be the agent's own. */
const GRADE_TITLE: Record<Grade, MessageKey> = {
  proven: 'cve.exploitedOnTarget',
  scanner: 'cve.citedByFinding',
  association: 'cve.knownForTechnology',
}
const FILTERS = [
  { value: 'all', label: 'All' }, { value: 'kev', label: 'KEV' }, { value: 'epss', label: 'EPSS ≥ 0.1' },
  { value: 'hit', label: 'Scanner hit' }, { value: 'proven', label: 'Proven' }, { value: 'assoc', label: 'Association only' },
] as const
type Filter = (typeof FILTERS)[number]['value']
const GRADE_FILTER: Record<Grade, Filter> = { association: 'assoc', scanner: 'hit', proven: 'proven' }
const PAGE = 50
// Each search re-reads every CVE of the project on the server (5 Neo4j queries, then an
// in-memory filter), so the box asks once per pause in typing.
const SEARCH_DEBOUNCE_MS = 300

export function CvesTab({ projectId, c, onOpenFinding }: { projectId: string; c: ChartColors; onOpenFinding: (id: string) => void }) {
  const { t } = useI18n()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [typed, setTyped] = useState('')
  const [cursor, setCursor] = useState(0)
  useEffect(() => {
    if (typed === q) return
    const t = setTimeout(() => { setQ(typed); setCursor(0) }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [typed, q])
  const query = useCves(projectId, filter, q, cursor)
  // The charts read every CVE; they come with any page, so the first answer keeps them while the table pages.
  const v: CvesAnswer | undefined = query.data
  if (!v) {
    return <Card>{query.isError ? <div className={cx('err')}>{t('insights.cveExposureUnreadable')}</div> : <div className={cx('loading')}>{t('insights.readingCveExposure')}</div>}</Card>
  }
  const k = v.kpis
  // A chart narrows the CVE table in place: a search term or an evidence filter, then the table.
  const narrow = ({ term = '', to = 'all' }: { term?: string; to?: Filter }) => {
    setTyped(term); setQ(term); setFilter(to); setCursor(0)
    document.getElementById('insights-cve-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const ev = { general: c['chart-ev-general'], scanner: c['chart-ev-scanner'], proven: c['chart-ev-proven'] }
  const gradeSeries: Series[] = [
    { key: 'association', label: t('cve.associationOnly'), color: ev.general },
    { key: 'scanner', label: t('cve.scannerHitOnTarget'), color: ev.scanner },
    { key: 'proven', label: t('cve.provenOnTarget'), color: ev.proven },
  ]
  const kevSeries: Series[] = [{ key: 'kev', label: t('cve.kevCves'), color: c['chart-kev'] }, { key: 'other', label: t('cve.otherCves'), color: c['chart-kev-other'] }]
  const byEpss = [...v.scatter].sort((a, b) => b.epss - a.epss)
  const page = Math.floor(cursor / PAGE) + 1
  return (
    <div className={cx('col')}>
      <section className={cx('card')} aria-label={t('insights.cveFigures')}>
        <div className={cx('stats')} style={{ '--cols': 6 } as React.CSSProperties}>
          {([
            [t('cve.cvesOnObservedTech'), k.total, t('cve.neverLookedUp').replace('{count}', fmt(k.noIntel))],
            [t('cve.inCisaKev'), k.kev, 'CVE.kev'],
            ['EPSS ≥ 0.5', k.epss50, 'CVE.epss_score'],
            [t('cve.publicPoc'), k.poc, 'CVE.has_poc'],
            [t('cve.scannerHitOnTarget'), k.corroborated, t('cve.scannerHitDescription')],
            [t('cve.provenOnTarget'), k.proven, 'EXPLOITED_CVE / agent proof'],
          ] as const).map(([l, n, d]) => (
            <div className={cx('stat')} key={l}><div className={cx('v')}>{fmt(n)}</div><div className={cx('l')}>{l}</div><div className={cx('d', 'mono')}>{d}</div></div>
          ))}
        </div>
      </section>

      <Card icon={ShieldCheck} title={t('insights.proofOnTarget')} flush
        sub={t('cve.provenFindingsSub')}
        actions={<span className={cx('count-pill')}>{v.evidence ? `${fmt(v.evidence.length)} ${t('cve.records')}` : t('cve.unknown')}</span>}>
        {v.evidence === null ? <div className={cx('err')}>{t('insights.proofListUnreadable')}</div>
          : !v.evidence.length ? <div className={cx('empty')}><ShieldCheck size={22} /><b>{t('insights.noProofYet')}</b>{t('insights.proofRecordedRule')}</div> : (
            <div className={cx('tbl-wrap')}>
              <table className={cx('tbl')}>
                <thead><tr><th scope="col">{t('insights.evidence')}</th><th scope="col">{t('insights.finding')}</th><th scope="col">{t('insights.target')}</th><th scope="col">CVE</th><th scope="col">{t('insights.whatShown')}</th><th aria-label={t('cve.open')} /></tr></thead>
                <tbody>
                  {v.evidence.map(e => (
                    <tr key={`${e.label}:${e.findingId}`} className={cx('click')} tabIndex={0} onClick={() => onOpenFinding(e.findingId)}
                      onKeyDown={activate(() => onOpenFinding(e.findingId))} aria-label={t('cve.openEvidence').replace('{title}', e.title)}>
                      <td><span className={cx('chip', 'reportable')}>{e.kind}</span></td>
                      <td><div className={cx('t1')}>{e.title || e.findingId}</div></td>
                      <td className={cx('mono')} style={{ fontSize: 11 }}>{e.target}</td>
                      <td className={cx('mono', 'nowrap')} style={{ fontSize: 11 }}>{e.cves.join(', ') || <span className={cx('faint')}>—</span>}</td>
                      <td className={cx('muted')} style={{ fontSize: 11.5 }}>{e.text}</td>
                      <td className={cx('r')}><button type="button" className={cx('open-btn')} tabIndex={-1} aria-hidden="true"
                        onClick={ev2 => { ev2.stopPropagation(); onOpenFinding(e.findingId) }}><ArrowUpRight size={13} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Card>

      <div className={cx('chart-grid')}>
        <ChartCard span={7} source="Graph" q={t('cve.severeLikelyExploited')} id="chart-cvss-epss"
          sub={t('cve.scatterSub')}
          legend={[{ label: t('cve.inCisaKev'), color: c['chart-kev'] }, { label: t('cve.notInKev'), color: c['chart-kev-other'] }]}
          table={{ cols: [t('cve.cve'), 'CVSS', 'EPSS', 'KEV', t('cve.technology')], rows: byEpss.map(p => [p.id, p.cvss, `${(p.epss * 100).toFixed(1)}%`, p.kev ? t('common.yes') : t('common.no'), p.tech]), onRow: i => narrow({ term: byEpss[i].id }) }}
          foot={t('cve.scatterFoot').replace('{count}', fmt(k.noIntel))}>
          {v.scatter.length ? <Dots c={c} data={v.scatter} x="cvss" y="epss" xLabel="CVSS" yLabel="EPSS" xDomain={[0, 10]} yDomain={[0, 1]} refX={7} refY={0.1}
            yFmt={x => `${Math.round(x * 100)}%`} groupOf={p => (p.kev ? 'kev' : 'no')}
            groups={[{ key: 'no', label: t('cve.notInKev'), color: c['chart-kev-other'] }, { key: 'kev', label: t('cve.inCisaKev'), color: c['chart-kev'] }]} height={270}
            onClick={p => narrow({ term: String(p.id) })}
            title={p => (<>
              <div style={{ fontWeight: 600 }} className={cx('mono')}>{String(p.id)}</div>
              <div className={cx('tt-h')}>{String(p.tech)}</div>
              <div className={cx('tt-row')}><b>{Number(p.cvss).toFixed(1)}</b><span>CVSS</span></div>
              <div className={cx('tt-row')}><b>{(Number(p.epss) * 100).toFixed(1)}%</b><span>EPSS</span></div>
              {p.kev ? <div className={cx('tt-row')}><span className={cx('signal', 'kev')}>KEV</span></div> : null}
              <div className={cx('tt-row')}><span>{t('cve.evidenceLabel').replace('{grade}', String(p.grade))}</span></div>
            </>)} />
            : <div className={cx('empty')}>{k.total
              ? t('cve.scatterNoScore')
              : t('insights.noCveTechnology')}</div>}
        </ChartCard>
        <ChartCard span={5} source="Graph" q={t('cve.evidenceBySeverity')} id="chart-severity-grade"
          sub={t('cve.severitySub')}
          legend={gradeSeries}
          table={{ cols: [t('cve.severity'), ...gradeSeries.map(g => g.label)], rows: v.severityGrade.map(r => [r.severity, ...GRADES.map(g => r[g])]) }}
          foot={t('cve.segmentFilterHint')}>
          {v.severityGrade.length ? <HStack c={c} data={v.severityGrade} cat="severity" series={gradeSeries} catWidth={70} barSize={26} height={250}
            onClick={(_r, key) => narrow({ to: GRADE_FILTER[key as Grade] })} />
            : <div className={cx('empty')}>{t('cve.noCveAssociated')}</div>}
        </ChartCard>
      </div>

      <Card id="insights-cve-table" icon={Bug} title={t('insights.cveExposureObserved')} flush
        sub={t('cve.tableSub')}
        actions={<Segmented label={t('cve.evidenceFilter')} value={filter} onChange={x => { setFilter(x); setCursor(0) }} options={FILTERS.map(x => ({ ...x, label: t(`cve.filter.${x.value}`) }))} />}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-default)' }}>
          <label className={cx('search')}><Search size={13} />
            <input aria-label={t('insights.searchCves')} placeholder={t('insights.searchCvePlaceholder')} value={typed} onChange={e => setTyped(e.target.value)} />
          </label>
        </div>
        <div className={cx('tbl-wrap')}>
          <table className={cx('tbl')}>
            <thead><tr><th scope="col">{t('insights.cveWeakness')}</th><th scope="col">{t('insights.cvss')}</th><th scope="col">{t('insights.threatIntel')}</th><th scope="col">{t('insights.technology')}</th><th scope="col">{t('insights.observedOn')}</th><th scope="col">{t('insights.evidence')}</th></tr></thead>
            <tbody>
              {v.rows.map(r => (
                <tr key={r.id} data-cve={r.id}>
                  <td><div className={cx('t1', 'mono')} style={{ fontSize: 12 }}>{r.id}</div><div className={cx('t2')}>{r.cwe ? `${r.cwe}${r.cweName ? ` · ${r.cweName}` : ''}` : t('cve.weaknessNotRecorded')}</div></td>
                  <td style={{ whiteSpace: 'nowrap' }}><span className={cx('sev', r.severity ?? 'unknown')}>{r.cvss === null ? '—' : r.cvss.toFixed(1)}</span></td>
                  <td>{r.intelAt === null
                    ? <span className={cx('faint')} style={{ fontSize: 11 }} title={t('insights.cveNotLookedUp')}>{t('insights.intelNotLookedUp')}</span>
                    : <span className={cx('signals')}>
                      {r.kev && <span className={cx('signal', 'kev')}>KEV</span>}
                      {r.epss !== null ? <span className={cx('signal')}>EPSS {(r.epss * 100).toFixed(r.epss < 0.1 ? 1 : 0)}%</span> : <span className={cx('signal')}>{t('insights.noEpssScore')}</span>}
                      {r.has_poc && <span className={cx('signal')}>PoC</span>}
                      {r.has_template && <span className={cx('signal')}>{t('insights.template')}</span>}
                    </span>}
                  </td>
                  <td><div className={cx('t1')} style={{ fontSize: 12, fontWeight: 500 }}>{r.tech ?? '—'}</div><div className={cx('t2')}>{r.version ?? ''}</div></td>
                  <td>{r.hosts.length ? <><div className={cx('mono')} style={{ fontSize: 11 }}>{r.hosts[0]}</div>{r.hostCount > 1 && <span className={cx('sub')}>{t('insights.more').replace('{count}', String(r.hostCount - 1))}</span>}</> : <span className={cx('faint')}>{t('insights.notRecorded')}</span>}</td>
                  <td>
                    <span className={cx('chip', EVIDENCE[r.grade].cls)} title={t(GRADE_TITLE[r.grade])}>{t(EVIDENCE[r.grade].text)}</span>
                    {r.citedBy.length > 0 && (
                      <span className={cx('sub')}>
                        {t('cve.citedBy').replace('{count}', String(r.citedBy.length))}{r.citedBy.some(x => x.disposition === 'excluded') ? ` (${t('cve.someExcluded')})` : ''}
                        {r.citedBy.some(x => x.source === AGENT_SOURCE) ? ` · ${t('insights.redamonAgent')}` : ''}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {!v.rows.length && <tr><td colSpan={6}><div className={cx('empty')}><b>{t('insights.noCveMatches')}</b></div></td></tr>}
            </tbody>
          </table>
        </div>
        <div className={cx('card-f')}>
          <span>{query.isFetching ? t('cve.reading') : ''}{t('cve.sortHint')}{v.truncated ? ` · ${t('cve.truncated')}` : ''}</span><span className={cx('grow')} />
          <span className={cx('pager')}>
            <button type="button" className={cx('icon-btn')} disabled={cursor <= 0} aria-label={t('insights.previousPage')} onClick={() => setCursor(Math.max(0, cursor - PAGE))}><ChevronLeft size={14} /></button>
            <span className={cx('num')}>{t('cve.page').replace('{page}', String(page))}</span>
            <button type="button" className={cx('icon-btn')} disabled={!v.next} aria-label={t('insights.nextPage')} onClick={() => v.next && setCursor(Number(v.next))}><ChevronRight size={14} /></button>
          </span>
        </div>
      </Card>

      <section className={cx('chart-group')} aria-label={t('insights.exposureSources')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.exposureSources')}</h3><p>{t('insights.exposureSourcesDescription')}</p></div>
        <div className={cx('chart-grid')}>
          <ChartCard span={5} source="Graph" q={t('cve.evidenceStrength')} id="chart-ladder"
            sub={t('cve.ladderSub')}
            legend={[['general', t('cve.aboutCveGeneral')], ['scanner', t('cve.seenOnTarget')], ['proven', t('cve.provenOnTarget')]].map(([key, l]) => ({ label: l, color: ev[key as keyof typeof ev] }))}
            table={{ cols: [t('cve.signal'), t('cve.class'), 'CVEs'], rows: v.ladder.map(l => [l.step, l.cls, l.count]) }} foot={t('cve.stepsAreCounts')}>
            <HBars c={c} data={v.ladder} cat="step" val="count" colorOf={r => ev[r.cls as keyof typeof ev]} catWidth={200} name={t('cve.cves')} />
          </ChartCard>
          <ChartCard span={7} source="Graph" q={t('cve.technologiesWithCves')} legend={kevSeries} id="chart-techs"
            sub={t('cve.techSub')}
            table={{ cols: [t('cve.technology'), t('cve.version'), 'CVEs', 'KEV', t('cve.maxEpss'), t('insights.hosts')], rows: (v.techs ?? []).map(t => [t.tech, t.version ?? '—', t.cves, t.kev, t.maxEpss === null ? '—' : `${(t.maxEpss * 100).toFixed(0)}%`, t.hosts]), onRow: i => narrow({ term: v.techs![i].tech }) }}
            foot={t('cve.techBarHint')}>
            {v.techs === null ? <div className={cx('err')}>{t('insights.techSeenUnreadable')}</div>
              : v.techs.length ? <HStack c={c} data={v.techs.slice(0, 8).map(t => ({ name: `${t.tech}${t.version ? ` ${t.version}` : ''}`, tech: t.tech, kev: t.kev, other: t.cves - t.kev }))}
                cat="name" catWidth={190} series={kevSeries} onClick={r => narrow({ term: String(r.tech) })} />
                : <div className={cx('empty')}>{t('insights.noKnownCveTech')}</div>}
          </ChartCard>
          <ChartCard span={6} source="Graph" q={t('cve.hostsWithMostExposure')} legend={kevSeries} id="chart-cve-hosts"
            sub={t('cve.hostsSub')}
            table={{ cols: [t('insights.host'), t('cve.kevCves'), t('cve.otherCves')], rows: (v.hostsTop ?? []).map(h => [h.host, h.kev, h.other]), onRow: i => narrow({ term: v.hostsTop![i].host }) }}
            foot={t('cve.hostBarHint')}>
            {v.hostsTop === null ? <div className={cx('err')}>{t('cve.hostsUnreadable')}</div>
              : v.hostsTop.length ? <HStack c={c} data={v.hostsTop} cat="host" catWidth={190} series={kevSeries} onClick={r => narrow({ term: String(r.host) })} />
                : <div className={cx('empty')}>{t('insights.noHostKnownCve')}</div>}
          </ChartCard>
          <ChartCard span={6} source="Graph" q={t('cve.recurringWeaknessClasses')} id="chart-cwes"
            sub={t('cve.cweSub')}
            table={{ cols: ['CWE', t('cve.name'), 'CVEs'], rows: v.cwes.map(w => [w.cwe, w.name ?? '—', w.count]), onRow: i => narrow({ term: v.cwes[i].cwe }) }}
            foot={t('cve.cweBarHint')}>
            {v.cwes.length ? <HBars c={c} data={v.cwes.map(w => ({ ...w, label: w.name ? `${w.cwe} · ${w.name}` : w.cwe }))} cat="label" val="count" color={c['chart-cat-1']} catWidth={270} name="CVEs"
              onClick={r => narrow({ term: String(r.cwe) })} />
              : <div className={cx('empty')}>{t('insights.noWeaknessClass')}</div>}
          </ChartCard>
        </div>
      </section>
    </div>
  )
}
