'use client'

import Link from 'next/link'
import { useI18n } from '@/i18n/I18nProvider'
import { Cloud, LockKeyhole, Network, Server, Share2 } from 'lucide-react'
import type { ChartColors } from '@/app/insights/utils/chartTheme'
import type { InsightsSummary, SurfaceAnswer } from '@/lib/insights/types'
import { Card, Legend, SegBar, fmt } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import { ChartCard, HBars, HStack, type Series } from '../charts/ChartKit'
import { AssetPath } from '../overview/AssetPath'
import { COVERAGE_LABEL, COVERAGE_PARTS, ReconGapsList } from '../overview/CoverageCard'

const PORT_CLASS = { web: 'insights.portClassWeb', admin: 'insights.portClassAdmin', database: 'insights.portClassDatabase', other: 'insights.portClassOther' } as const

export function SurfaceTab({ projectId, s, surface, state, c }: {
  projectId: string; s: InsightsSummary; surface: SurfaceAnswer | undefined; state: 'ok' | 'loading' | 'error'; c: ChartColors
}) {
  const { t } = useI18n()
  if (!surface) {
    return <Card>{state === 'loading' ? <div className={cx('loading')}>{t('insights.surfaceReading')}</div> : <div className={cx('err')}>{t('insights.surfaceUnreadable')}</div>}</Card>
  }
  const own = surface.ipOwnership
  const ownParts = [
    { label: t('insights.dedicated'), value: own.dedicated, color: c['chart-cat-1'] },
    { label: t('insights.sharedEdge'), value: own.shared_edge, color: c['chart-cat-2'] },
    { label: t('insights.unknownOrNotAttributed'), value: own.unknown, color: c['chart-cat-3'] },
  ]
  const portCls: Record<keyof typeof PORT_CLASS, string> = { web: c['chart-cat-1'], admin: c['chart-cat-2'], database: c['chart-cat-3'], other: c['chart-cat-4'] }
  const covKeys: Series[] = COVERAGE_PARTS.map(p => ({ key: p.key, label: t(p.key === 'complete' ? 'insights.coverageComplete' : p.key === 'no_input' ? 'insights.coverageNoInput' : p.key === 'partial' ? 'insights.coveragePartial' : p.key === 'not_scanned' ? 'insights.coverageNotScanned' : 'insights.coverageFailed'), color: c[p.token] }))
  const covRows = (['nuclei', 'js_recon'] as const).flatMap(m => {
    const x = s.coverage?.[m]
    return x && x.recorded ? [{ name: t(m === 'nuclei' ? 'insights.coverageNuclei' : 'insights.coverageJsAnalysis'), ...x }] : []
  })
  const params = surface.parameterCategories.filter(p => p.category !== 'other')
    .map(p => ({ ...p, label: t(p.category === 'redirect_params' ? 'insights.redirectParameters' : p.category === 'url_params' ? 'insights.urlParameters' : p.category === 'query_params' ? 'insights.queryParameters' : 'insights.otherParameters') }))
  const hasStatus = surface.subdomainStatus.length > 0
  const cert = surface.certificates
  const graphHref = `/graph?project=${encodeURIComponent(projectId)}`
  return (
    <div className={cx('col')}>
      <Card icon={Network} title={t('insights.assetPath')} flush
        sub={surface.ipMode ? t('insights.surfaceIpModeDescription') : t('insights.surfaceDomainModeDescription')}
        actions={<Link className={cx('btn')} href={graphHref}><Share2 size={13} />{t('insights.openGraphMap')}</Link>}>
        <AssetPath s={surface} />
      </Card>

      <section className={cx('chart-group')} aria-label={t('insights.hostsAddresses')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.hostsAddresses')}</h3><p>{t('insights.hostsAnswer')}</p></div>
        <div className={cx('chart-grid')}>
          {hasStatus && (
            <ChartCard span={6} source="Recon" q={t('insights.whatHostsAnswer')} id="chart-subdomain-status"
              sub={t('insights.subdomainStatusDescription')}
              table={{ cols: ['Status', 'Subdomains'], rows: surface.subdomainStatus.map(x => [x.label, x.count]) }}
              foot={t('insights.subdomainsResolvedFoot').replace('{resolved}', fmt(surface.counts.subdomainsResolved)).replace('{total}', fmt(surface.counts.subdomains))}>
              <HBars c={c} data={surface.subdomainStatus} cat="label" val="count" color={c['chart-cat-1']} catWidth={168} name={t('insights.subdomains')} />
            </ChartCard>
          )}
          <Card className={cx(hasStatus ? 'span-6' : 'span-12')} icon={Cloud} title={t('insights.edgeOrigins')} flush
            sub={t('insights.ipOwnershipDescription')}>
            <div style={{ padding: '14px 16px 6px' }}><SegBar parts={ownParts} tall /><div style={{ marginTop: 8 }}><Legend items={ownParts} /></div></div>
            {own.cdn.map(x => <div className={cx('kv')} key={x.name}><span className={cx('k')}>{t('insights.cdnPrefix')} · {x.name}</span><span className={cx('v')}>{fmt(x.count)}</span></div>)}
            {surface.ipMode && surface.ipHostnames && <>
              <div className={cx('kv')}><span className={cx('k')}>{t('insights.hostnamesScanned')}</span><span className={cx('v')}>{fmt(surface.ipHostnames.scanned)}</span></div>
              <div className={cx('kv')}><span className={cx('k')}>{t('insights.hostnamesRecorded')}</span><span className={cx('v')}>{fmt(surface.ipHostnames.recorded)}</span></div>
              {surface.ipHostnames.reasons.map(x => (
                <div className={cx('kv')} key={x.reason}><span className={cx('k', 'mono')} style={{ paddingLeft: 12, fontSize: 11 }}>{x.reason}</span><span className={cx('v')} style={{ fontWeight: 400 }}>{fmt(x.count)}</span></div>
              ))}
            </>}
            {!surface.ipMode && <div className={cx('kv')}><span className={cx('k')}>{t('insights.originsBehindCdn')}</span><span className={cx('v')}>{fmt(surface.origins.originsFound)}</span></div>}
            {!surface.ipMode && <div className={cx('kv')}><span className={cx('k')}>{t('insights.wafBypassFindings')}</span><span className={cx('v')}>{fmt(surface.origins.wafBypass)}</span></div>}
          </Card>
        </div>
      </section>

      <section className={cx('chart-group')} aria-label={t('insights.portsServices')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.portsServices')}</h3><p>{t('insights.portServiceDescription')}</p></div>
        <div className={cx('chart-grid')}>
          <ChartCard span={5} source="Recon" q={t('insights.portsOnMostHosts')} id="chart-ports"
            sub={t('insights.portNodesDescription')}
            legend={(Object.keys(PORT_CLASS) as (keyof typeof PORT_CLASS)[]).map(k => ({ label: PORT_CLASS[k], color: portCls[k] }))}
            table={{ cols: [t('insights.port'), t('insights.service'), t('insights.class'), t('insights.hosts'), t('insights.passiveOnly')], rows: surface.ports.map(p => [p.number, p.service, PORT_CLASS[p.cls], p.hosts, p.passiveOnly]) }}>
            {surface.ports.length ? <HBars c={c} data={surface.ports.map(p => ({ ...p, label: `${p.number} · ${p.service}` }))} cat="label" val="hosts"
              colorOf={p => portCls[p.cls as keyof typeof PORT_CLASS]} catWidth={120} name={t('insights.hosts')} />
              : <div className={cx('empty')}>{t('insights.noOpenPort')}</div>}
          </ChartCard>
          <Card className={cx('span-7')} icon={Server} title={t('insights.exposedServices')} sub={t('insights.exposedServicesSub')} flush>
            {surface.services.length ? (
              <div className={cx('tbl-wrap')}>
                <table className={cx('tbl')}>
                  <thead><tr><th scope="col">{t('insights.serviceProduct')}</th><th scope="col" className={cx('r')}>{t('insights.port')}</th><th scope="col" className={cx('r')}>{t('insights.hosts')}</th><th scope="col" className={cx('r')}>{t('insights.cves')}</th><th scope="col" className={cx('r')}>KEV</th></tr></thead>
                  <tbody>
                    {surface.services.map(x => (
                      <tr key={`${x.product}|${x.port}|${x.version ?? ''}`}>
                        <td><div className={cx('t1')} style={{ fontSize: 12 }}>{x.product}</div><div className={cx('t2')}>{x.service}{x.version ? ` · ${x.version}` : ` · ${t('insights.versionUnknown')}`}</div></td>
                        <td className={cx('r', 'num', 'mono')}>{x.port}</td><td className={cx('r', 'num')}>{fmt(x.hosts)}</td>
                        <td className={cx('r', 'num')}>{x.cves || <span className={cx('faint')}>0</span>}</td>
                        <td className={cx('r', 'num')}>{x.kev ? <span className={cx('signal', 'kev')}>{x.kev}</span> : <span className={cx('faint')}>0</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <div className={cx('empty')}>{t('insights.noServiceRecorded')}</div>}
          </Card>
        </div>
      </section>

      <section className={cx('chart-group')} aria-label={t('insights.webSurface')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.webSurface')}</h3><p>{t('insights.webSurfaceSub')}</p></div>
        <div className={cx('chart-grid')}>
          <ChartCard span={7} source="Recon" q={t('insights.webEntryPoints')} id="chart-entry-points"
            sub={t('insights.endpointCategoryDescription')}
            legend={[{ label: t('insights.observed'), color: c['chart-cat-1'] }, { label: t('insights.declaredOnly'), color: c['chart-cat-2'] }]}
            table={{ cols: [t('insights.category'), t('insights.observed'), t('insights.declaredOnly'), t('insights.quarantined'), t('insights.anonymous2xx')], rows: surface.endpointCategories.map(e => [e.category, e.observed, e.declaredOnly, e.quarantined, e.anon2xx]) }}
            foot={t('insights.anonymous2xxFoot')}>
            {surface.endpointCategories.length ? <HStack c={c} data={surface.endpointCategories} cat="category" catWidth={110} barSize={13}
              series={[{ key: 'observed', label: t('insights.observed'), color: c['chart-cat-1'] }, { key: 'declaredOnly', label: t('insights.declaredOnly'), color: c['chart-cat-2'] }]} />
              : <div className={cx('empty')}>{t('insights.noEndpoint')}</div>}
          </ChartCard>
          <ChartCard span={5} source="Recon" q={t('insights.testableParameters')} id="chart-parameters"
            sub={t('insights.parameterCategoryDescription')}
            table={{ cols: [t('insights.category'), t('insights.parameters')], rows: params.map(p => [p.label, p.count]) }}
            foot={t('insights.graphqlFoot').replace('{endpoints}', fmt(surface.graphql.endpoints)).replace('{introspection}', fmt(surface.graphql.introspection)).replace('{ide}', fmt(surface.graphql.ideExposed))}>
            {params.length ? <HBars c={c} data={params} cat="label" val="count" color={c['chart-cat-1']} catWidth={120} name={t('insights.parameters')} />
              : <div className={cx('empty')}>{t('insights.noCategorisedParameter')}</div>}
          </ChartCard>
        </div>
      </section>

      <section className={cx('chart-group')} aria-label={t('insights.certificatesCoverage')}>
        <div className={cx('chart-group-h')}><h3>{t('insights.certificatesCoverage')}</h3><p>{t('insights.certificatesCoverageSub')}</p></div>
        <div className={cx('chart-grid')}>
          <Card className={cx('span-4')} icon={LockKeyhole} title={t('insights.tlsCertificates')} flush
            sub={t('insights.certificateDescription')}>
            {([[t('insights.expiringWithin30Days'), cert.expiringSoon, 'warn'], [t('insights.expired'), cert.expired, 'danger'], [t('insights.selfSigned'), cert.selfSigned, 'amber'], [t('insights.nameMismatch'), cert.mismatched, 'amber']] as const).map(([k, v, cls]) => (
              <div className={cx('kv')} key={k}><span className={cx('k')}>{k}</span><span className={cx('v')}>{v ? <span className={cx('chip', cls, 'sm')}>{fmt(v)}</span> : 0}</span></div>
            ))}
            <div className={cx('kv')}><span className={cx('k')}>{t('insights.total')}</span><span className={cx('v')}>{fmt(cert.total)}</span></div>
          </Card>
          <ChartCard span={8} source="Recon" q={t('insights.coverageCleanQuestion')} id="chart-coverage"
            sub={t('insights.coverageChartDescription')}
            legend={covKeys} table={{ cols: [t('insights.module'), ...covKeys.map(k => k.label)], rows: covRows.map(r => [r.name, ...COVERAGE_PARTS.map(p => r[p.key])]) }}
            foot={t('insights.coverageStampsFoot')}>
            {s.coverage === null ? <div className={cx('err')}>{t('insights.coverageUnreadable')}</div>
              : covRows.length ? <HStack c={c} data={covRows} cat="name" catWidth={84} barSize={22} height={110} series={covKeys} />
                : <div className={cx('empty')}>{t('insights.coverageNotRecordedProject')}</div>}
            <ReconGapsList gaps={s.reconGaps} />
          </ChartCard>
        </div>
      </section>
    </div>
  )
}
