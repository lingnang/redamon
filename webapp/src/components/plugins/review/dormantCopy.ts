import type { DormantReason } from '@/lib/plugins/registry'
import type { MessageKey } from '@/i18n/messages'

/**
 * Plain-words copy for why an active version is not reaching the agent (RV-26). Shown in the
 * review modal, the versions modal and the project-settings summary. Every DORMANT_REASONS
 * entry has copy here (a test pins that), so a new reason cannot ship without words.
 */
export const DORMANT_COPY: Record<DormantReason, string> = {
  uninstalled: 'the plugin is uninstalled',
  revoked: 'this version of the plugin was revoked',
  disabled: 'the plugin is disabled',
  not_ready: 'the plugin is not ready',
  permission_missing: 'the plugin no longer has the permission to change skill text',
  agent_outdated: 'the agent is too old to apply it',
}

const DORMANT_KEYS: Record<DormantReason, MessageKey> = {
  uninstalled: 'pluginVersions.dormant.uninstalled',
  revoked: 'pluginVersions.dormant.revoked',
  disabled: 'pluginVersions.dormant.disabled',
  not_ready: 'pluginVersions.dormant.notReady',
  permission_missing: 'pluginVersions.dormant.permissionMissing',
  agent_outdated: 'pluginVersions.dormant.agentOutdated',
}

export function dormantCopy(reason: DormantReason, t?: (key: MessageKey) => string): string {
  return t ? t(DORMANT_KEYS[reason]) : DORMANT_COPY[reason]
}
