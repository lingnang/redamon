'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { errorMessage } from '@/lib/apiError'
import { usePluginsStatus, type PluginsStatus } from '@/hooks/usePluginsStatus'

/** Why the runner is not usable, localized at the point of display. */
function unreachableText(runner: PluginsStatus['runner'], t: (key: import('@/i18n/messages').MessageKey) => string): string {
  if (runner.error === 'runner_not_configured') return t('plugins.runnerNotConfigured')
  if (runner.error === 'runner_unavailable') {
    const base = runner.reason === 'timeout' ? t('plugins.runnerTimeout')
      : runner.reason === 'bad_response' ? t('plugins.runnerBadResponse')
        : t('plugins.runnerUnreachable')
    const detail = runner.proxyCode ? ` (${runner.proxyCode})` : runner.reason ? ` (${runner.reason})` : ''
    return `${base}${detail}.`
  }
  return t('plugins.runnerError').replace('{error}', runner.error ?? '').replace('{detail}', runner.upstreamStatus ? ` (HTTP ${runner.upstreamStatus})` : '')
}

/** Why the runner is not usable: the reason and the proxy's code, or the runner's own code and status. */
function unreachableText(runner: PluginsStatus['runner']): string {
  const known = WHY[runner.error ?? '']
  if (known) return known
  if (runner.error === 'runner_unavailable') {
    const base = UNAVAILABLE[runner.reason ?? ''] ?? 'The plugin runner is not reachable'
    return `${base}${runner.proxyCode ? ` (${runner.proxyCode})` : runner.reason ? ` (${runner.reason})` : ''}.`
  }
  return `The plugin runner answered ${runner.error}${runner.upstreamStatus ? ` (HTTP ${runner.upstreamStatus})` : ''}.`
}

/**
 * Says when plugin actions cannot run; approved skill versions are data and keep applying
 * (D-21). A status that could not be read is said too: no banner would read as a working runner.
 */
export function RunnerStatusBanner() {
  const { t } = useI18n()
  const { data, error } = usePluginsStatus()
  const runner = data?.runner
  if (!runner && error) {
    return (
      <div className="alert alertWarning" role="alert" data-testid="runner-banner">
        <div className="alertContent">
          <div className="alertTitle">{errorMessage(error, t('plugins.runnerUnknown'))}</div>
          <div className="alertMessage">{t('plugins.runnerStatusUnknown')}</div>
        </div>
      </div>
    )
  }
  if (!runner) return null
  if (runner.reachable && runner.state !== 'out_of_date') return null
  const reason = runner.reachable
    ? t('plugins.runnerOutdated')
    : unreachableText(runner, t)
  return (
    <div className="alert alertWarning" role="alert" data-testid="runner-banner">
      <div className="alertContent">
        <div className="alertTitle">{t('plugins.runnerUnavailable')}</div>
        <div className="alertMessage">{reason}</div>
      </div>
    </div>
  )
}
