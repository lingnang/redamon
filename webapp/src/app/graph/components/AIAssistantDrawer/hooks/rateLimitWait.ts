import { useEffect, useState } from 'react'
import { MessageType } from '@/lib/websocket-types'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'

/**
 * A model call of the running chat waits for the provider's rate limit to
 * clear (the agent's `rate_limit_wait` frame, sent only, never saved). The
 * drawer shows it in place of the loading word, counting down to the retry.
 */
export interface RateLimitWait {
  /** Epoch ms when the agent tries again. */
  until: number
  seconds: number
  retry: number
  purpose: string
}

const PURPOSE = /^[a-z_]{1,40}$/

const PURPOSE_KEYS: Record<string, MessageKey> = {
  think: 'assistant.loop.purposeNextAction',
  report: 'assistant.loop.purposeFinalReport',
  deep_think: 'assistant.loop.purposeDeepThink',
  scope_guardrail: 'assistant.loop.purposeScopeCheck',
  classify: 'assistant.loop.purposeRequestClassification',
  cypher: 'assistant.loop.purposeGraphQuery',
  fireteam_member: 'assistant.loop.purposeFireteamMember',
  lats_expand: 'assistant.loop.purposeExploitPathSearch',
}

/**
 * Messages that say nothing about the run's progress, so a wait shown before
 * them is still current. Any other message means the run moved on (a parallel
 * Fireteam member still waiting announces its next retry again). A board tag
 * comes from the chain writer's own thread, whenever an earlier write lands.
 */
const KEEPS_WAIT: ReadonlySet<string> = new Set([
  MessageType.RATE_LIMIT_WAIT, MessageType.PONG, MessageType.CONNECTED,
  MessageType.JOB_UPDATE, MessageType.LOOP_STATUS, MessageType.BOARD_FINDING,
])

export function endsRateLimitWait(type: string): boolean {
  return !KEEPS_WAIT.has(type)
}

export function rateLimitWaitFromPayload(payload: unknown, now: number): RateLimitWait | null {
  const p = (payload ?? {}) as Record<string, unknown>
  const seconds = p.seconds
  const retry = p.retry
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0 || seconds > 3600) return null
  if (typeof retry !== 'number' || !Number.isInteger(retry) || retry < 1) return null
  const purpose = typeof p.purpose === 'string' && PURPOSE.test(p.purpose) ? p.purpose : 'other'
  const whole = Math.round(seconds)
  return { until: now + whole * 1000, seconds: whole, retry, purpose }
}

const english: (key: MessageKey) => string = key => ({
  'assistant.rateLimitRetryNow': 'Provider rate limit: retrying {purpose} now',
  'assistant.rateLimitRetryIn': 'Provider rate limit: retrying {purpose} in {seconds} s',
  'assistant.loop.purposeModelCall': 'the model call',
}[key] ?? key)

export function rateLimitWaitText(wait: RateLimitWait | null, now: number, t: (key: MessageKey) => string = english): string | null {
  if (!wait) return null
  const purposeKey = PURPOSE_KEYS[wait.purpose] ?? 'assistant.loop.purposeModelCall'
  const purpose = t(purposeKey)
  // Clamped: until the first tick, `now` can be older than the frame.
  const left = Math.min(Math.ceil((wait.until - now) / 1000), wait.seconds)
  if (left <= 0) return t('assistant.rateLimitRetryNow').replace('{purpose}', purpose)
  return t('assistant.rateLimitRetryIn').replace('{purpose}', purpose).replace('{seconds}', String(left))
}

/**
 * The drawer's wait: the setter the socket handler fills and the countdown.
 * A run can stop loading with no frame after its wait (a dropped socket, a send
 * that failed), so a wait never outlives the loading state or its session.
 */
export function useRateLimitWait(isLoading: boolean, sessionId: unknown) {
  const [wait, setRateLimitWait] = useState<RateLimitWait | null>(null)
  const [seen, setSeen] = useState({ isLoading, sessionId })
  if (seen.isLoading !== isLoading || seen.sessionId !== sessionId) {
    setSeen({ isLoading, sessionId })
    if (!isLoading || seen.sessionId !== sessionId) setRateLimitWait(null)
  }
  return { setRateLimitWait, rateLimitWord: useRateLimitWaitText(wait) }
}

/** The countdown text of a wait, re-rendered every second while one is shown. */
export function useRateLimitWaitText(wait: RateLimitWait | null): string | null {
  const { t } = useI18n()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!wait) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [wait])
  return rateLimitWaitText(wait, now, t)
}
