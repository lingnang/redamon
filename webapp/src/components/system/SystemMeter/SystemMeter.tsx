'use client'

import { useSystemStats, toGB } from '@/hooks/useSystemStats'
import styles from './SystemMeter.module.css'
import { useI18n } from '@/i18n/I18nProvider'

function Meter({ label, pct, value, detail, tone }: { label: string; pct: number; value?: string; detail: string; tone?: 'low' | 'mid' | 'high' }) {
  const clamped = Math.min(100, Math.max(0, pct))
  // `tone` forces a fixed color (CPU is a USAGE metric, shown red, not a free-space one).
  const level = tone ?? (clamped > 90 ? 'high' : clamped > 70 ? 'mid' : 'low')
  return (
    <div className={styles.meter} title={detail}>
      <span className={styles.label}>{label}</span>
      <span className={styles.track}>
        <span className={`${styles.fill} ${styles[level]}`} style={{ width: `${clamped}%` }} />
      </span>
      <span className={styles.pct}>{Math.round(clamped)}%</span>
      {value && <span className={styles.value}>{value}</span>}
    </div>
  )
}

/**
 * htop-style RAM + CPU meters for the bottom-right of the footer (Part 5).
 * The RAM number shown is FREE ram (available), consistent with the bar % so the
 * two agree. The governor's separate "room for a new scan" (remaining_for_new,
 * which subtracts memory reserved by running scans and Kali sandboxes) is in the
 * tooltip, with what each of the two reserves.
 */
export function SystemMeter() {
  const { t } = useI18n()
  const { data, error } = useSystemStats()
  if (!data?.mem) {
    // Say the stats are missing and why, instead of the meters just vanishing.
    return error ? (
      <div className={styles.wrap} title={error.message} aria-label={error.message} role="status">
        <span className={styles.label}>{t('systemMeter.unavailable')}</span>
      </div>
    ) : null
  }

  const m = data.mem
  const total = m.host_total || 1
  const used = total - m.available
  const ramPct = (100 * used) / total
  const cpuPct = data.cpu?.percent ?? 0

  const disk = data.disk
  const diskTotal = disk?.total ?? 0
  const diskFree = disk?.free ?? 0
  const diskPct = diskTotal > 0 ? (100 * (diskTotal - diskFree)) / diskTotal : 0

  // `committed` holds the sandboxes' bytes too: each count gets its own share.
  const sandboxes = m.active_sandboxes ?? 0
  const sandboxBytes = m.sandbox_committed ?? 0
  const reserving = [
    m.active_scans
      ? t(m.active_scans === 1 ? 'systemMeter.scanReservingOne' : 'systemMeter.scanReservingMany').replace('{count}', String(m.active_scans)).replace('{gb}', toGB(Math.max(0, m.committed - sandboxBytes)))
      : null,
    sandboxes ? t(sandboxes === 1 ? 'systemMeter.sandboxReservingOne' : 'systemMeter.sandboxReservingMany').replace('{count}', String(sandboxes)).replace('{gb}', toGB(sandboxBytes)) : null,
  ].filter(Boolean).join(', ')
  const ramTooltip = [
    t('systemMeter.freeOf').replace('{available}', toGB(m.available)).replace('{total}', toGB(total)).replace('{percent}', String(Math.round(ramPct))),
    t('systemMeter.availableForScan').replace('{available}', toGB(m.remaining_for_new)) + (reserving ? ` (${reserving})` : ''),
  ].join('\n')

  // Meters only. Queue/scan state lives in the Scans tab on /graph, not
  // behind a click on the RAM/CPU readout.
  return (
    <div className={styles.wrap}>
      <Meter label={t('systemMeter.ram')} pct={ramPct} tone="high" value={t('systemMeter.used').replace('{used}', toGB(used)).replace('{total}', toGB(total, 0))} detail={ramTooltip} />
      {diskTotal > 0 && (
        <Meter
          label={t('systemMeter.disk')}
          pct={diskPct}
          tone="high"
          value={t('systemMeter.used').replace('{used}', toGB(diskTotal - diskFree)).replace('{total}', toGB(diskTotal, 0))}
          detail={t('systemMeter.freeOf').replace('{available}', toGB(diskFree)).replace('{total}', toGB(diskTotal)).replace('{percent}', String(Math.round(diskPct)))}
        />
      )}
      <Meter label={t('systemMeter.cpu')} pct={cpuPct} tone="high" detail={t('systemMeter.cpuCores').replace('{percent}', String(Math.round(cpuPct))).replace('{cores}', String(data.cpu?.cores ?? '?'))} />
    </div>
  )
}
