'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { Puzzle } from 'lucide-react'
import { WikiInfoButton } from '@/components/ui'
import type { CardState, PluginEntry } from '@/lib/plugins/pageModel'
import { PERMISSION_TEXT, isPluginPermission } from '@/lib/plugins/permissions'
import { PluginBadge } from './PluginBadge'
import styles from './plugins.module.css'

export type CardAction = 'install' | 'update' | 'enable' | 'disable' | 'uninstall' | 'deleteKept' | 'details'

const STATE_KEY: Record<CardState, MessageKey> = {
  not_installed: 'plugins.card.state.notInstalled',
  installing: 'plugins.card.state.installing',
  updating: 'plugins.card.state.updating',
  uninstalling: 'plugins.card.state.uninstalling',
  ready: 'plugins.card.state.ready',
  disabled: 'plugins.card.state.disabled',
  failed: 'plugins.card.state.failed',
  incompatible: 'plugins.card.state.incompatible',
  revoked: 'plugins.card.state.revoked',
}
const USER_STATE_KEY: Record<CardState, MessageKey> = {
  ...STATE_KEY,
  ready: 'plugins.card.state.installed',
  failed: 'plugins.card.state.unavailable',
  incompatible: 'plugins.card.state.needsUpdate',
}

const TRANSIENT: CardState[] = ['installing', 'updating', 'uninstalling']

interface PluginCardProps {
  entry: PluginEntry
  /** The viewer holds platform:plugins (the page model's `managesPlugins`). */
  manages: boolean
  busy?: boolean
  onAction: (action: CardAction, entry: PluginEntry) => void
}

/** The catalog's image for the plugin, or a placeholder when it names none or it cannot be served. */
function PluginAvatar({ src, name }: { src?: string; name: string }) {
  const { t } = useI18n()
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) {
    return (
      <div className={`${styles.avatar} ${styles.avatarPlaceholder}`} data-testid="plugin-avatar-placeholder" aria-hidden>
        <Puzzle size={40} />
      </div>
    )
  }
  return <img className={styles.avatar} src={src} alt={t('plugins.card.iconAlt').replace('{name}', name)} onError={() => setFailedSrc(src)} />
}

/** One plugin on the Plugins page; the actions whoever manages plugins may take depend on its state. */
export function PluginCard({ entry, manages, busy = false, onAction }: PluginCardProps) {
  const { t } = useI18n()
  const { state } = entry
  const label = t(manages ? STATE_KEY[state] : USER_STATE_KEY[state])
  const chip = state === 'ready' ? 'chipSuccess' : state === 'installing' || state === 'updating' || state === 'uninstalling' ? 'chipInfo' : state === 'failed' || state === 'revoked' ? 'chipError' : state === 'incompatible' ? 'chipWarning' : 'chipSecondary'
  const permissions = entry.installed?.grantedPermissions ?? entry.available?.permissions.map((p) => p.id) ?? []
  const act = (a: CardAction) => () => onAction(a, entry)

  const buttons: { action: CardAction; label: string; danger?: boolean; disabled?: boolean }[] = []
  if (manages && !TRANSIENT.includes(state)) {
    if (state === 'not_installed') {
      buttons.push({ action: 'install', label: t('plugins.card.action.install'), disabled: !entry.available })
      if (entry.keptData) buttons.push({ action: 'deleteKept', label: t('plugins.card.action.deleteKept'), danger: true })
    } else {
      // Updating to a release the catalog has not revoked is how a revoked plugin comes back.
      if (entry.update) buttons.push({ action: 'update', label: t('plugins.card.action.updateTo').replace('{version}', entry.update.version) })
      if (state === 'ready') buttons.push({ action: 'disable', label: t('plugins.card.action.disable') })
      if (state === 'disabled') buttons.push({ action: 'enable', label: t('plugins.card.action.enable') })
      if (state === 'failed') buttons.push({ action: 'enable', label: t('plugins.card.action.retry') })
      buttons.push({ action: 'uninstall', label: t('plugins.card.action.uninstall'), danger: true })
      buttons.push({ action: 'details', label: t('plugins.card.action.details') })
    }
  }

  return (
    <div className={`card ${styles.pluginCard}`} data-testid={`plugin-card-${entry.id}`}>
      <div className="cardHeader">
        <div className={styles.cardHead}>
          <div>
            <div className={styles.titleRow}>
              <h3 className="cardTitle">{entry.displayName}</h3>
              <PluginBadge />
            </div>
          </div>
          <div className={styles.headEnd}>
            <span className={`chip ${chip}`} data-testid="plugin-state">
              {TRANSIENT.includes(state) ? (
                <span className={styles.busy} role="status">
                  <span className="spinner spinnerSmall" aria-hidden />
                  {label}
                </span>
              ) : (
                label
              )}
            </span>
            {entry.docsUrl && (
              <WikiInfoButton target={entry.docsUrl} title={t('plugins.card.openDocs').replace('{name}', entry.displayName)} size={15} />
            )}
          </div>
        </div>
      </div>
      <div className={`cardBody ${styles.cardBody}`}>
        <div className={styles.cardMain}>
          {entry.description && <p className={styles.description}>{entry.description}</p>}
          <div className={styles.meta}>
            <span>
              {entry.installed?.version ? t('plugins.card.installedVersion').replace('{version}', entry.installed.version) : t('plugins.card.state.notInstalled')}
              {entry.update ? ` · ${t('plugins.card.available').replace('{version}', entry.update.version)}` : !entry.installed && entry.available ? ` · ${t('plugins.card.available').replace('{version}', entry.available.version)}` : ''}
              {entry.inCatalog === false && ` · ${t('plugins.card.noLongerCatalog')}`}
              {entry.keptData && ` · ${t('plugins.card.dataKept')}`}
            </span>
            {permissions.length > 0 && (
              <span className={styles.permissions}>
                {permissions.map((p) => (
                  <span key={p} className="chip chipSecondary">
                    {isPluginPermission(p) ? PERMISSION_TEXT[p].title : p}
                  </span>
                ))}
              </span>
            )}
          </div>
          {state === 'revoked' && entry.installed?.revokedReason && (
            <div className={styles.error}>{t('plugins.card.revokedByCatalog').replace('{reason}', entry.installed.revokedReason)}</div>
          )}
          {manages && entry.installed?.lastError && <div className={styles.error}>{entry.installed.lastError}</div>}
          {manages && !entry.installed && entry.lastAttemptError && (
            <div className={styles.error}>{t('plugins.card.lastAttempt').replace('{error}', entry.lastAttemptError)}</div>
          )}
          {manages && state === 'not_installed' && entry.installBlocked && <div className={styles.notice}>{entry.installBlocked}</div>}
          {buttons.length > 0 && (
            <div className={styles.actions}>
              {buttons.map((b) => (
                <button
                  key={b.label}
                  type="button"
                  className={
                    b.danger
                      ? `secondaryButton ${styles.danger}`
                      : b.action === 'install' || b.action === 'update'
                        ? 'primaryButton'
                        : b.action === 'details'
                          ? 'textButton'
                          : 'secondaryButton'
                  }
                  disabled={busy || b.disabled}
                  onClick={act(b.action)}
                >
                  {b.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <PluginAvatar src={entry.icon} name={entry.displayName} />
      </div>
    </div>
  )
}
