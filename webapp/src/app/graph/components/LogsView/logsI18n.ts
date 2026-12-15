import type { MessageKey } from '@/i18n/messages'
import type { LogDetail, LogGroup, LogStatus } from '@/lib/logs/types'
import type { TimeWindow } from './logsDisplay'

type Translate = (key: MessageKey) => string

const GROUP_KEYS: Record<LogGroup, MessageKey> = {
  recon: 'graph.logsGroup.recon',
  partial_recon: 'graph.logsGroup.partialRecon',
  gvm: 'graph.logsGroup.gvm',
  github_hunt: 'graph.logsGroup.githubHunt',
  trufflehog: 'graph.logsGroup.trufflehog',
  supply_chain: 'graph.logsGroup.supplyChain',
  ai_attack: 'graph.logsGroup.aiAttack',
  agent: 'graph.logsGroup.agent',
  triage: 'graph.logsGroup.triage',
  codefix: 'graph.logsGroup.codefix',
}
const STATUS_KEYS: Record<LogStatus, MessageKey> = {
  running: 'graph.logsStatus.running',
  completed: 'graph.logsStatus.completed',
  failed: 'graph.logsStatus.failed',
  stopped: 'graph.logsStatus.stopped',
  interrupted: 'graph.logsStatus.interrupted',
  unavailable: 'graph.logsStatus.unavailable',
}
const DETAIL_KEYS: Record<Exclude<LogDetail, 'none'>, MessageKey> = {
  raw: 'graph.logsDetail.raw',
  redacted: 'graph.logsDetail.redacted',
  oversize: 'graph.logsDetail.oversize',
}
const WINDOW_KEYS: Record<TimeWindow, MessageKey> = {
  all: 'graph.logsWindow.all',
  '24h': 'graph.logsWindow.24h',
  '7d': 'graph.logsWindow.7d',
  '30d': 'graph.logsWindow.30d',
}

export const logGroupLabel = (group: LogGroup, t: Translate) => t(GROUP_KEYS[group])
export const logStatusLabel = (status: LogStatus, t: Translate) => t(STATUS_KEYS[status])
export const logDetailLabel = (detail: LogDetail, t: Translate) => detail === 'none' ? null : t(DETAIL_KEYS[detail])
export const logTimeWindowLabel = (window: TimeWindow, t: Translate) => t(WINDOW_KEYS[window])
