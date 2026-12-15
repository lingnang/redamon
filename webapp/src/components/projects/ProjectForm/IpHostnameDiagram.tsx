'use client'

/**
 * The "How it works" diagram of one hostname mode (04_ui_spec.md §4): three
 * lanes (discover, decide, scan), a graph strip and a traffic strip. One
 * component, four configurations, all read from ipHostnameModes.ts.
 *
 * The lanes are HTML boxes rather than one SVG drawing so they can stack under
 * each other in a narrow modal (the arrows, inline SVG, turn to point down);
 * the graph strip is inline SVG in the graph's own node colours, so IP,
 * ExternalDomain, Subdomain and Domain look as they do on the graph page.
 *
 * The figure is `role="img"` with the mode's summary as its label; the modal
 * renders the same steps as a visible list under it, which is what a screen
 * reader reads in full.
 */
import { NODE_COLORS } from '@/app/graph/config/colors'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { type IpHostnameMode, ipHostnameModeInfo } from './ipHostnameModes'
import styles from './IpHostnameDiagram.module.css'

const DISCOVER_SOURCE_KEYS: MessageKey[] = [
  'projects.ipHostname.diagram.source.reverseDns',
  'projects.ipHostname.diagram.source.tlsCertificates',
  'projects.ipHostname.diagram.source.passiveDns',
  'projects.ipHostname.diagram.source.redirects',
]

const MODE_SUFFIX: Record<IpHostnameMode, string> = {
  ip_only: 'ipOnly', record_only: 'recordOnly', record_filter: 'recordFilter', scan_all: 'scanAll',
}

const NODE_LABEL_KEYS: Readonly<Record<string, MessageKey>> = {
  cert: 'projects.ipHostname.diagram.node.certificate',
  ip: 'projects.ipHostname.diagram.node.ip',
  ext: 'projects.ipHostname.diagram.node.externalDomain',
  sub: 'projects.ipHostname.diagram.node.subdomain',
  dom: 'projects.ipHostname.diagram.node.domain',
}

function Arrow() {
  return (
    <svg className={styles.arrow} viewBox="0 0 28 14" aria-hidden="true" focusable="false">
      <path className={styles.arrowLine} d="M1 7h22" />
      <path className={styles.arrowHead} d="M18 2l7 5-7 5z" />
    </svg>
  )
}

interface GraphNode { id: string; label: string; x: number; y: number; type: keyof typeof NODE_COLORS }
interface GraphEdge { from: string; to: string; label?: string; dashed?: boolean }

const NODES: Record<string, GraphNode> = {
  cert: { id: 'cert', label: 'Certificate', x: 46, y: 46, type: 'Certificate' },
  ip: { id: 'ip', label: 'IP', x: 150, y: 46, type: 'IP' },
  ext: { id: 'ext', label: 'ExternalDomain (recorded)', x: 262, y: 20, type: 'ExternalDomain' },
  sub: { id: 'sub', label: 'Subdomain (scanned)', x: 262, y: 74, type: 'Subdomain' },
  dom: { id: 'dom', label: 'Domain', x: 360, y: 74, type: 'Domain' },
}

const GRAPH: Record<'ip' | 'recorded' | 'scanned', { nodes: string[]; edges: GraphEdge[] }> = {
  ip: { nodes: ['cert', 'ip'], edges: [{ from: 'ip', to: 'cert' }] },
  recorded: {
    nodes: ['cert', 'ip', 'ext'],
    edges: [{ from: 'ip', to: 'cert' }, { from: 'ext', to: 'ip', label: 'SEEN_ON', dashed: true }],
  },
  scanned: {
    nodes: ['cert', 'ip', 'ext', 'sub', 'dom'],
    edges: [
      { from: 'ip', to: 'cert' },
      { from: 'ext', to: 'ip', label: 'SEEN_ON', dashed: true },
      { from: 'sub', to: 'ip', label: 'RESOLVES_TO' },
      { from: 'dom', to: 'sub' },
    ],
  },
}

function GraphStrip({ kind, t }: { kind: 'ip' | 'recorded' | 'scanned'; t: (key: MessageKey) => string }) {
  const { nodes, edges } = GRAPH[kind]
  return (
    <svg className={styles.graphSvg} viewBox="0 0 420 100" aria-hidden="true" focusable="false">
      {edges.map(e => {
        const a = NODES[e.from]
        const b = NODES[e.to]
        return (
          <g key={`${e.from}-${e.to}`} data-edge={e.label ?? 'link'}>
            <line
              className={`${styles.edge} ${e.dashed ? styles.edgeDashed : ''}`}
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
            />
            {e.label && (
              <text className={styles.edgeLabel} x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4} textAnchor="middle">
                {e.label}
              </text>
            )}
          </g>
        )
      })}
      {nodes.map(id => {
        const n = NODES[id]
        return (
          <g key={id} data-node={n.type}>
            <circle cx={n.x} cy={n.y} r={9} style={{ fill: NODE_COLORS[n.type] }} className={styles.node} />
            <text className={styles.nodeLabel} x={n.x} y={n.y + 22} textAnchor="middle">{t(NODE_LABEL_KEYS[n.id])}</text>
          </g>
        )
      })}
    </svg>
  )
}

export function IpHostnameDiagram({ mode }: { mode: IpHostnameMode }) {
  const { t } = useI18n()
  const info = ipHostnameModeInfo(mode)
  const d = info.diagram
  const suffix = MODE_SUFFIX[info.mode]
  const diagramText = (field: 'ariaLabel' | 'decide' | 'scanNames' | 'graphCaption' | 'traffic') =>
    t(`projects.ipHostname.diagram.${suffix}.${field}` as MessageKey)
  const off = d.discover === 'off'
  return (
    <figure className={styles.diagram} role="img" aria-label={diagramText("ariaLabel")} data-mode={info.mode}>
      <div className={styles.lanes}>
        <div
          className={`${styles.lane} ${off ? styles.laneOff : ''}`}
          data-element="discover"
          data-state={d.discover}
        >
          <span className={styles.laneTitle}>{t('projects.ipHostname.diagram.discover')}</span>
          <ul className={styles.sources}>
            {DISCOVER_SOURCE_KEYS.map(k => <li key={k}>{t(k)}</li>)}
          </ul>
          {off && <span className={styles.offTag}>{t('projects.ipHostname.diagram.off')}</span>}
          {d.passiveChip && (
            <span className={styles.chip} data-element="passive-chip">{t('projects.ipHostname.diagram.passiveSearch')}</span>
          )}
        </div>
        <Arrow />
        <div
          className={`${styles.lane} ${d.decide.dimmed ? styles.laneOff : ''}`}
          data-element="decide"
          data-state={d.decide.dimmed ? 'off' : 'active'}
        >
          <span className={styles.laneTitle}>{t('projects.ipHostname.diagram.decideTitle')}</span>
          <p className={styles.decideText}>{diagramText('decide')}</p>
          {d.decide.confirmedChip && (
            <span className={`${styles.chip} ${styles.chipDanger}`} data-element="confirmed-chip">{t('projects.ipHostname.diagram.confirmed')}</span>
          )}
        </div>
        <Arrow />
        <div className={`${styles.lane} ${styles.laneScan}`} data-element="scan" data-state="active">
          <span className={styles.laneTitle}>{t('projects.ipHostname.diagram.scanTitle')}</span>
          <div className={styles.scanBox}>
            <strong>{t('projects.ipHostname.diagram.yourIps')}</strong>
            <span>{t('projects.ipHostname.diagram.ports')}</span>
          </div>
          {d.scanNames && (
            <div className={`${styles.scanBox} ${styles.namesBox}`} data-element="scan-names">{diagramText('scanNames')}</div>
          )}
        </div>
      </div>
      <div className={styles.strip} data-element="graph" data-state={d.graph}>
        <span className={styles.stripTitle}>{t('projects.ipHostname.diagram.graph')}</span>
        <GraphStrip kind={d.graph} t={t} />
        <span className={styles.stripCaption}>{diagramText('graphCaption')}</span>
      </div>
      <div className={styles.strip} data-element="traffic">
        <span className={styles.stripTitle}>{t('projects.ipHostname.diagram.traffic')}</span>
        <span className={styles.stripCaption}>{diagramText('traffic')}</span>
      </div>
    </figure>
  )
}
