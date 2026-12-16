'use client'

/**
 * The one Triage button, in all three places it appears.
 *
 * There used to be three buttons sending the same message under two different
 * names — "Rank Findings" on the Priority Board, "Start Vulnerability Triage"
 * and "Re-triage" on CypherFix — and only one of them asked for confirmation.
 * They ran the same job, so an operator could press one, see the other page
 * change, and have no idea the two were connected.
 *
 * One component, one label, one dialog.
 *
 * WHY THE DIALOG IS LONG. A triage run is not free and not invisible: it spends
 * LLM budget, replaces the board's order, rewrites the fix list, and blocks
 * version activation while it works. Every one of those is something an
 * operator would reasonably be annoyed to discover afterwards, so the dialog
 * says all of it with THIS project's numbers in it. The numbers come from
 * /api/triage/preflight, which is why the dialog is fetched rather than static.
 */

import { useCallback, useState } from 'react'
import { Loader2, ScanSearch } from 'lucide-react'
import { useAlertModal } from '@/components/ui'
import { useFeatureModelGate } from '@/components/shared/FeatureModelGate'
import { featureModelMessage, readFeatureModelCode } from '@/lib/llmFeatures'
import { readApiError, toApiError } from '@/lib/apiError'
import { useRefusal } from '@/hooks/useRefusal'
import { useI18n } from '@/i18n/I18nProvider'
import { messages, type MessageKey } from '@/i18n/messages'
import { runOrigin, type LiveTriageRun } from './TriageRunBanner'
import styles from './TriageRunButton.module.css'

export interface TriagePreflight {
  projectName: string
  model: string
  hasModelKey: boolean
  inScope: number
  newSinceLastRun: number
  openFindings: number
  /** The project's review budget, clamped as the run clamps it. */
  reviewBudget: number
  /** Reviews whose evidence has not changed; the run keeps them unpaid. */
  reviewsKept?: number
  /** How many of those an external agent wrote over MCP. */
  externalReviews?: number
  estimatedAiCalls: number
  estimatedReviewed: number
  pendingRemediations: number
  inProgressRemediations: number
  lastRun: { id: string; finishedAt: string | null; model: string } | null
  liveRun: (Partial<LiveTriageRun> & { id: string; startedAt: string }) | null
  blockedReason: string | null
  /** Why the finding counts could not be read; the zeros then mean "unknown". */
  countsUnavailable?: string | null
  defaultRepo: string
}

interface TriageRunButtonProps {
  projectId: string | null
  /** Called once the operator has confirmed. */
  onConfirm: () => void
  /** A run is already in flight (this tab's, or one we re-attached to). */
  running?: boolean
  /**
   * Has this project been triaged before? Decides "Re-triage" vs "Start
   * Triage" on FIRST paint. The preflight call answers this authoritatively,
   * but it is far too heavy to fire on mount (a Neo4j round trip plus the
   * liveness checks), so each page passes the answer it already holds and the
   * preflight response corrects it from the first click onwards.
   */
  hasPreviousRun?: boolean
  disabled?: boolean
  /** Layout only. Colour belongs to the component: see the CSS module. */
  className?: string
}

/** "N reviews still valid will be kept, M of them by an external agent." */
type Translator = (key: MessageKey) => string
const englishT: Translator = key => messages.en[key]
function formatMessage(t: Translator, key: MessageKey, values: Record<string, string | number> = {}) {
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), t(key))
}

export function reviewsKeptLine(pre: Pick<TriagePreflight, 'reviewsKept' | 'externalReviews'>, t: Translator = englishT): string | null {
  const kept = pre.reviewsKept ?? 0
  if (kept <= 0) return null
  const external = pre.externalReviews ?? 0
  return external > 0
    ? formatMessage(t, 'triage.run.reviewsKeptExternal', { kept, external })
    : formatMessage(t, 'triage.run.reviewsKept', { kept })
}

function formatDate(iso: string | null | undefined, t: Translator): string {
  if (!iso) return t('triage.run.never')
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? t('triage.run.never')
    : date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
}

export function buildDialog(pre: TriagePreflight, t: Translator = englishT) {
  const isFirstRun = !pre.lastRun
  const kept = reviewsKeptLine(pre, t)
  const countsKnown = !pre.countsUnavailable
  return (
    <div className={styles.dialog}>
      <p>{t('triage.run.summary')}</p>

      {!countsKnown && (
        <p className={styles.muted} role="status">
          {formatMessage(t, 'triage.run.countsUnavailable', { reason: pre.countsUnavailable ?? '' })}
        </p>
      )}

      {isFirstRun && <p className={styles.muted}>{t('triage.run.firstRun')}</p>}

      <div className={styles.dialogHeading}>{t('triage.run.whatItDoes')}</div>
      <ol>
        <li>
          <strong>{t('triage.run.scoreTitle')}</strong> {formatMessage(t, 'triage.run.scoreDescription', {
            count: countsKnown ? pre.inScope : t('triage.run.countUnavailable'),
            newCount: countsKnown && pre.newSinceLastRun > 0 ? `, ${pre.newSinceLastRun} ${t('triage.run.newSinceLastRun')}` : '',
          })}
        </li>
        <li>
          <strong>{t('triage.run.groupTitle')}</strong> {t('triage.run.groupDescription')}
        </li>
        <li>
          {pre.reviewBudget === 0 ? (
            <>
              <strong>{t('triage.run.aiReviewTitle')}</strong> {t('triage.run.aiReviewOff')}
            </>
          ) : pre.hasModelKey ? (
            <>
              <strong>{t('triage.run.aiReviewTitle')}</strong> {formatMessage(t, 'triage.run.aiReviewConfigured', {
                model: pre.model || t('triage.run.configuredModel'),
                budget: pre.reviewBudget,
              })}
            </>
          ) : (
            <>
              <strong>{t('triage.run.aiReviewTitle')}</strong> {t('triage.run.aiReviewNoKey')}
            </>
          )}
        </li>
        <li>
          <strong>{t('triage.run.fixItemsTitle')}</strong> {t('triage.run.fixItemsDescription')}
        </li>
      </ol>

      {kept && <p>{kept}</p>}

      <p>
        <strong>{t('triage.run.priorityBoardTitle')}</strong> {t('triage.run.priorityBoardDescription')}
      </p>
      <p>
        <strong>{t('triage.run.cypherFixTitle')}</strong> {formatMessage(t, 'triage.run.cypherFixDescription', {
          pending: pre.pendingRemediations,
          inProgress: pre.inProgressRemediations,
        })}
      </p>
      <p>
        <strong>{t('triage.run.ownDecisionsTitle')}</strong> {t('triage.run.ownDecisionsDescription')}
      </p>

      <p className={styles.muted}>
        {t('triage.run.whileRunning')}
      </p>

      {pre.hasModelKey && countsKnown && (
        <p className={styles.muted}>
          {formatMessage(t, 'triage.run.estimatedCalls', { count: pre.estimatedAiCalls })}
        </p>
      )}

      {pre.lastRun && (
        <p className={styles.muted}>
          {t('triage.run.lastTriaged')} {formatDate(pre.lastRun.finishedAt, t)}
          {pre.lastRun.model ? ` ${t('triage.run.withModel')} ${pre.lastRun.model}` : ''}.
        </p>
      )}
    </div>
  )
}

export function TriageRunButton({
  projectId,
  onConfirm,
  running = false,
  hasPreviousRun = false,
  disabled = false,
  className,
}: TriageRunButtonProps) {
  const { confirm, alertError } = useAlertModal()
  const { t } = useI18n()
  const { ensureFeatureModel } = useFeatureModelGate()
  const [checking, setChecking] = useState(false)
  // null = nothing authoritative yet, so fall back to the caller's hint.
  const [lastRunSeen, setLastRunSeen] = useState<boolean | null>(null)
  // The run route asks triage:run on the project; a read share cannot start one (step 4.11).
  const refusal = useRefusal('triage:run', projectId)?.text ?? null

  const start = useCallback(async () => {
    if (!projectId) return
    setChecking(true)
    try {
      const preflight = () => fetch(
        `/api/triage/preflight?projectId=${encodeURIComponent(projectId)}`
      )
      let res = await preflight()
      // A review budget above 0 needs the owner's "Triage review" model. The
      // gate asks for it, then the preflight runs again so the dialog names
      // the model that will actually review.
      if (!res.ok && readFeatureModelCode(await res.clone().json().catch(() => null)) === 'model_required') {
        if (!(await ensureFeatureModel('triage', { force: true }))) return
        res = await preflight()
      }
      if (!res.ok) {
        const err = await readApiError(res, 'The project could not be checked.')
        const code = readFeatureModelCode(err.body)
        throw code ? new Error(featureModelMessage(code)) : err
      }
      const pre: TriagePreflight = await res.json()
      setLastRunSeen(Boolean(pre.lastRun))

      if (pre.blockedReason) {
        // A run nobody on this screen started is a mystery unless it says who did.
        const origin = runOrigin(pre.liveRun ? { trigger: pre.liveRun.trigger ?? 'app',
          tokenPrefix: pre.liveRun.tokenPrefix ?? null } : null)
        await alertError(
          origin ? `${pre.blockedReason} ${origin}.` : pre.blockedReason,
          t('triage.run.blockedTitle'))
        return
      }

      const ok = await confirm(
        buildDialog(pre, t),
        formatMessage(t, 'triage.run.confirmTitle', { project: pre.projectName }),
        {
          confirmLabel: pre.lastRun ? t('triage.run.reTriage') : t('triage.run.startTriage'),
          // This dialog is a briefing, not a yes/no: headings, a numbered
          // list and a cost estimate. At the default alert width it reflowed
          // into a column barely wide enough for a few words per line.
          size: 'large',
        }
      )
      if (ok) onConfirm()
    } catch (e) {
      // A TypeError is fetch getting no answer; its "Failed to fetch" says nothing.
      await alertError(
        e instanceof Error && !(e instanceof TypeError)
          ? e.message : toApiError(e, t('triage.run.checkFailed')).message,
        t('triage.run.title')
      )
    } finally {
      setChecking(false)
    }
  }, [projectId, confirm, alertError, onConfirm, ensureFeatureModel])

  const busy = checking || running
  const previouslyRun = lastRunSeen ?? hasPreviousRun
  const label = running
    ? t('triage.run.running')
    : previouslyRun
      ? t('triage.run.reTriage')
      : t('triage.run.startTriage')

  return (
    <button
      type="button"
      className={`${styles.button} ${className ?? ''}`}
      onClick={() => void start()}
      disabled={busy || disabled || !projectId || !!refusal}
      title={refusal ?? t('triage.run.buttonTitle')}
    >
      {busy ? (
        <Loader2 className={styles.spin} size={14} />
      ) : (
        <ScanSearch size={14} />
      )}
      {label}
    </button>
  )
}

export default TriageRunButton
