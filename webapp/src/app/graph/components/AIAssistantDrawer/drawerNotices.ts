/**
 * The texts the chat drawer shows for failures that used to pass in silence:
 * a session list or delete that failed, a delete that left its agent running,
 * and a decision clicked while the socket was down.
 */
import type { ConversationAction, ConversationDeleteWarning } from '@/hooks/useConversations'
import type { AgentVulnerabilitiesDeleteResult } from '@/lib/agentVulnerabilities/types'
import type { MessageKey } from '@/i18n/messages'

type Translator = (key: MessageKey) => string

const ENGLISH_MESSAGES: Partial<Record<MessageKey, string>> = {
  'assistant.sessionDelete.agentStop': 'its agent could not be stopped and may still be running ({cause})',
  'assistant.sessionDelete.agentLogs': 'its agent logs could not be deleted ({cause})',
  'assistant.sessionDelete.graphNodes': 'its attack-chain nodes could not be removed from the graph ({cause})',
  'assistant.sessionDelete.summary': 'Session deleted, but {warnings}.',
  'assistant.sessionDelete.vulnerabilityOne': '{count} vulnerability',
  'assistant.sessionDelete.vulnerabilityMany': '{count} vulnerabilities',
  'assistant.sessionDelete.deletedOnly': 'Session deleted with {items} the agent found only there.',
  'assistant.sessionDelete.noneDeleted': 'Session deleted. No vulnerability was deleted.',
  'assistant.sessionDelete.pronounOne': 'it',
  'assistant.sessionDelete.pronounMany': 'them',
  'assistant.sessionDelete.keptShared': '{items} kept: another session also found {pronoun}.',
  'assistant.sessionDelete.keptProtected': '{items} kept: a person recorded a verdict, a mute or a fix item on {pronoun}.',
}

const english: Translator = key => ENGLISH_MESSAGES[key] ?? key

/** Toast titles for a failed session action; the list's own failure is shown in the history panel. */
export const CONVERSATION_FAILURE_TITLE: Record<Exclude<ConversationAction, 'list'>, string> = {
  create: 'Could not create the session record',
  delete: 'Could not delete the session',
  load: 'Could not open the session',
  update: 'Could not update the session',
  share: 'Could not change the session sharing',
}

function warningText(w: ConversationDeleteWarning, t: Translator): string {
  const cause = [w.code, w.status ? `HTTP ${w.status}` : null].filter(Boolean).join(' · ')
  const key = w.step === 'agent_stop'
    ? 'assistant.sessionDelete.agentStop'
    : w.step === 'log_cleanup'
      ? 'assistant.sessionDelete.agentLogs'
      : 'assistant.sessionDelete.graphNodes'
  return t(key).replace('{cause}', cause)
}

/** Summarizes partial cleanup after deleting a conversation. */
export function deleteWarningsText(warnings: ConversationDeleteWarning[], t: Translator = english): string {
  const details = warnings.map(w => warningText(w, t)).join('; ')
  return t('assistant.sessionDelete.summary').replace('{warnings}', details)
}

function vulnerabilityPhrase(n: number, t: Translator): string {
  return t(n === 1 ? 'assistant.sessionDelete.vulnerabilityOne' : 'assistant.sessionDelete.vulnerabilityMany')
    .replace('{count}', String(n))
}

/** The counts of an "Also delete": how many went, and why the others stayed. */
export function agentVulnerabilitiesDeletedText(result: AgentVulnerabilitiesDeleteResult, t: Translator = english): string {
  const parts = [
    result.deleted > 0
      ? t('assistant.sessionDelete.deletedOnly').replace('{items}', vulnerabilityPhrase(result.deleted, t))
      : t('assistant.sessionDelete.noneDeleted'),
  ]
  if (result.keptShared > 0) {
    parts.push(t('assistant.sessionDelete.keptShared')
      .replace('{items}', vulnerabilityPhrase(result.keptShared, t))
      .replace('{pronoun}', t(result.keptShared === 1 ? 'assistant.sessionDelete.pronounOne' : 'assistant.sessionDelete.pronounMany')))
  }
  if (result.keptProtected > 0) {
    parts.push(t('assistant.sessionDelete.keptProtected')
      .replace('{items}', vulnerabilityPhrase(result.keptProtected, t))
      .replace('{pronoun}', t(result.keptProtected === 1 ? 'assistant.sessionDelete.pronounOne' : 'assistant.sessionDelete.pronounMany')))
  }
  return parts.join(' ')
}

export const DECISION_NOT_SENT =
  'Not connected to the agent: your decision was not sent. Wait for the connection to come back, then decide again.'
