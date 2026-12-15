'use client'

/**
 * "Agent evidence": what the RedAmon agent recorded for one of its own
 * findings. Shared by the Priority Board's detail panel, the Node Inspector
 * and the Insights evidence drawer, each of which supplies its own section
 * heading around it.
 *
 * It shows names, counts and places only: the proof text itself is the
 * board's Evidence section, read through the redacting evidence route.
 */

import Link from 'next/link'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import type { EvidenceBasis } from '@/lib/codeLocations'
import { FileCode2, MessageSquare, ShieldCheck } from 'lucide-react'
import { priorityBoardHref } from '@/app/graph/deepLinks'
import { codePlace, parseCodeLocation } from '@/lib/codeLocations'
import { proofTypeText, type AgentEvidence } from '@/lib/triage/agentEvidence'
import styles from './AgentEvidenceSection.module.css'

/** "2026-11-24 21:31": a stored ISO time, to the minute. */
function when(iso: string | null): string | null {
  if (!iso) return null
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(iso)
  return m ? `${m[1]} ${m[2]}` : iso
}

/**
 * How a session's chat opens: in place (`onOpen`) or by a link (`href`), and
 * only for a session `isOwn` says is the viewer's, since a chat opens only for
 * its author. Without it the sessions are listed by title only.
 */
export interface OpenChat {
  isOwn: (chainId: string) => boolean
  onOpen?: (chainId: string) => void
  href?: (chainId: string) => string
}

type Translate = (key: MessageKey) => string

function localizedAnchorText(state: string | null, label: string | null, triageState: string | null, t: Translate): string {
  const parent = label ?? t('graph.agentEvidence.reconNode')
  switch (state) {
    case 'exact': return t('graph.agentEvidence.anchorExact').replace('{parent}', parent)
    case 'coarse': return t('graph.agentEvidence.anchorCoarse').replace('{parent}', parent)
    case 'host_gone':
      return t('graph.agentEvidence.anchorHostGone').replace('{parent}', label ?? t('graph.agentEvidence.domain'))
        .replace('{status}', t(triageState === 'gone' ? 'graph.agentEvidence.anchorResolved' : 'graph.agentEvidence.anchorPending'))
    case 'unanchored': return t('graph.agentEvidence.anchorUnanchored')
    default: return label ? t('graph.agentEvidence.anchorAttached').replace('{parent}', label) : t('graph.agentEvidence.anchorUnknown')
  }
}

function localizedEvidenceBasis(basis: EvidenceBasis, t: Translate): string {
  switch (basis) {
    case 'both': return t('graph.agentEvidence.basisBoth')
    case 'live': return t('graph.agentEvidence.basisLive')
    case 'code': return t('graph.agentEvidence.basisCode')
  }
}

function localizedCodeRole(role: string | null, t: Translate): string {
  const keys: Record<string, MessageKey> = {
    root_cause: 'graph.agentEvidence.roleRootCause',
    sink: 'graph.agentEvidence.roleSink',
    source: 'graph.agentEvidence.roleSource',
    missing_check: 'graph.agentEvidence.roleMissingCheck',
    related: 'graph.agentEvidence.roleRelated',
  }
  return role ? (keys[role] ? t(keys[role]) : role.replace(/_/g, ' ')) : ''
}

interface AgentEvidenceBodyProps {
  evidence: AgentEvidence
  projectId: string
  openChat?: OpenChat
  /** Opens a possible duplicate in place; without it the chip links to the Priority Board. */
  onOpenDuplicate?: (findingId: string) => void
}

export function AgentEvidenceBody({ evidence, projectId, openChat, onOpenDuplicate }: AgentEvidenceBodyProps) {
  const { t } = useI18n()
  const e = evidence
  const proofType = proofTypeText(e.proofType)
  return (
    <div className={styles.body} data-testid="agent-evidence">
      <p className={styles.line}>
        {e.proven ? (
          <span className={styles.demonstrated} data-testid="agent-demonstrated">
            <ShieldCheck size={12} /> {t('graph.agentEvidence.demonstratedByAgent')}{proofType ? ` (${proofType})` : ''}
          </span>
        ) : (
          <span className={styles.claim}>{t('graph.agentEvidence.notDemonstrated')}</span>
        )}
        {e.proven && when(e.provenAt) && <span className={styles.muted}> · {when(e.provenAt)}</span>}
      </p>
      <p className={styles.muted}>
        {t('graph.agentEvidence.seenSummary').replace('{observations}', String(e.observations)).replace('{sessions}', String(e.sessionCount))}
      </p>
      <p className={styles.muted} data-testid="agent-anchor">{localizedAnchorText(e.anchorState, e.anchorLabel, e.triageState, t)}</p>
      {e.evidenceBasis && (
        <p className={e.evidenceBasis === 'code' ? styles.basisCode : styles.muted} data-testid="agent-evidence-basis">
          {localizedEvidenceBasis(e.evidenceBasis, t)}
        </p>
      )}

      {e.codeLocations.length > 0 && (
        <div className={styles.code} data-testid="agent-code-locations">
          <span className={styles.muted}><FileCode2 size={12} /> {t('graph.agentEvidence.rootCauseInCode')}</span>
          <ul className={styles.codeList}>
            {e.codeLocations.map(raw => {
              const loc = parseCodeLocation(raw)
              const meta = [localizedCodeRole(loc.role, t), loc.symbol].filter(Boolean).join(' · ')
              return (
                <li key={raw} className={styles.codeItem}>
                  <code className={styles.codePlace} title={raw}>{codePlace(loc)}</code>
                  {meta && <span className={styles.muted}> {meta}</span>}
                </li>
              )
            })}
          </ul>
          <span className={styles.muted}>{t('graph.agentEvidence.checkedAgainstSource')}</span>
        </div>
      )}

      {e.sessions.length > 0 ? (
        <ul className={styles.sessions}>
          {e.sessions.map(s => (
            <li key={s.chainId} className={styles.session}>
              <span className={styles.sessionText}>
                <span className={styles.chat} title={s.chatTitle ?? undefined}>{s.chatTitle ?? t('graph.agentEvidence.untitledChat')}</span>
                {(() => {
                  const meta = [s.findingTitle, when(s.seenAt), s.sightings > 1 ? t('graph.agentEvidence.sightings').replace('{count}', String(s.sightings)) : null]
                    .filter(Boolean).join(' · ')
                  return meta ? <span className={`${styles.muted} ${styles.meta}`} title={meta}>{meta}</span> : null
                })()}
              </span>
              {openChat?.isOwn(s.chainId) && (openChat.onOpen ? (
                <button type="button" className={styles.button} onClick={() => openChat.onOpen!(s.chainId)}
                  aria-label={t('graph.agentEvidence.openChatAria').replace('{chat}', s.chatTitle ?? s.chainId)}>
                  <MessageSquare size={12} /> {t('graph.agentEvidence.openChat')}
                </button>
              ) : openChat.href ? (
                <Link className={styles.button} href={openChat.href(s.chainId)} aria-label={t('graph.agentEvidence.openChatAria').replace('{chat}', s.chatTitle ?? s.chainId)}>
                  <MessageSquare size={12} /> {t('graph.agentEvidence.openChat')}
                </Link>
              ) : null)}
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.muted}>{t('graph.agentEvidence.noLiveSession')}</p>
      )}
      {e.sessionCount > e.sessions.length && (
        <p className={styles.muted}>{t('graph.agentEvidence.showingSessions').replace('{shown}', String(e.sessions.length)).replace('{total}', String(e.sessionCount))}</p>
      )}

      {e.possibleDuplicates.length > 0 && (
        <div className={styles.duplicates}>
          <span className={styles.muted}>{t('graph.agentEvidence.possibleDuplicate')}</span>
          <div className={styles.chips}>
            {e.possibleDuplicates.map(id => onOpenDuplicate ? (
              <button key={id} type="button" className={styles.chip} onClick={() => onOpenDuplicate(id)} title={t('graph.agentEvidence.openFinding')}>
                {id}
              </button>
            ) : (
              <Link key={id} className={styles.chip} href={priorityBoardHref(projectId, { finding: id, label: 'Vulnerability' })}
                title={t('graph.agentEvidence.openFindingOnBoard')}>
                {id}
              </Link>
            ))}
          </div>
          <span className={styles.muted}>{t('graph.agentEvidence.duplicateHint')}</span>
        </div>
      )}
    </div>
  )
}

export default AgentEvidenceBody
