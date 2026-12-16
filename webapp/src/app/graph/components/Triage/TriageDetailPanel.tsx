'use client'

/**
 * Why a finding sits where it does on the Priority Board: the result, the
 * rules that scored it, the review that corrected it, the decision that
 * overrides both, the evidence a reviewer read, and the findings it shares a
 * fix with. On the RedAmon agent's own finding a person can also mark it the
 * same as a recon finding ("Same as"); a recon finding lists the agent
 * findings marked the same as it.
 *
 * It is a side panel over the board rather than a page, so the board stays
 * usable behind it: an agent error here is an inline Retry, not a broken tab.
 * The evidence loads on its own spinner because it is the one slow, large
 * read, and the rest of the panel is useful without it.
 */

import type { MessageKey } from '@/i18n/messages'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { AlertTriangle, Check, Copy, Loader2, RotateCcw, X } from 'lucide-react'
import {
  FACTOR_KEYS, asTier, baseLine,
  changedFactors, decisionChip, fmtWhen, formatFactor, parseFactors, parseJson,
  personDecided, personDuplicate, reviewChip, tierForScore, tierOf,
  type TriageFinding, type VerdictResult, type VerdictStatus,
} from './triageLayers'
import { DispositionLine } from './DispositionChip'
import { readDisposition } from '@/lib/triage/disposition'
import { readAgentEvidence } from '@/lib/triage/agentEvidence'
import { AgentEvidenceBody, type OpenChat } from './AgentEvidenceSection'
import { triageBodyErrorText } from '@/lib/triage/errorText'
import { priorityBoardHref } from '@/app/graph/deepLinks'
import { toApiError } from '@/lib/apiError'
import { useRefusal } from '@/hooks/useRefusal'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './TriageDetailPanel.module.css'

interface GroupMember {
  id: string
  label: string
  name: string
  state: string
  score: number | null
  tier: string
  host: string
}

/** The recon finding an agent finding's "Same as" names, as the detail read it. */
interface DuplicateOfDetail {
  id: string
  label: string | null
  name: string
  muted: boolean
  /** A rescan removed it; the decision stands until a person resets it. */
  gone: boolean
}

/** An agent finding a person marked the same as this recon finding. */
interface AgentDuplicate {
  id: string
  name: string
  proven: boolean
  observations: number
  marked_at: string | null
}

interface FindingDetail {
  row: TriageFinding & { proven_now?: boolean; proof_types?: string[] }
  group: GroupMember[]
  detector: { key: string; real: number; fp: number }
  review_survives_rescan?: boolean
  /** Only on the RedAmon agent's own findings: read with readAgentEvidence. */
  agent?: unknown
  /** Only on an agent finding a person marked "Same as". */
  duplicate_of?: DuplicateOfDetail
  /** Only on a recon finding, when agent findings were marked the same as it. */
  agent_duplicates?: AgentDuplicate[]
}

interface EvidenceAnswer {
  evidence: string
  matches_last_run: boolean
  reviewable: boolean
  not_reviewable_because: string | null
  review_survives_rescan: boolean
}

type Load<T> =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'gone' }
  | { kind: 'ready'; data: T }

export interface DetailTarget {
  id: string
  label: string
  name: string
}

/** The recon finding a "Same as" names. */
export type DuplicateTarget = DetailTarget

/** What the panel knows about a finding it asks the board to open. */
export interface OpenHint {
  /** Muted, so off the board: the board says so instead of opening it. */
  muted?: boolean
}

interface TriageDetailPanelProps {
  projectId: string
  target: DetailTarget
  /** The board's current row, null once it has been dropped. A verdict made
   *  from the panel or the row replaces it, and the panel follows. */
  row: TriageFinding | null
  onClose: () => void
  /** `duplicateOf` goes with `duplicate` ("Same as") only. */
  onVerdict: (status: VerdictStatus, reason: string, duplicateOf?: DuplicateTarget) => Promise<VerdictResult>
  /** The finding no longer exists: drop it from the board. */
  onGone: () => void
  onReload: () => void
  /** Opens an agent finding's session chat, offered only on the viewer's own sessions. */
  openChat?: OpenChat
  /** Opens another finding in this panel; without it, a link to the board. */
  onOpenFinding?: (target: DetailTarget, hint?: OpenHint) => void
}

interface Corrections {
  verdict?: string
  impact_multiplier?: number
  impact_quote?: string
  disputed_facts?: Array<{ fact?: string; quote?: string }>
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json().catch(() => ({}))) as Record<string, unknown>
}

function failureText(body: Record<string, unknown>, status: number, fallback: string): string {
  return triageBodyErrorText(body, status, fallback)
}

export function TriageDetailPanel({
  projectId, target, row, onClose, onVerdict, onGone, onReload, openChat, onOpenFinding,
}: TriageDetailPanelProps) {
  const { t } = useI18n()
  const [detail, setDetail] = useState<Load<FindingDetail>>({ kind: 'loading' })
  const [evidence, setEvidence] = useState<Load<EvidenceAnswer>>({ kind: 'loading' })
  // A person's decision is triage:verdict's; a read share reads the decision and makes none (4.11).
  const verdictRefusal = useRefusal('triage:verdict', projectId)?.text ?? null
  const [detailTry, setDetailTry] = useState(0)
  const [evidenceTry, setEvidenceTry] = useState(0)
  /** The board row as it was when the detail loaded. A different object later
   *  means a verdict replaced it, so its newer values win over the detail's. */
  const [rowAtLoad, setRowAtLoad] = useState<TriageFinding | null>(row)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<VerdictStatus | null>(null)
  const [decisionError, setDecisionError] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  /** The target a "Same as" just made names, until the detail is read again. */
  const [chosen, setChosen] = useState<DuplicateTarget | null>(null)

  const query = `projectId=${encodeURIComponent(projectId)}` +
    `&findingId=${encodeURIComponent(target.id)}&label=${encodeURIComponent(target.label)}`

  useEffect(() => {
    let live = true
    setDetail({ kind: 'loading' })
    ;(async () => {
      try {
        const res = await fetch(`/api/triage/finding?${query}`)
        const body = await readJson(res)
        if (!live) return
        if (res.status === 404) {
          setDetail({ kind: 'gone' })
          onGone()
          return
        }
        if (!res.ok) {
          setDetail({ kind: 'error', message: failureText(body, res.status, t('triage.detail.findingLoadFailed')) })
          return
        }
        setRowAtLoad(row)
        setDetail({ kind: 'ready', data: body as unknown as FindingDetail })
      } catch (e) {
        if (live) setDetail({ kind: 'error', message: toApiError(e, t('triage.detail.noAnswer')).message })
      }
    })()
    return () => { live = false }
    // `row` and `onGone` are read at load time only; a new row object must not
    // refetch the detail, which is what the merge below is for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, detailTry])

  useEffect(() => {
    let live = true
    setEvidence({ kind: 'loading' })
    ;(async () => {
      try {
        const res = await fetch(`/api/triage/evidence?${query}`)
        const body = await readJson(res)
        if (!live) return
        if (res.status === 404) {
          setEvidence({ kind: 'gone' })
          return
        }
        if (!res.ok) {
          setEvidence({ kind: 'error', message: failureText(body, res.status, t('triage.detail.evidenceLoadFailed')) })
          return
        }
        setEvidence({ kind: 'ready', data: body as unknown as EvidenceAnswer })
      } catch (e) {
        if (live) setEvidence({ kind: 'error', message: toApiError(e, t('triage.detail.noAnswer')).message })
      }
    })()
    return () => { live = false }
  }, [query, evidenceTry])

  // A decision changes what the evidence read says (who decided, whether a
  // review may still apply), so a replaced row re-reads it.
  const rowChanged = detail.kind === 'ready' && row !== null && row !== rowAtLoad
  useEffect(() => {
    if (rowChanged) setEvidenceTry(n => n + 1)
  }, [rowChanged, row])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape on the Reset confirm cancels the confirm, not the panel too.
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"][aria-modal="true"]')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const decide = useCallback(async (status: VerdictStatus, duplicateOf?: DuplicateTarget) => {
    setBusy(status)
    setDecisionError(null)
    try {
      const result = await onVerdict(status, reason.trim(), duplicateOf)
      if (result.ok) {
        setReason('')
        if (duplicateOf) {
          setChosen(duplicateOf)
          setPicking(false)
        }
      } else if (!result.cancelled) setDecisionError(result.message)
    } finally {
      setBusy(null)
    }
  }, [onVerdict, reason])

  const view: FindingDetail['row'] | null = detail.kind === 'ready'
    ? (rowChanged && row ? { ...detail.data.row, ...row } : detail.data.row)
    : null
  const agentEvidence = detail.kind === 'ready' ? readAgentEvidence(detail.data.agent, view) : null

  return (
    <aside className={styles.panel} aria-label={t('triage.detail.findingDetails')}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <h3 className={styles.title}>{view?.name || target.name || target.id}</h3>
          <p className={styles.subtitle}>
            {[view?.label ?? target.label, view?.severity, view?.source]
              .filter(Boolean).join(' · ')}
          </p>
        </div>
        <button
          type="button" className={styles.iconButton} onClick={onClose}
          aria-label={t('triage.detail.closeDetails')} title={t('triage.detail.closeEsc')}
        >
          <X size={16} />
        </button>
      </header>

      <div className={styles.body}>
        {detail.kind === 'loading' && (
          <div className={styles.skeleton} role="status" aria-label={t('triage.detail.loadingFinding')}>
            <span className={styles.skeletonBar} />
            <span className={styles.skeletonBar} />
            <span className={styles.skeletonBarShort} />
            <span className={styles.skeletonBlock} />
          </div>
        )}

        {detail.kind === 'error' && (
          <div className={styles.errorBox} role="alert">
            <AlertTriangle size={14} />
            <span className={styles.errorText}>{detail.message}</span>
            <button type="button" className={styles.button} onClick={() => setDetailTry(n => n + 1)}>
              {t('triage.detail.retry')}
            </button>
          </div>
        )}

        {detail.kind === 'gone' && (
          <div className={styles.goneBox} role="alert">
            <p>
              {t('triage.detail.findingGone')}
            </p>
            <button
              type="button" className={styles.button}
              onClick={() => { onReload(); onClose() }}
            >
              {t('triage.detail.reloadBoard')}
            </button>
          </div>
        )}

        {view && detail.kind === 'ready' && (
          <>
            <ResultSection row={view} />
            {agentEvidence && (
              <Section title={t('triage.detail.agentEvidence')}>
                <AgentEvidenceBody evidence={agentEvidence} projectId={projectId} openChat={openChat} />
              </Section>
            )}
            <RulesSection row={view} detector={detail.data.detector} />
            <ReviewSection row={view} evidence={evidence} />
            <DecisionSection
              row={view}
              reason={reason}
              onReason={setReason}
              busy={busy}
              error={decisionError}
              onDecide={decide}
              refusal={verdictRefusal}
              projectId={projectId}
              standing={sameAsTarget(view, detail.data.duplicate_of, chosen, t('triage.table.finding'))}
              demonstrated={agentEvidence?.proven === true ||
                (view as { agent_proven?: unknown }).agent_proven === true}
              sameAs={agentEvidence ? {
                possible: agentEvidence.possibleDuplicates,
                picking,
                onPick: () => { setDecisionError(null); setPicking(true) },
                onCancel: () => setPicking(false),
              } : null}
              onOpenFinding={onOpenFinding}
            />
            {(detail.data.agent_duplicates ?? []).length > 0 && (
              <AgentDuplicatesSection
                projectId={projectId}
                duplicates={detail.data.agent_duplicates ?? []}
                onOpenFinding={onOpenFinding}
              />
            )}
            <EvidenceSection
              evidence={evidence}
              survivesRescan={detail.data.review_survives_rescan}
              onRetry={() => setEvidenceTry(n => n + 1)}
              byAgent={agentEvidence !== null}
            />
            <GroupSection members={detail.data.group ?? []} selfId={view.id} />
          </>
        )}
      </div>
    </aside>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h4 className={styles.sectionTitle}>{title}</h4>
      {children}
    </section>
  )
}

function tierLabel(tier: NonNullable<ReturnType<typeof asTier>>, t: (key: MessageKey) => string): string {
  switch (tier) {
    case 'T1': return t('triage.table.tier.t1')
    case 'T2': return t('triage.table.tier.t2')
    case 'T3': return t('triage.table.tier.t3')
    case 'T4': return t('triage.table.tier.t4')
  }
}

function factorLabel(key: string, t: (key: MessageKey) => string): string {
  switch (key) {
    case 'C': return t('triage.table.factor.real')
    case 'L': return t('triage.table.factor.exploit')
    case 'I': return t('triage.table.factor.impact')
    case 'R': return t('triage.table.factor.reach')
    default: return key
  }
}

function neverScored(row: TriageFinding): boolean {
  return !row.triage_run_id && typeof row.triage_priority_score !== 'number'
}

function ResultSection({ row }: { row: TriageFinding }) {
  const { t } = useI18n()
  const disposition = <DispositionLine result={readDisposition(row)} className={styles.disposition} />
  if (neverScored(row)) {
    return (
      <Section title={t('triage.detail.result')}>
        <p className={styles.lead}>{t('triage.detail.notTriagedYet')}</p>
        {disposition}
        <p className={styles.muted}>
          {t('triage.detail.notScoredHint')}
        </p>
      </Section>
    )
  }
  const tier = tierOf(row)
  const score = row.triage_priority_score
  const base = baseLine(row)
  const legacy = !parseFactors(row.triage_base_factors)
  return (
    <Section title={t('triage.detail.result')}>
      <div className={styles.resultLine}>
        <span className={styles.score}>{typeof score === 'number' ? score.toFixed(1) : '-'}</span>
        <span className={`${styles.tierChip} ${styles[`tier${tier}`] ?? ''}`}>{tierLabel(tier, t)}</span>
        <span className={styles.muted}>{row.triage_state || 'open'}</span>
      </div>
      {disposition}
      {row.triage_tier_rule && <p className={styles.muted}>{row.triage_tier_rule}</p>}
      {base && (
        <p className={styles.baseLine} title={base.title}>
          {base.text}{' '}
          <span className={base.up ? styles.deltaUp : styles.deltaDown}>{base.delta}</span>
        </p>
      )}
      {legacy && (
        <p className={styles.muted}>
          {t('triage.detail.rulesScoreLegacy').replace('{score}', typeof row.triage_math_score === 'number' ? row.triage_math_score.toFixed(1) : '-')}
        </p>
      )}
      <p className={styles.muted}>
        {t('triage.detail.decidedByLabel').replace('{who}', row.triage_decided_by === 'person' ? t('triage.table.filterOption.you') : row.triage_decided_by === 'review' ? t('triage.table.filterOption.aReview') : t('triage.table.filterOption.rulesOnly'))}
        {row.triage_rescored_at ? t('triage.detail.rescoredAt').replace('{date}', fmtWhen(row.triage_rescored_at)) : ''}
        {row.triaged_at ? t('triage.detail.runOf').replace('{date}', fmtWhen(row.triaged_at)) : ''}
      </p>
    </Section>
  )
}

function RulesSection({ row, detector }: { row: TriageFinding; detector: FindingDetail['detector'] }) {
  const { t } = useI18n()
  const baseF = parseFactors(row.triage_base_factors)
  const finalF = parseFactors(row.triage_factors)
  const moved = changedFactors(finalF, baseF)
  const inputs = parseJson<{ proven?: boolean; kev?: boolean }>(row.triage_tier_inputs)
  const signals = row.triage_signals ?? []
  const decisions = detector ? detector.real + detector.fp : 0
  const baseTier = asTier(row.triage_base_tier) ??
    (typeof row.triage_math_score === 'number' ? tierForScore(row.triage_math_score) : null)

  return (
    <Section title={t('triage.detail.rules')}>
      {baseF ? (
        <table className={styles.factorTable}>
          <thead>
            <tr><th>{t('triage.detail.factor')}</th><th>{t('triage.detail.rules')}</th><th>{t('triage.detail.final')}</th><th>{t('triage.detail.evidence')}</th></tr>
          </thead>
          <tbody>
            {FACTOR_KEYS.map(key => (
              <tr key={key}>
                <td>{factorLabel(key, t)}</td>
                <td className={styles.num}>{formatFactor(key, baseF[key]?.value)}</td>
                <td className={`${styles.num} ${moved.has(key) ? styles.moved : ''}`}>
                  {formatFactor(key, finalF?.[key]?.value)}
                </td>
                <td className={styles.evidenceCell}>{baseF[key]?.evidence || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.muted}>{t('triage.detail.factorBreakdownNextRun')}</p>
      )}
      {baseTier && (
        <p className={styles.muted}>
          {t('triage.detail.rulesScoreTier').replace('{score}', typeof row.triage_math_score === 'number' ? row.triage_math_score.toFixed(1) : '-').replace('{tier}', tierLabel(baseTier, t))}
          {row.triage_base_tier_rule ? ` (${row.triage_base_tier_rule})` : ''}
        </p>
      )}
      {inputs && (
        <p className={styles.muted}>
          {t('triage.detail.provenInputs').replace('{proven}', inputs.proven ? t('graph.nodeDrawer.yes') : t('graph.nodeDrawer.no')).replace('{kev}', inputs.kev ? t('graph.nodeDrawer.yes') : t('graph.nodeDrawer.no'))}
        </p>
      )}
      {signals.length > 0 && (
        <div className={styles.chips}>
          {signals.map(sig => (
            <span key={sig} className={styles.signalChip}>{sig.replace(/_/g, ' ')}</span>
          ))}
        </div>
      )}
      {detector?.key && (
        <p className={styles.muted}>
          {decisions > 0
            ? t('triage.detail.detectorJudgedReal').replace('{detector}', detector.key).replace('{real}', String(detector.real)).replace('{total}', String(decisions))
            : t('triage.detail.detectorNoneDecided').replace('{detector}', detector.key)}
        </p>
      )}
    </Section>
  )
}

function notReviewableLabel(code: string, t: (key: MessageKey) => string): string {
  switch (code) {
    case 'proven': return t('triage.detail.notReviewable.proven')
    case 'decided_by_person': return t('triage.detail.notReviewable.decidedByPerson')
    case 'source_not_reviewed': return t('triage.detail.notReviewable.sourceNotReviewed')
    case 'not_open': return t('triage.detail.notReviewable.notOpen')
    case 'no_evidence': return t('triage.detail.notReviewable.noEvidence')
    case 'not_scored': return t('triage.detail.notReviewable.notScored')
    case 'out_of_triage_scope': return t('triage.detail.notReviewable.outOfScope')
    default: return code
  }
}

function ReviewSection({ row, evidence }: { row: TriageFinding; evidence: Load<EvidenceAnswer> }) {
  const { t } = useI18n()
  const chip = reviewChip(row)
  const corrections = parseJson<Corrections>(row.triage_ai_corrections)
  const disputes = (corrections?.disputed_facts ?? []).filter(d => d.fact)
  const multiplier = corrections?.impact_multiplier
  const notReviewable = evidence.kind === 'ready' && !evidence.data.reviewable
    ? evidence.data.not_reviewable_because : null

  return (
    <Section title={t('triage.detail.review')}>
      {chip ? (
        <>
          <div className={styles.chips}>
            <span className={`${styles.chip} ${styles[`review_${chip.verdict}`] ?? ''}`} title={chip.title}>
              {chip.text}
            </span>
            {chip.stale && (
              <span className={styles.staleChip} title={t('triage.detail.staleReviewTitle')}>
                {t('triage.detail.outOfDate')}
              </span>
            )}
          </div>
          <p className={styles.muted}>
            {row.reviewed_via === 'mcp'
              ? `External agent over MCP · token ${row.triage_ai_by || '?'}`
              : `Built-in AI · ${row.triage_ai_model || 'model not recorded'}`}
            {row.triage_ai_at ? ` · ${fmtWhen(row.triage_ai_at)}` : ''}
          </p>
          {row.triage_ai_why && <p>{row.triage_ai_why}</p>}
          {row.triage_ai_quote && <blockquote className={styles.quote}>{row.triage_ai_quote}</blockquote>}
          {disputes.length > 0 && (
            <ul className={styles.list}>
              {disputes.map((d, i) => (
                <li key={`${d.fact}-${i}`}>
                  {t('triage.detail.disputes')} <strong>{String(d.fact).replace(/_/g, ' ')}</strong>
                  {d.quote ? <>: <q>{d.quote}</q></> : null}
                </li>
              ))}
            </ul>
          )}
          {typeof multiplier === 'number' && multiplier !== 1 && (
            <p className={styles.muted}>
              {t('triage.detail.impactMultiplier').replace('{multiplier}', multiplier.toFixed(2))}
              {corrections?.impact_quote ? '' : ` ${t('triage.detail.impactNotApplied')}`}
            </p>
          )}
        </>
      ) : (
        <p className={styles.muted}>{t('triage.detail.notReviewed')}</p>
      )}
      {notReviewable && (
        <p className={styles.note}>
          {t('triage.detail.notReviewablePrefix').replace('{reason}', notReviewableLabel(notReviewable, t))}
        </p>
      )}
    </Section>
  )
}

/** What "Same as" shows: the finding a standing decision names, or null. */
interface SameAsTarget extends DetailTarget {
  muted: boolean
  gone: boolean
}

/**
 * The finding a standing "Same as" names. The detail's read wins when it is of
 * the same finding (it knows whether the finding is gone or muted); the one a
 * person just picked comes next; else the row's own id.
 */
function sameAsTarget(row: TriageFinding, read: DuplicateOfDetail | undefined,
                      chosen: DuplicateTarget | null, fallbackLabel: string): SameAsTarget | null {
  const id = row.triage_duplicate_of
  if (!personDuplicate(row) || !id) return null
  if (read && read.id === id) {
    return { id, label: read.label || row.triage_duplicate_of_label || fallbackLabel,
             name: read.name, muted: read.muted, gone: read.gone }
  }
  if (chosen && chosen.id === id) return { ...chosen, muted: false, gone: false }
  return { id, label: row.triage_duplicate_of_label || fallbackLabel, name: '', muted: false, gone: false }
}

/** A finding by name: opened in the panel when it can be, else a link to the board. */
function FindingLink({ projectId, target, onOpen, hint }: {
  projectId: string; target: DetailTarget; onOpen?: (target: DetailTarget, hint?: OpenHint) => void
  hint?: OpenHint
}) {
  const { t } = useI18n()
  const text = target.name || target.id
  if (onOpen) {
    return (
      <button
        type="button" className={styles.linkButton} title={t('triage.detail.openFinding')}
        onClick={() => onOpen({ id: target.id, label: target.label, name: text }, hint)}
      >
        {text}
      </button>
    )
  }
  return (
    <Link className={styles.linkButton} href={priorityBoardHref(projectId, { finding: target.id, label: target.label })}
      title={t('triage.detail.openFindingOnBoard')}>
      {text}
    </Link>
  )
}

interface SameAsProps {
  /** The recon findings the agent's writer named as possible duplicates. */
  possible: string[]
  picking: boolean
  onPick: () => void
  onCancel: () => void
}

interface DecisionSectionProps {
  row: TriageFinding
  reason: string
  onReason: (value: string) => void
  busy: VerdictStatus | null
  error: string | null
  onDecide: (status: VerdictStatus, duplicateOf?: DuplicateTarget) => void
  /** Why this person cannot decide, or null. */
  refusal: string | null
  projectId: string
  /** The finding a standing "Same as" names, shown with or without the agent block. */
  standing: SameAsTarget | null
  /** The agent demonstrated this finding: a "Same as" leaves the proof here. */
  demonstrated: boolean
  /** Offered on the RedAmon agent's own findings only; null elsewhere. */
  sameAs: SameAsProps | null
  onOpenFinding?: (target: DetailTarget, hint?: OpenHint) => void
}

function DecisionSection({
  row, reason, onReason, busy, error, onDecide, refusal, projectId, standing, demonstrated, sameAs, onOpenFinding,
}: DecisionSectionProps) {
  const { t } = useI18n()
  const chip = decisionChip(row)
  const decided = personDecided(row)
  return (
    <Section title={t('triage.detail.decision')}>
      {chip ? (
        <>
          <span className={`${styles.chip} ${styles.decisionChip}`} title={chip.title}>{chip.text}</span>
          {standing && (
            <p className={styles.sameAsLine} data-testid="same-as">
              {t('triage.detail.sameAsLabel')}{' '}
              {standing.gone
                ? <span className={styles.groupName}>{standing.name || standing.id}</span>
                : <FindingLink projectId={projectId} target={standing} onOpen={onOpenFinding}
                    hint={{ muted: standing.muted }} />}
              {standing.gone && (
                <span className={styles.note}>
                  {' '}{t('triage.detail.sameAsTargetGone')}
                </span>
              )}
              {standing.muted && <span className={styles.muted}> {t('triage.detail.mutedSuffix')}</span>}
            </p>
          )}
          {standing && demonstrated && (
            <p className={styles.note} data-testid="same-as-demonstrated">
              {t('triage.detail.sameAsDemonstrationStays').replace('{finding}', standing.name || standing.id)}
            </p>
          )}
          {row.triage_verdict_at && <p className={styles.muted}>{fmtWhen(row.triage_verdict_at)}</p>}
          {row.triage_reason && <p>{row.triage_reason}</p>}
        </>
      ) : (
        <p className={styles.muted}>{t('triage.detail.noDecision')}</p>
      )}
      <label className={styles.reasonLabel}>
        {t('triage.detail.reasonOptional')}
        <textarea
          className={styles.reason}
          value={reason}
          maxLength={500}
          rows={2}
          onChange={e => onReason(e.target.value)}
          disabled={!!refusal}
          placeholder={t('triage.detail.reasonPlaceholder')}
        />
      </label>
      <div className={styles.decisionButtons}>
        <button
          type="button" className={styles.button} disabled={busy !== null || !!refusal}
          onClick={() => onDecide('confirmed')}
          title={refusal ?? t('triage.table.markRealTitle')}
        >
          {busy === 'confirmed' ? <Loader2 size={13} className={styles.spin} /> : <Check size={13} />} {t('triage.table.real')}
        </button>
        <button
          type="button" className={styles.button} disabled={busy !== null || !!refusal}
          onClick={() => onDecide('likely_noise')}
          title={refusal ?? t('triage.table.falsePositiveTitle')}
        >
          {busy === 'likely_noise' ? <Loader2 size={13} className={styles.spin} /> : <X size={13} />} {t('triage.detail.falsePositiveAction')}
        </button>
        {sameAs && (
          <button
            type="button" className={styles.button} disabled={busy !== null || !!refusal || sameAs.picking}
            onClick={sameAs.onPick} aria-expanded={sameAs.picking} aria-controls={SAME_AS_PICKER_ID}
            title={refusal ?? t('triage.detail.sameAsPickerHint')}
          >
            {busy === 'duplicate' ? <Loader2 size={13} className={styles.spin} /> : <Copy size={13} />} {t('triage.detail.sameAsAction')}
          </button>
        )}
        {decided && (
          <button
            type="button" className={styles.button} disabled={busy !== null || !!refusal}
            onClick={() => onDecide('unreviewed')}
            title={refusal ?? t('triage.table.resetTitle')}
          >
            {busy === 'unreviewed' ? <Loader2 size={13} className={styles.spin} /> : <RotateCcw size={13} />} {t('triage.table.reset')}
          </button>
        )}
      </div>
      {sameAs?.picking && !refusal && (
        <SameAsPicker
          projectId={projectId}
          possible={sameAs.possible}
          demonstrated={demonstrated}
          busy={busy !== null}
          onPick={t => onDecide('duplicate', t)}
          onCancel={sameAs.onCancel}
        />
      )}
      {refusal && <p className={styles.muted} role="note">{refusal}.</p>}
      {error && <p className={styles.inlineError} role="alert">{error}</p>}
    </Section>
  )
}

const PICKER_MATCHES = 20
const SAME_AS_PICKER_ID = 'same-as-picker'

/**
 * Picks the recon finding an agent finding is the same as: the possible
 * duplicates the agent's writer named come first, then a search over the
 * project's scanner findings. Only findings on the board are offered (muted
 * ones are not), and never another of the agent's: the agent refuses both.
 */
function SameAsPicker({ projectId, possible, demonstrated, busy, onPick, onCancel }: {
  projectId: string
  possible: string[]
  demonstrated: boolean
  busy: boolean
  onPick: (target: DuplicateTarget) => void
  onCancel: () => void
}) {
  const { t } = useI18n()
  const [load, setLoad] = useState<Load<TriageFinding[]>>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  // The button that opened the picker is disabled while it is open, so the
  // focus goes to the search once there is something to search.
  useEffect(() => {
    if (load.kind === 'ready') searchRef.current?.focus()
  }, [load.kind])

  // Mounted fresh each time the picker opens, so it starts loading; a Retry
  // sets the spinner from its own click.
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const res = await fetch(`/api/triage/findings?projectId=${encodeURIComponent(projectId)}&foundBy=scanners`)
        const body = await readJson(res)
        if (!live) return
        if (!res.ok) {
          setLoad({ kind: 'error', message: failureText(body, res.status, t('triage.detail.scannerFindingsLoadFailed')) })
          return
        }
        const rows = Array.isArray(body.findings) ? body.findings as TriageFinding[] : []
        setLoad({ kind: 'ready', data: rows.filter(f => f.source !== 'agent') })
      } catch (e) {
        if (live) setLoad({ kind: 'error', message: toApiError(e, t('triage.detail.scannerFindingsLoadFailed')).message })
      }
    })()
    return () => { live = false }
  }, [projectId, attempt])

  const findings = load.kind === 'ready' ? load.data : []
  const suggested = possible
    .map(id => findings.find(f => f.id === id))
    .filter((f): f is TriageFinding => f !== undefined)
  const q = query.trim().toLowerCase()
  const matches = q
    ? findings.filter(f => [f.name, f.host, f.location, f.id]
        .some(v => typeof v === 'string' && v.toLowerCase().includes(q))).slice(0, PICKER_MATCHES)
    : []

  const item = (f: TriageFinding) => (
    <li key={`${f.label}:${f.id}`}>
      <button
        type="button" className={styles.sameAsItem} disabled={busy}
        onClick={() => onPick({ id: f.id, label: f.label, name: f.name || f.id })}
        title={t('triage.detail.markSameAsTitle')}
      >
        <span className={styles.groupName}>{f.name || f.id}</span>
        <span className={styles.muted}>{[f.host || f.location, f.severity, f.source, f.id].filter(Boolean).join(' · ')}</span>
      </button>
    </li>
  )

  return (
    <div className={styles.sameAs} role="group" aria-label={t('triage.detail.sameAsWhichFinding')} id={SAME_AS_PICKER_ID}>
      <p className={styles.muted}>
        {t('triage.detail.sameAsPickerHint')}
      </p>
      {demonstrated && (
        <p className={styles.note} role="note" data-testid="same-as-proof-warning">
          {t('triage.detail.sameAsProofWarning')}
        </p>
      )}
      {load.kind === 'loading' && (
        <p className={styles.muted} role="status">
          <Loader2 size={13} className={styles.spin} /> {t('triage.detail.loadingScannerFindings')}
        </p>
      )}
      {load.kind === 'error' && (
        <div className={styles.errorBox} role="alert">
          <AlertTriangle size={14} />
          <span className={styles.errorText}>{load.message}</span>
          <button
            type="button" className={styles.button}
            onClick={() => { setLoad({ kind: 'loading' }); setAttempt(n => n + 1) }}
          >
            {t('triage.detail.retry')}
          </button>
        </div>
      )}
      {load.kind === 'ready' && (
        <>
          {suggested.length > 0 && (
            <>
              <h5 className={styles.sameAsHeading}>{t('triage.detail.possibleDuplicates')}</h5>
              <ul className={styles.sameAsList} aria-label={t('triage.detail.possibleDuplicates')}>{suggested.map(item)}</ul>
            </>
          )}
          <label className={styles.reasonLabel}>
            {t('triage.detail.searchScannerFindings')}
            <input
              ref={searchRef} type="search" className={styles.sameAsSearch} value={query} maxLength={200}
              onChange={e => setQuery(e.target.value)} placeholder={t('triage.detail.searchNameHostId')}
            />
          </label>
          {q && (matches.length > 0
            ? <ul className={styles.sameAsList} aria-label={t('triage.detail.matchingFindings')}>{matches.map(item)}</ul>
            : <p className={styles.muted}>{t('triage.detail.noScannerMatches')}</p>)}
        </>
      )}
      <div className={styles.decisionButtons}>
        <button type="button" className={styles.button} onClick={onCancel} disabled={busy}>{t('triage.detail.cancel')}</button>
      </div>
    </div>
  )
}

/** On a recon finding: the agent findings a person marked the same as it. */
function AgentDuplicatesSection({ projectId, duplicates, onOpenFinding }: {
  projectId: string
  duplicates: AgentDuplicate[]
  onOpenFinding?: (target: DetailTarget, hint?: OpenHint) => void
}) {
  const { t } = useI18n()
  return (
    <Section title={t('triage.detail.alsoFoundByAgent')}>
      <p className={styles.muted}>
        {t('triage.detail.agentDuplicatesHint')}
      </p>
      <ul className={styles.groupList} data-testid="agent-duplicates">
        {duplicates.map(d => (
          <li key={d.id}>
            <FindingLink projectId={projectId} target={{ id: d.id, label: t('triage.table.finding'), name: d.name }}
              onOpen={onOpenFinding} />
            <span className={styles.muted}>
              {[d.proven ? t('triage.detail.agentDemonstrated') : t('triage.detail.agentNotDemonstrated'),
                t('triage.detail.seenTimes').replace('{count}', String(d.observations)),
                d.marked_at ? t('triage.detail.markedAt').replace('{date}', fmtWhen(d.marked_at)) : ''].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function EvidenceSection({
  evidence, survivesRescan, onRetry, byAgent = false,
}: { evidence: Load<EvidenceAnswer>; survivesRescan?: boolean; onRetry: () => void; byAgent?: boolean }) {
  const { t } = useI18n()
  const survives = evidence.kind === 'ready' ? evidence.data.review_survives_rescan : survivesRescan
  return (
    <Section title={t('triage.detail.evidence')}>
      <p className={styles.untrusted}>
        {byAgent ? t('triage.detail.proofRecorded') : t('triage.detail.scannerOutput')}, {t('triage.detail.evidenceSafety')}
      </p>
      {evidence.kind === 'loading' && (
        <p className={styles.muted} role="status">
          <Loader2 size={13} className={styles.spin} /> {t('triage.detail.loadingEvidence')}
        </p>
      )}
      {evidence.kind === 'error' && (
        <div className={styles.errorBox} role="alert">
          <AlertTriangle size={14} />
          <span className={styles.errorText}>{evidence.message}</span>
          <button type="button" className={styles.button} onClick={onRetry}>{t('triage.detail.retry')}</button>
        </div>
      )}
      {evidence.kind === 'gone' && <p className={styles.muted}>{t('triage.detail.noEvidenceFindingGone')}</p>}
      {evidence.kind === 'ready' && (
        <>
          {evidence.data.evidence
            ? <pre className={styles.evidence}>{evidence.data.evidence}</pre>
            : <p className={styles.muted}>{t('triage.detail.noEvidenceText')}</p>}
          {!evidence.data.matches_last_run && evidence.data.evidence && (
            <p className={styles.muted}>{t('triage.detail.evidenceChanged')}</p>
          )}
        </>
      )}
      {survives === false && (
        <p className={styles.note}>
          {t('triage.detail.reviewNotSurvivesRescan')}
        </p>
      )}
    </Section>
  )
}

function GroupSection({ members, selfId }: { members: GroupMember[]; selfId: string }) {
  const { t } = useI18n()
  const others = members.filter(m => m.id !== selfId)
  return (
    <Section title={t('triage.detail.group')}>
      {others.length === 0 ? (
        <p className={styles.muted}>{t('triage.detail.noRelatedFindings')}</p>
      ) : (
        <ul className={styles.groupList}>
          {members.map(m => {
            const tier = asTier(m.tier)
            return (
              <li key={`${m.label}:${m.id}`} className={m.id === selfId ? styles.groupSelf : ''}>
                <span className={styles.groupName}>{m.name || m.id}</span>
                <span className={styles.muted}>
                  {[m.host, m.state !== 'open' ? m.state : '',
                    typeof m.score === 'number' ? m.score.toFixed(1) : '',
                    tier ? tierLabel(tier, t) : ''].filter(Boolean).join(' · ')}
                  {m.id === selfId ? ' · this finding' : ''}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

export default TriageDetailPanel
