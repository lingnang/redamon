'use client'

import { useCallback } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { messages, type MessageKey } from '@/i18n/messages'
import { useOptionalAlertModal } from '@/components/ui'
import { tradecraftClient } from '@/lib/tradecraft/client'

export const ENABLED_ALERT_TITLE = messages.en['settings.tradecraft.enabledImpact.title']

type Translate = (key: MessageKey) => string

function fill(template: string, values: Record<string, string>): string {
  let result = template
  for (const [key, value] of Object.entries(values)) result = result.replaceAll(`{${key}}`, value)
  return result
}

/**
 * The alert of a change of Enabled (§3.4, R-062, R-140): the global switch clears every project's
 * own choice, so all of them take the new value.
 */
export function enabledImpactText(
  name: string,
  enabled: boolean,
  impact: { projects: number; turnedOffIn: number } | null,
  translate: Translate = key => messages.en[key],
): string {
  const keys = {
    unknownEnabled: 'settings.tradecraft.enabledImpact.unknownEnabled',
    unknownDisabled: 'settings.tradecraft.enabledImpact.unknownDisabled',
    oneProject: 'settings.tradecraft.enabledImpact.oneProject',
    manyProjects: 'settings.tradecraft.enabledImpact.manyProjects',
    enabled: 'settings.tradecraft.enabledImpact.enabled',
    disabled: 'settings.tradecraft.enabledImpact.disabled',
    enabledIncludingOff: 'settings.tradecraft.enabledImpact.enabledIncludingOff',
  } as const
  if (!impact) return fill(translate(enabled ? keys.unknownEnabled : keys.unknownDisabled), { name })
  const where = impact.projects === 1
    ? translate(keys.oneProject)
    : translate(keys.manyProjects).replace('{count}', String(impact.projects))
  if (!enabled) return fill(translate(keys.disabled), { name, where })
  if (impact.turnedOffIn === 0) return fill(translate(keys.enabled), { name, where })
  return fill(translate(keys.enabledIncludingOff), { name, where, count: String(impact.turnedOffIn) })
}

/**
 * Asks before a change of Enabled is saved: reads the numbers, shows the alert, answers whether
 * the person confirmed. Numbers that cannot be read leave the alert without them, never skip it.
 */
export function useEnabledImpactConfirm(userId: string): (resource: { id: string; name: string }, next: boolean) => Promise<boolean> {
  const { t } = useI18n()
  const alerts = useOptionalAlertModal()
  return useCallback(async (resource, next) => {
    // Without a way to ask, nothing changes: the alert is never skipped.
    if (!alerts) return false
    let impact: { projects: number; turnedOffIn: number } | null = null
    try {
      impact = await tradecraftClient.enabledImpact(userId, resource.id, next)
    } catch {
      impact = null
    }
    return alerts.confirm(enabledImpactText(resource.name, next, impact, t), t('settings.tradecraft.enabledImpact.title'))
  }, [userId, alerts, t])
}
