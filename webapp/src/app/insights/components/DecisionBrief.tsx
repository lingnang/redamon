'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { ArrowRight } from 'lucide-react'
import type { InsightsSummary } from '@/lib/insights/types'
import { BLOCKER_NOT_TRIAGED } from '@/lib/triage/disposition'
import { TIER_NAME, TIERS } from '@/lib/insights/vocab'
import { fmt } from '../ui/primitives'
import { cx } from '../ui/cx'

/** "2 Act now, 1 Plan": the ranked reportable findings by tier, largest urgency first. */
function tierSplit(rt: InsightsSummary['reportableTiers']): string {
  if (!rt) return ''
  return TIERS.filter(t => rt[t] > 0).map(t => `${fmt(rt[t])} ${TIER_NAME[t]}`).join(', ')
}

/**
 * What is proven, what needs validation, and the next step. Never an all-clear:
 * zero reportable findings on a project nobody triaged means nobody looked.
 */
export function DecisionBrief({ s, sourceUnreachable }: { s: InsightsSummary; sourceUnreachable: boolean }) {
  const { t } = useI18n()
  const d = s.disposition
  if (!d) {
    return (
      <div className={cx('brief', 'calm')} role="region" aria-label={t('insights.decisionBrief')}>
        <h2>{t('insights.findingsUncounted')}</h2>
        <p>{t('insights.dispositionReadFailed')}</p>
      </div>
    )
  }
  if (!s.triaged) {
    return (
      <div className={cx('brief', 'calm')} role="region" aria-label="Decision brief">
        <h2>{t('insights.notTriaged')}</h2>
        <p>
          {t('insights.notTriagedNote').replace('{count}', fmt(s.total))} <b>{t('insights.zeroNotClear')}</b>
        </p>
        <details>
          <summary><ArrowRight size={12} />{t('insights.nextSteps')}</summary>
          <ol>
            <li>{t('insights.openPriorityStart')}</li>
            {sourceUnreachable && <li>{t('insights.collectionUnreadable')}</li>}
          </ol>
        </details>
      </div>
    )
  }
  const top = (s.blockers ?? []).find(b => b.blocker !== BLOCKER_NOT_TRIAGED)
  const rt = s.reportableTiers
  const notRanked = s.sections?.[1] ?? null
  return (
    <div className={cx('brief')} role="region" aria-label="Decision brief">
      <h2>{d.reportable ? t('insights.readyForReport').replace('{count}', fmt(d.reportable)) : t('insights.nothingProven')}</h2>
      <p>
        {d.reportable ? (
          <>{tierSplit(rt) ? <><b>{tierSplit(rt)}</b>: </> : null}each is proven by an exploit or a validator, or confirmed by a person. </>
        ) : null}
        <b>{t('insights.candidateNeedValidation').replace('{count}', fmt(d.candidate))}</b>
        {top ? <>; {t('insights.topGap').replace('{blocker}', top.blocker).replace('{count}', fmt(top.count))}</> : null}.
        {notRanked ? <> {fmt(notRanked)} findings were found since the last run, or never triaged, and are not ranked yet.</> : null}
        {s.judged?.aiFlagged ? <> {t('insights.aiFalsePositive').replace('{count}', fmt(s.judged.aiFlagged))}</> : null}
      </p>
      <details>
        <summary><ArrowRight size={12} />{t('insights.nextStepsClaims')}</summary>
        <ol>
          <li>{t('insights.reviewProof').replace('{count}', fmt(d.reportable))}</li>
          <li>{t('insights.closeTopGap').replace('{gap}', top?.blocker ?? 'none recorded')}</li>
          <li>{notRanked ? <>{t('insights.rerunTriage').replace('{count}', fmt(notRanked))}</> : t('insights.newScanMayAdd')}</li>
          {sourceUnreachable && <li>Collection status could not be read: check the recon orchestrator before trusting the inventory.</li>}
          <li>{t('insights.severityCaveat')}</li>
        </ol>
      </details>
    </div>
  )
}
