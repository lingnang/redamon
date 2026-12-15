/**
 * What to tell a person about an agent socket (chat, Kali terminal) that closed.
 *
 * The agent writes its own close reasons ("Orchestrator not initialized",
 * "Server busy (low memory) - retry shortly", "Invalid or missing ticket"),
 * fixed text that is safe to show. A socket the agent refused before the
 * handshake, or that never reached it, closes with a bare 1006.
 */

import type { MessageKey } from '@/i18n/messages'

const REASON_MAX = 123

/** "close 1013: Server busy (low memory) - retry shortly". */
export function describeWsClose(code: number, reason: string | undefined | null, t?: (key: MessageKey) => string): string {
  const clean = (reason ?? '').replace(/\s+/g, ' ').trim().slice(0, REASON_MAX)
  if (clean) return t ? t('assistant.connectionCloseWithReason').replace('{code}', String(code)).replace('{reason}', clean) : `close ${code}: ${clean}`
  if (code === 1006) return t ? t('assistant.connectionCloseNoAnswer') : 'close 1006: no answer from the agent (down, restarting, or the handshake was refused)'
  return t ? t('assistant.connectionCloseCode').replace('{code}', String(code)) : `close ${code}`
}

/** The socket URL as it may be shown: scheme, host and path, never the query (it can hold a ticket). */
export function wsUrlForDisplay(url: string): string {
  return url.split(/[?#]/)[0]
}
