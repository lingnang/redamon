'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { queryClass } from '@/lib/queryKeys'
import { Check, Copy, ExternalLink, HelpCircle, Minus, ShieldCheck, Workflow, X } from 'lucide-react'
import { Drawer } from '@/components/ui'
import { fetchJson } from '@/lib/apiError'
import { copyText } from '@/lib/copyText'
import { chatDeepLinkHref, graphNodeHref, priorityBoardHref } from '@/app/graph/deepLinks'
import { useOwnChatSessions } from '@/hooks/useOwnChatSessions'
import { useI18n } from '@/i18n/I18nProvider'
import {
  FACTOR_KEYS, REVIEW_VERDICT_LABELS, duplicateTargetText, formatFactor, parseFactors, parseJson,
  personDecided, personDuplicate, reviewedVia, type TriageFinding,
} from '@/lib/triage/layers'
import { GATES } from '@/lib/triage/disposition'
import { readAgentEvidence } from '@/lib/triage/agentEvidence'
import { AgentEvidenceBody } from '@/app/graph/components/Triage/AgentEvidenceSection'
import { TIERS, type Tier } from '@/lib/insights/vocab'
import { DispChip, LabelTag, Signals, Sev, TierChip, activate } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import { dispositionLine, toWorkRow } from './rows'

interface GroupMember { id: string; label: string; name: string; state: string; score: number | null; tier: string; host: string }
interface FindingDetail {
  row: TriageFinding & { proven_now?: boolean; proof_types?: string[] }; group: GroupMember[]; detector: { key: string; real: number; fp: number }
  /** Only on the RedAmon agent's own findings: read with readAgentEvidence. */
  agent?: unknown
}
interface EvidenceAnswer { evidence: string; matches_last_run: boolean; reviewable: boolean; not_reviewable_because: string | null }

const GATE_KEY = {
  reachable_now: 'findingDrawer.reachableNow',
  attributed: 'findingDrawer.attributed',
  controlled: 'findingDrawer.passedControl',
  impactful: 'findingDrawer.impactShown',
} as const

const FACTOR_KEY = {
  C: 'findingDrawer.factorReal',
  L: 'findingDrawer.factorExploit',
  I: 'findingDrawer.factorImpact',
  R: 'findingDrawer.factorReach',
} as const

const GATE_BLOCKER_KEY = {
  reachable_now: { failed: 'findingDrawer.gateFailedReachable', unknown: 'findingDrawer.gateUnknownReachable' },
  attributed: { failed: 'findingDrawer.gateFailedAttributed', unknown: 'findingDrawer.gateUnknownAttributed' },
  controlled: { failed: 'findingDrawer.gateFailedControlled', unknown: 'findingDrawer.gateUnknownControlled' },
  impactful: { failed: 'findingDrawer.gateFailedImpact', unknown: 'findingDrawer.gateUnknownImpact' },
} as const

const REVIEW_VERDICT_KEY = {
  real: 'findingDrawer.reviewVerdictReal',
  doubtful: 'findingDrawer.reviewVerdictDoubtful',
  false_positive: 'findingDrawer.reviewVerdictFalsePositive',
  unclear: 'findingDrawer.reviewVerdictUnclear',
} as const

const SECTION_KEY = [
  'findingDrawer.sectionRanked',
  'findingDrawer.sectionNotTriaged',
  'findingDrawer.sectionFalsePositive',
  'findingDrawer.sectionResolved',
] as const

function gatesOf(f: TriageFinding): Record<string, boolean | null> | null | 'none' {
  const inputs = parseJson<{ gates?: Record<string, unknown> }>(f.triage_tier_inputs)
  if (!inputs) return null
  if (!inputs.gates || typeof inputs.gates !== 'object') return 'none'
  return Object.fromEntries(GATES.map(g => [g, typeof inputs.gates![g] === 'boolean' ? inputs.gates![g] as boolean : null]))
}

export interface ProofInfo { kind: string; text: string; cves: string[] }

/**
 * The evidence drawer: a modal dialog over the page (focus moves in, Tab stays
 * inside, Escape closes, focus returns to the row that opened it). It reads the
 * board's own detail and evidence routes and changes nothing: verdicts stay on
 * the Priority Board.
 */
export function FindingDrawer({ projectId, row, proof, onClose, onOpenFinding, shareUrl }: {
  projectId: string; row: TriageFinding; proof?: ProofInfo | null; onClose: () => void
  onOpenFinding: (id: string, label: string) => void; shareUrl: string
}) {
  const { t } = useI18n()
  const q = `projectId=${encodeURIComponent(projectId)}&findingId=${encodeURIComponent(row.id)}&label=${encodeURIComponent(row.label)}`
  const detail = useQuery({
    queryKey: ['insights-v2', 'finding', projectId, row.label, row.id],
    queryFn: () => fetchJson<FindingDetail>(`/api/triage/finding?${q}`, undefined, t('findingDrawer.detailUnreadable')),
    ...queryClass.project,
    retry: 1,
  })
  const evidence = useQuery({
    queryKey: ['insights-v2', 'evidence', projectId, row.label, row.id],
    queryFn: () => fetchJson<EvidenceAnswer>(`/api/triage/evidence?${q}`, undefined, t('findingDrawer.evidenceUnreadable')),
    ...queryClass.project,
    retry: 1,
  })
  const f: TriageFinding = detail.data ? { ...detail.data.row, ...row } : row
  const r = toWorkRow(f)
  const closed = r.section >= 2
  const notTriaged = r.section === 1
  const factors = parseFactors(f.triage_factors)
  const gates = gatesOf(f)
  const verdict = f.triage_ai_verdict || ''
  const reviewVia = reviewedVia(f)
  const same = (detail.data?.group ?? []).filter(m => m.id !== f.id)
  const tier = (TIERS as readonly string[]).includes(f.triage_tier ?? '') ? (f.triage_tier as Tier) : null
  const agentEvidence = readAgentEvidence(detail.data?.agent, f)
  const isOwnChat = useOwnChatSessions(agentEvidence ? projectId : null)
  return (
    <>
      <div className={cx('scrim')} onClick={onClose} aria-hidden="true" />
      <Drawer isOpen onClose={onClose} mode="overlay" position="right" width="min(560px, 92vw)" modal
        ariaLabel={t('findingDrawer.ariaEvidenceTitle').replace('{name}', f.name || f.id)} className={cx('drawer-host')}>
        <div className={cx('drawer-h')}>
          <div className={cx('row')}>
            <LabelTag label={f.label} source={f.source} />
            <span style={{ flex: 1 }} />
            {f.node_id && <span className={cx('mono', 'faint')} style={{ fontSize: 11 }}>{t('findingDrawer.nodeId').replace('{id}', f.node_id)}</span>}
            <button type="button" className={cx('icon-btn')} onClick={onClose} aria-label={t('findingDrawer.closeEvidence')}><X size={14} /></button>
          </div>
          <h3>{f.name || f.id}</h3>
          <div className={cx('loc')}>{f.location || f.host}</div>
          <div className={cx('row')} style={{ marginTop: 10, flexWrap: 'wrap' }}>
            {!notTriaged && !closed && typeof f.triage_priority_score === 'number' && (
              <><span className={cx('score', 'num')} style={{ fontWeight: 700, fontSize: 15 }}>{f.triage_priority_score.toFixed(1)}</span>{tier && <TierChip tier={tier} />}</>
            )}
            <DispChip d={r.disposition} />
            <span className={cx('chip', 'ghost')}>{dispositionLine(r, proof?.kind)}</span>
            <Sev s={f.severity} /><span className={cx('faint')} style={{ fontSize: 11 }}>{t('findingDrawer.scannerSeverity')}</span>
          </div>
        </div>
        <div className={cx('drawer-b')}>
          {f.triage_tier_rule === 'proven' && !closed && (
            <section className={cx('drawer-sec')}>
              <h4>{t('findingDrawer.proof')}</h4>
              <div className={cx('callout')} style={{ margin: 0, display: 'flex', gap: 10 }}>
                <ShieldCheck size={16} className={cx('proof-ink')} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <b>{proof?.kind ?? t('findingDrawer.provenFallback')}</b>
                  {proof?.text && <div style={{ marginTop: 2 }}>{proof.text}</div>}
                  <div className={cx('faint')} style={{ marginTop: 4, fontSize: 11 }}>
                    {t('findingDrawer.storedProofNote')}
                  </div>
                </div>
              </div>
            </section>
          )}
          {agentEvidence && (
            <section className={cx('drawer-sec')}>
              <h4>{t('findingDrawer.agentEvidence')}</h4>
              <AgentEvidenceBody evidence={agentEvidence} projectId={projectId}
                onOpenDuplicate={id => onOpenFinding(id, t('triage.table.finding'))}
                openChat={{ isOwn: isOwnChat, href: sessionId => chatDeepLinkHref(projectId, sessionId) }} />
            </section>
          )}
          {personDecided(f) && (
            <section className={cx('drawer-sec')}>
              <h4>{t('findingDrawer.personDecision')}</h4>
              <p className={cx('para')}>
                <b>{personDuplicate(f) ? `${t('triage.detail.sameAsLabel')} ${duplicateTargetText(f)}`
                  : f.triage_status === 'confirmed' ? t('findingDrawer.real') : t('findingDrawer.falsePositive')}</b> · {t('findingDrawer.decisionVia').replace('{source}', f.decided_via === 'mcp' ? t('findingDrawer.mcpToken') : t('findingDrawer.theApp'))}
                {f.triage_reason ? <> — “{f.triage_reason}”</> : null}. {t('findingDrawer.personDecisionOutranks')}
              </p>
            </section>
          )}
          {closed && (
            <section className={cx('drawer-sec')}>
              <h4>{r.section === 3 ? t('findingDrawer.resolved') : t('findingDrawer.outOfRanking')}</h4>
              <p className={cx('para')}>
                {t('findingDrawer.storedRule')} <b>{f.triage_tier_rule || dispositionLine(r)}</b>. {t('findingDrawer.closedScoreExplanation')}
                {r.section === 2 && r.disposition === 'candidate' ? t('findingDrawer.closedCandidateNote') : ''}
              </p>
            </section>
          )}
          {!notTriaged && !closed && factors && (
            <section className={cx('drawer-sec')}>
              <h4>{t('findingDrawer.whyRank').replace('{rule}', f.triage_tier_rule || '')}</h4>
              {FACTOR_KEYS.map(k => {
                const v = factors[k]?.value
                return (
                  <div className={cx('factor')} key={k}>
                    <span className={cx('fk')}>{t(FACTOR_KEY[k as keyof typeof FACTOR_KEY] ?? 'findingDrawer.factorReal')} <span className={cx('faint', 'mono')}>{k}</span></span>
                    <span className={cx('bar')}><span style={{ width: `${Math.max(0, Math.min(1, v ?? 0)) * 100}%` }} /></span>
                    <span className={cx('fv')}>{formatFactor(k, v)}</span>
                    {factors[k]?.evidence && <span className={cx('factor-ev')}>{factors[k].evidence}</span>}
                  </div>
                )
              })}
              <p className={cx('para')} style={{ marginTop: 6, fontSize: 11 }}>
                {t('findingDrawer.scoreFormula')}{typeof f.triage_risk === 'number' ? ` (C × L × I × R = ${f.triage_risk.toFixed(3)})` : ''}
              </p>
            </section>
          )}
          {f.agent_lead === true && (
            <section className={cx('drawer-sec')}>
              <div className={cx('callout')} style={{ margin: 0 }}>
                <b>{t('findingDrawer.leadTitle')}</b> {t('findingDrawer.leadBody').replace('{status}', 'needs_agent_confirmation')}
                
              </div>
            </section>
          )}
          <section className={cx('drawer-sec')}>
            <h4>{t('findingDrawer.reportGates')}</h4>
            {notTriaged ? <p className={cx('para')}>{t('findingDrawer.notMeasured')}</p>
              : r.section === 3 ? <p className={cx('para')}>{t('findingDrawer.noBlocker')}</p>
                : gates === null ? <p className={cx('para')}>{t('findingDrawer.notRecorded')}</p>
                  : gates === 'none' ? <p className={cx('para')}>{t('findingDrawer.scoredBeforeGates')}</p>
                    : (
                      <div className={cx('gates')}>
                        {GATES.map(g => {
                          const v = gates[g]
                          return (
                            <div key={g} className={cx('gate', v === true ? 'pass' : v === false ? 'fail' : 'unk')}
                              title={v === false ? t(GATE_BLOCKER_KEY[g].failed) : v === null ? t(GATE_BLOCKER_KEY[g].unknown) : undefined}>
                              <span className={cx('gi')}>{v === true ? <Check size={11} /> : v === false ? <Minus size={11} /> : <HelpCircle size={11} />}</span>
                              {t(GATE_KEY[g as keyof typeof GATE_KEY])}{v === null && <span className={cx('faint')} style={{ marginLeft: 'auto', fontSize: 11 }}>{t('findingDrawer.unknown')}</span>}
                            </div>
                          )
                        })}
                      </div>
                    )}
          </section>
          {REVIEW_VERDICT_LABELS[verdict] && reviewVia !== 'none' && (
            <section className={cx('drawer-sec')}>
              <h4>{t('findingDrawer.reviewHeading').replace('{source}', reviewVia === 'mcp' ? t('findingDrawer.reviewExternalAgent') : t('findingDrawer.reviewBuiltInAI')).replace('{final}', f.triage_decided_by === 'review' ? t('findingDrawer.reviewFinalValues') : '')}</h4>
              <p className={cx('para')}>
                <span className={cx('chip', verdict === 'real' ? 'T1' : verdict === 'doubtful' ? 'T3' : '')}>{t(REVIEW_VERDICT_KEY[verdict as keyof typeof REVIEW_VERDICT_KEY] ?? 'findingDrawer.reviewVerdictUnclear')}</span>{' '}
                {f.triage_ai_why}
                {f.review_state === 'stale' && <span className={cx('faint')}>{t('findingDrawer.reviewStale')}</span>}
              </p>
              {f.triage_ai_quote && <div className={cx('quote')}>{f.triage_ai_quote}</div>}
              {verdict === 'false_positive' && r.section !== 2 && (
                <p className={cx('para')} style={{ marginTop: 6, fontSize: 11 }}>
                  {r.section === 3 ? t('findingDrawer.resolvedVerdictNoLongerApplies') : t('findingDrawer.verdictOutranked')}
                </p>
              )}
            </section>
          )}
          <section className={cx('drawer-sec')}>
            <h4>{t('findingDrawer.signals')}</h4>
            <Signals list={f.triage_signals} max={8} />
            <p className={cx('para')} style={{ marginTop: 6, fontSize: 11 }}>
              {f.triage_detector ? <>{t('findingDrawer.detector')} <span className={cx('mono')}>{f.triage_detector}</span></> : t('findingDrawer.noDetector')}
              {proof?.cves?.length ? <>{t('findingDrawer.cites')} <span className={cx('mono')}>{proof.cves.join(', ')}</span></> : null}
            </p>
            {f.triage_proof && (
              <p className={cx('para')} style={{ marginTop: 6, fontSize: 11 }}>
                {t('findingDrawer.agentHostProofWarning')}
              </p>
            )}
          </section>
          {f.triage_group_key && (
            <section className={cx('drawer-sec')}>
              <h4>{t('findingDrawer.sameFixCount').replace('{count}', String(same.length + 1)).replace('{word}', same.length ? t('findingDrawer.findingPlural') : t('findingDrawer.findingSingular'))}</h4>
              {f.triage_fix_lever && <p className={cx('para')}><b>{f.triage_fix_lever}</b></p>}
              {same.slice(0, 5).map(m => (
                <div key={`${m.label}:${m.id}`} className={cx('kv', 'click')} role="button" tabIndex={0} style={{ padding: '6px 0' }}
                  onClick={() => onOpenFinding(m.id, m.label)} onKeyDown={activate(() => onOpenFinding(m.id, m.label))}>
                  <span className={cx('k')}>{m.name || m.id}</span>
                  <span className={cx('v')} style={{ fontWeight: 400 }}>{(TIERS as readonly string[]).includes(m.tier) && m.state === 'open'
                    ? <TierChip tier={m.tier as Tier} sm /> : <span className={cx('faint')}>{m.state}</span>}</span>
                </div>
              ))}
              {detail.isLoading && <p className={cx('para')}>{t('findingDrawer.readingGroup')}</p>}
            </section>
          )}
          <section className={cx('drawer-sec')}>
            <h4>{t('findingDrawer.evidence')}{evidence.data && !evidence.data.matches_last_run ? t('findingDrawer.evidenceChanged') : ''}</h4>
            {evidence.isLoading ? <p className={cx('para')}>{t('findingDrawer.readingEvidence')}</p>
              : evidence.isError ? <p className={cx('para')}>{t('findingDrawer.evidenceUnreadable')}</p>
                : evidence.data?.evidence ? <pre className={cx('quote')} style={{ whiteSpace: 'pre-wrap', maxHeight: 240, overflow: 'auto' }}>{evidence.data.evidence}</pre>
                  : <p className={cx('para')}>{t('findingDrawer.noEvidenceText')}</p>}
            <p className={cx('para')} style={{ marginTop: 4, fontSize: 11 }}>
              {t('findingDrawer.evidenceUntrusted').replace('{source}', agentEvidence ? t('findingDrawer.agentProof') : t('findingDrawer.scannerOutput'))}
            </p>
          </section>
          {detail.isError && <p className={cx('para')}>{t('findingDrawer.detailUnreadable')}</p>}
          <p className={cx('faint')} style={{ fontSize: 11 }}>{t('findingDrawer.boardSection').replace('{section}', t(SECTION_KEY[typeof r.section === 'number' ? r.section : 0]))}</p>
        </div>
        <div className={cx('drawer-f')}>
          <Link className={cx('btn', 'primary')} href={priorityBoardHref(projectId, { finding: f.id, label: f.label })}><Workflow size={13} />{t('findingDrawer.openPriorityBoard')}</Link>
          <Link className={cx('btn')} href={graphNodeHref(projectId, f.node_id, f.id)}><ExternalLink size={13} />{f.node_id ? t('findingDrawer.nodeInGraph').replace('{id}', f.node_id) : t('findingDrawer.findGraphMap')}</Link>
          <span className={cx('grow')} />
          <button type="button" className={cx('icon-btn')} title={t('findingDrawer.copyLink')} aria-label={t('findingDrawer.copyLink')}
            onClick={() => { void copyText(shareUrl).catch(() => {}) }}><Copy size={13} /></button>
        </div>
      </Drawer>
    </>
  )
}
