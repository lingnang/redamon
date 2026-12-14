'use client'

import { useEffect, useState } from 'react'
import { useToast, Toggle } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import type { InstanceSettingsView } from './instanceView'
import { putInstanceSettings } from './instanceSettingsClient'
import { Panel, RootOnlyNote, Rows, ValueRow } from './Panel'
import { useI18n } from '@/i18n/I18nProvider'

interface DocsHealth {
  wiki: { present: boolean; pages: number; sections: number; updated_at?: number | null } | null
  agentOutdated?: boolean
}

/**
 * AI Navigator on or off for the whole instance (plan §5.5, §9.13): the confirmed Root changes it
 * with its password; any other administrator reads it. Below it, whether the agent has the
 * documentation the docs answers come from (§8.13).
 */
export function NavigatorInstancePanel({ settings, unconfirmedRoot, onSaved, canReadHealth }: {
  settings: InstanceSettingsView
  unconfirmedRoot: boolean
  onSaved: (settings: InstanceSettingsView) => void
  canReadHealth: boolean
}) {
  const { t } = useI18n()
  const toast = useToast()
  const enabled = settings.navigatorEnabled !== false
  const canEdit = settings.canManageNavigator === true
  const [asking, setAsking] = useState<boolean | null>(null)
  const [health, setHealth] = useState<DocsHealth | null | 'error'>(null)

  useEffect(() => {
    if (!canReadHealth) return
    let gone = false
    fetch('/api/admin/navigator/health', { cache: 'no-store' })
      .then(async (r) => (r.ok ? (await r.json()) as DocsHealth : 'error' as const))
      .catch(() => 'error' as const)
      .then((h) => { if (!gone) setHealth(h) })
    return () => { gone = true }
  }, [canReadHealth])

  const docs = health === null ? t('admin.checking')
    : health === 'error' ? t('admin.navigatorDocsNoAnswer')
      : health.agentOutdated ? t('admin.navigatorAgentOutdated')
        : health.wiki?.present
          ? t('admin.navigatorDocsPresent').replace('{pages}', String(health.wiki.pages)).replace('{updated}', health.wiki.updated_at ? `，${t('admin.updated')} ${new Date(health.wiki.updated_at * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' })}` : '')
          : t('admin.navigatorDocsNotInstalled')

  return (
    <Panel id="navigator" title={t('admin.aiNavigator')}
      lead={t('admin.aiNavigatorLead')}>
      <Rows>
        <ValueRow
          label={t('admin.aiNavigatorForEveryone')}
          hint={canEdit ? t('admin.switchingAsksPassword') : undefined}
        >
          <Toggle
            checked={enabled}
            disabled={!canEdit}
            onChange={(v: boolean) => setAsking(v)}
            aria-label={t('admin.aiNavigator')}
          />
          <span>{enabled ? t('admin.on') : t('admin.off')}</span>
        </ValueRow>
        {canReadHealth && (
          <ValueRow label={t('admin.documentation')} hint={t('admin.navigatorDocsHint')}>
            <span role="status" data-testid="navigator-docs-status">{docs}</span>
          </ValueRow>
        )}
      </Rows>
      {!canEdit && <RootOnlyNote unconfirmedRoot={unconfirmedRoot} />}
      <StepUpModal
        isOpen={asking !== null}
        title={asking ? t('admin.turnNavigatorOn') : t('admin.turnNavigatorOff')}
        message={asking
          ? t('admin.turnNavigatorOnConfirm') : t('admin.turnNavigatorOffConfirm')}
        confirmLabel={asking ? t('admin.turnOn') : t('admin.turnOff')}
        onConfirm={async (password) => {
          const answer = await putInstanceSettings({ navigatorEnabled: asking, stepUpPassword: password }, t('admin.navigatorSaveFailed'))
          onSaved(answer)
          toast.success(asking ? t('admin.navigatorIsOn') : t('admin.navigatorIsOff'))
        }}
        onClose={() => setAsking(null)}
      />
    </Panel>
  )
}
