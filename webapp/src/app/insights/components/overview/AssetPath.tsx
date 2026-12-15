'use client'

import type { CSSProperties } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import type { SurfaceAnswer } from '@/lib/insights/types'
import { fmt } from '../../ui/primitives'
import { cx } from '../../ui/cx'

const NODE_C: Record<string, string> = {
  Domain: 'var(--node-domain)', Subdomain: 'var(--node-subdomain)', IP: 'var(--node-ip)', Port: 'var(--node-port)',
  Service: 'var(--node-service)', BaseURL: 'var(--node-baseurl)', Endpoint: 'var(--node-endpoint)',
  Parameter: 'var(--node-parameter)', Technology: 'var(--node-technology)',
}

/** Domain → … → Parameter as the graph holds it; IP mode swaps the first nodes for the targets. */
export function AssetPath({ s }: { s: SurfaceAnswer }) {
  const { t } = useI18n()
  const c = s.counts
  const live = s.subdomainStatus.filter(x => /^(2xx|3xx|401\/403|404|5xx|other http)$/.test(x.status)).reduce((n, x) => n + x.count, 0)
  const unverified = s.subdomainStatus.find(x => x.status === 'unverified')?.count ?? 0
  const redirect = s.parameterCategories.find(p => p.category === 'redirect_params')?.count ?? 0
  const nodes: [string, string, number, string][] = s.ipMode
    ? [
      ['IP', t('assetPath.targetIps'), c.ips, t('assetPath.dedicatedUnknown').replace('{dedicated}', fmt(s.ipOwnership.dedicated)).replace('{unknown}', fmt(s.ipOwnership.unknown))],
      ['Port', t('assetPath.openPorts'), c.ports, t('assetPath.passiveOnly').replace('{count}', fmt(c.portsPassiveOnly))],
      ['Service', t('assetPath.services'), c.services, t('assetPath.nmapOsint')],
      ['BaseURL', t('assetPath.baseUrls'), c.baseUrls, t('assetPath.httpProbed')],
      ['Endpoint', t('assetPath.endpoints'), c.endpoints, t('assetPath.declaredOnly').replace('{count}', fmt(c.endpointsDeclaredOnly))],
      ['Parameter', t('assetPath.parameters'), c.parameters, t('assetPath.redirectUrlTyped').replace('{count}', fmt(redirect))],
      ['Technology', t('assetPath.technologies'), c.technologies, t('assetPath.carryKnownCves').replace('{count}', fmt(c.techWithCves))],
      ['Domain', t('assetPath.hostnames'), (s.ipHostnames?.scanned ?? 0) + (s.ipHostnames?.recorded ?? 0),
        t('assetPath.scannedRecorded').replace('{scanned}', fmt(s.ipHostnames?.scanned ?? 0)).replace('{recorded}', fmt(s.ipHostnames?.recorded ?? 0))],
    ]
    : [
      ['Domain', t('assetPath.orgDomains'), c.domains, s.domain?.isWildcardZone ? t('assetPath.wildcardZone') : t('assetPath.noWildcard')],
      ['Subdomain', t('assetPath.subdomains'), c.subdomains, t('assetPath.answeredUnverified').replace('{live}', fmt(live)).replace('{unverified}', fmt(unverified))],
      ['IP', t('assetPath.ipAddresses'), c.ips, t('assetPath.dedicatedShared').replace('{dedicated}', fmt(s.ipOwnership.dedicated)).replace('{shared}', fmt(s.ipOwnership.shared_edge))],
      ['Port', t('assetPath.openPorts'), c.ports, `${fmt(c.portsPassiveOnly)} passive only`],
      ['BaseURL', t('assetPath.baseUrls'), c.baseUrls, t('assetPath.httpProbedServices')],
      ['Endpoint', t('assetPath.endpoints'), c.endpoints, t('assetPath.declaredQuarantined').replace('{declared}', fmt(c.endpointsDeclaredOnly)).replace('{quarantined}', fmt(c.endpointsQuarantined))],
      ['Parameter', t('assetPath.parameters'), c.parameters, `${fmt(redirect)} redirect / URL-typed`],
      ['Technology', t('assetPath.technologies'), c.technologies, `${fmt(c.techWithCves)} carry known CVEs`],
    ]
  return (
    <div className={cx('path')}>
      {nodes.map(([label, name, n, d]) => (
        <div className={cx('path-node')} key={name}>
          <div className={cx('n')}>{fmt(n)}</div>
          <div className={cx('l')}><i style={{ '--c': NODE_C[label] } as CSSProperties} />{name}</div>
          <div className={cx('d')}>{d}</div>
        </div>
      ))}
    </div>
  )
}
