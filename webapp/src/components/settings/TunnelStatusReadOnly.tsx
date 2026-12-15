'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import styles from '@/components/settings/Settings.module.css'
import { tunnelDisplay, type TunnelDisplay } from '@/lib/tunnelDisplay'
import { useI18n } from '@/i18n/I18nProvider'

const PROVIDERS = ['ngrok', 'chisel'] as const
type Provider = (typeof PROVIDERS)[number]

/**
 * `running`: a tunnel process runs (`active`), what the off control follows. `shown`: each tunnel
 * that is not off, as its `status` says (tunnelDisplay), what the line shows.
 */
type TunnelView =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'loaded'; running: boolean; shown: { provider: Provider; display: TunnelDisplay }[] }

/** "On (ngrok)", "Connecting (chisel)", "Failed (chisel): reason", joined; "Off" when none shows. */
export function tunnelStatusLine(shown: { provider: Provider; display: TunnelDisplay }[], t?: ReturnType<typeof useI18n>['t']): string {
  const named = (state: TunnelDisplay['state']) => shown.filter(s => s.display.state === state).map(s => s.provider)
  const parts: string[] = []
  if (named('on').length) parts.push(`${t ? t('settings.tunnelOn') : 'On'} (${named('on').join(t ? t('settings.and') : ' and ')})`)
  if (named('connecting').length) parts.push(`${t ? t('settings.tunnelConnecting') : 'Connecting'} (${named('connecting').join(t ? t('settings.and') : ' and ')})`)
  for (const s of shown) if (s.display.state === 'error') parts.push(`${t ? t('settings.tunnelFailed') : 'Failed'} (${s.provider}): ${s.display.reason}`)
  return parts.length ? parts.join(t ? t('settings.listSeparator') : '; ') : (t ? t('settings.tunnelOffStatus') : 'Off')
}

interface Props {
  /** Per-user Kali sandboxes: the state is the person's own tunnel. */
  perPerson?: boolean
  /** The person may turn a tunnel on (per-person mode changes only the hint). */
  canManage?: boolean
  /** The stored setting reads on. */
  flagOn?: boolean
  /** Per-person mode: turn one's own tunnel off, offered while it runs or the setting reads on. */
  onTurnOff?: () => void
  turningOff?: boolean
  /**
   * The viewer acts as this row's person: the tunnel is the member's own, in the member's own
   * sandbox, while the viewer's act-as work never uses one. The live status is not read (the status
   * route answers for the act_as view, which has no tunnel) and no off control is offered.
   */
  actingAs?: boolean
}

export const TUNNEL_ACTING_AS_HINT =
  "You are acting as this person: this is their own tunnel, in their own Kali sandbox, and only they can turn it on or off. The work you do as them runs in a separate act-as sandbox that never uses a tunnel."

/**
 * The Tunneling section's tunnel state and who manages it, for an account that may not change the
 * tunnel. Per-user Kali sandboxes: the person's own tunnel; turning one on is what the Tunnels
 * permission allows, and turning it off is offered whenever a tunnel runs or the setting reads on,
 * so a stop that never reached the sandbox can be sent again.
 */
export function TunnelStatusReadOnly({ perPerson = false, canManage = false, flagOn = false, onTurnOff, turningOff = false, actingAs = false }: Props = {}) {
  const { t } = useI18n()
  const [view, setView] = useState<TunnelView>({ kind: 'loading' })
  useEffect(() => {
    if (actingAs) return
    let live = true
    fetch('/api/agent/tunnel-status', { cache: 'no-store' })
      .then(async res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const body = await res.json() as Partial<Record<Provider, { active?: unknown; status?: unknown }>> | null
        const running = PROVIDERS.some(p => body?.[p]?.active === true)
        const shown = PROVIDERS.map(provider => ({ provider, display: tunnelDisplay(body?.[provider]) }))
          .filter(s => s.display.state !== 'off')
        if (live) setView({ kind: 'loaded', running, shown })
      })
      .catch(() => { if (live) setView({ kind: 'error' }) })
    return () => { live = false }
  }, [actingAs])

  if (actingAs) {
    return (
      <div className={styles.settingsGrid}>
        <div className="formGroup">
          <span className="formLabel">{t('settings.theirTunnelSetting')}</span>
          <span role="status">{flagOn ? t('settings.tunnelOn') : t('settings.tunnelOffStatus')}</span>
          <span className="formHint">{t('settings.tunnelActingAsHint')}</span>
        </div>
      </div>
    )
  }

  const running = view.kind === 'loaded' && view.running
  const offerOff = perPerson && !!onTurnOff && (running || flagOn)
  const hint = !perPerson
    ? t('settings.tunnelManagedByAdmin')
    : canManage
      ? t('settings.ownTunnelHint')
      : t('settings.ownTunnelPermissionHint')

  return (
    <div className={styles.settingsGrid}>
      <div className="formGroup">
        <span className="formLabel">{t('settings.tunnelStatus')}</span>
        <span role="status">
          {view.kind === 'loading' && <><Loader2 size={14} className={styles.spin} /> {t('settings.checking')}...</>}
          {view.kind === 'error' && t('settings.tunnelStatusUnavailable')}
          {view.kind === 'loaded' && tunnelStatusLine(view.shown, t)}
        </span>
        <span className="formHint">{hint}</span>
        {offerOff && (
          <div>
            <button type="button" className="secondaryButton" onClick={onTurnOff} disabled={turningOff}>
              {turningOff ? <><Loader2 size={14} className={styles.spin} /> {t('settings.turningOff')}...</> : t('settings.turnMyTunnelOff')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
