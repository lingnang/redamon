'use client'

import type { CSSProperties } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import Link from 'next/link'
import { ArrowRight, Bug, CircleDashed, Crosshair, ExternalLink, Info, Lock, ShieldCheck, Workflow } from 'lucide-react'
import type { ChartColors } from '@/app/insights/utils/chartTheme'
import type { InsightsSummary } from '@/lib/insights/types'
import { LABEL_SHORT, SECTION_NAMES, TIER_NAME, TIERS } from '@/lib/insights/vocab'
import { priorityBoardHref } from '@/app/graph/deepLinks'
import { Card, Legend, SegBar, activate, fmt, tierColor } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import { WorkTable } from '../findings/WorkTable'
import type { Target, WorkRow } from '../findings/rows'

export function ActNowTable({ rows, total, onOpen, onAll, proofKinds, boardState }: {
  rows: WorkRow[]; total: number | null; onOpen: (r: WorkRow) => void; onAll: () => void
  proofKinds?: Map<string, string>; boardState: 'ok' | 'loading' | 'forbidden' | 'error'
}) {
  const { t } = useI18n()
  return (
    <Card icon={ShieldCheck} title={t('insights.actOnFirst')} flush
      sub={t('insights.actOnFirstSub')}
      actions={<button type="button" className={cx('link')} onClick={onAll}>{t('insights.allCountedFindings').replace('{count}', fmt(total))} <ArrowRight size={12} /></button>}>
      {boardState === 'forbidden' ? <BoardAccessNotice />
        : boardState === 'loading' ? <div className={cx('loading')}>{t('insights.readingPriorityBoard')}</div>
          : boardState === 'error' ? <div className={cx('err')}>{t('insights.priorityRowsUnreadable')}</div>
            : rows.length ? <WorkTable rows={rows} onOpen={onOpen} proofKinds={proofKinds} />
              : <div className={cx('empty')}><ShieldCheck size={22} /><b>{t('insights.nothingRanked')}</b>{t('insights.runTriageRank')}</div>}
    </Card>
  )
}

/** Shown in place of board data to a member who holds graph:read but not triage:read. */
export function BoardAccessNotice() {
  const { t } = useI18n()
  return (
    <div className={cx('notice')} role="note">
      <Lock size={14} />
      <span><b>{t('insights.worklistNeedsAccess')}</b> {t('insights.projectAccessBoardRows')}</span>
    </div>
  )
}

export function HighSignalTargets({ targets, c, onHost }: { targets: Target[]; c: ChartColors; onHost: (host: string) => void }) {
  const { t } = useI18n()
  return (
    <Card icon={Crosshair} title={t('insights.highSignalTargets')} flush
      sub={t('insights.highSignalTargetsSub')}
      actions={<span className={cx('count-pill')}>{targets.length} {t('insights.hosts')}</span>}>
      {targets.length ? (
        <div className={cx('targets')}>
          {targets.map(target => (
            <div key={target.host} className={cx('target')} role="button" tabIndex={0}
              style={{ '--c': target.T1 ? c['chart-tier-1'] : c['chart-tier-2'] } as CSSProperties}
              onClick={() => onHost(target.host)} onKeyDown={activate(() => onHost(target.host))} aria-label={`${target.host}: open its findings`}>
              <div className={cx('target-host')}><span>{target.host}</span><ArrowRight size={13} /></div>
              <div className={cx('target-meta')}>
                {target.reportable > 0 && <span className={cx('chip', 'reportable', 'sm')}>{target.reportable} {t('insights.reportable').toLowerCase()}</span>}
                {target.T1 > 0 && <span className={cx('chip', 'T1', 'sm')}>{target.T1} T1</span>}
                {target.T2 > 0 && <span className={cx('chip', 'T2', 'sm')}>{target.T2} T2</span>}
                <span className={cx('chip', 'ghost', 'sm')}>{target.labels.map(l => LABEL_SHORT[l] ?? l).join(' · ')}</span>
              </div>
              <div className={cx('target-top')}>{target.top.f.name || target.top.f.id}</div>
            </div>
          ))}
        </div>
      ) : <div className={cx('empty')}>{t('insights.noHighSignalTarget')}</div>}
    </Card>
  )
}

export function BoardStatus({ s, c, projectId }: { s: InsightsSummary; c: ChartColors; projectId: string }) {
  const { t } = useI18n()
  const sections = s.sections ?? [0, 0, 0, 0]
  const parts = SECTION_NAMES.map((label, i) => ({ label, value: sections[i], color: c[`chart-cat-${i + 1}` as keyof ChartColors] }))
  const tiers = s.tiers
  const tierMax = Math.max(1, ...TIERS.map(t => tiers?.[t] ?? 0))
  const notHere = (s.leadsPending ?? 0) + (s.stale ?? 0)
  const sub = s.run ? t('insights.runScoreModel').replace('{id}', String(s.run.id)).replace('{version}', s.run.scoreModelVersion || 'unknown')
    : s.triaged ? t('insights.triagedNoRunRecord') : t('insights.noTriageRunPublished')
  return (
    <Card icon={Workflow} title={t('insights.priorityBoardStatus')} sub={sub} flush
      foot={<>
        <span>{t('insights.finalValues')} · {t('insights.rules')} {fmt(s.decidedBy?.rules)} · {t('insights.review')} {fmt(s.decidedBy?.review)} · {t('insights.person')} {fmt(s.decidedBy?.person)}</span>
        <span className={cx('grow')} />
        <Link className={cx('link')} href={priorityBoardHref(projectId)}>{t('common.open')} <ExternalLink size={11} /></Link>
      </>}>
      <div style={{ padding: '12px 16px 4px' }}>
        <div className={cx('muted')} style={{ fontSize: 11, marginBottom: 6 }}>
          {t('insights.countedBySection').replace('{count}', fmt(s.total)).replace('{other}', fmt(notHere))}
        </div>
        <SegBar parts={parts} tall />
        <div style={{ marginTop: 8 }}><Legend items={parts} /></div>
      </div>
      <div style={{ padding: '10px 16px 12px' }}>
        <div className={cx('muted')} style={{ fontSize: 11, marginBottom: 6 }}>{t('insights.rankedByTier')}</div>
        {TIERS.map(t => (
          <div key={t} style={{ display: 'grid', gridTemplateColumns: '96px 1fr 32px', gap: 10, alignItems: 'center', padding: '3px 0', fontSize: 12 }}>
            <span className={cx('muted')}>{t} · {TIER_NAME[t]}</span>
            <span style={{ height: 6, borderRadius: 99, background: 'var(--bg-tertiary)', overflow: 'hidden' }}>
              <span style={{ display: 'block', height: '100%', width: `${((tiers?.[t] ?? 0) / tierMax) * 100}%`, background: tierColor(c, t), borderRadius: 99 }} />
            </span>
            <span className={cx('num')} style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(tiers?.[t])}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

export function BlockersCard({ blockers, onBlocker }: { blockers: InsightsSummary['blockers']; onBlocker: (b: string) => void }) {
  const { t } = useI18n()
  return (
    <Card icon={CircleDashed} title={t('insights.validationBlockers')} flush
      sub={t('insights.validationBlockersSub')}
      foot={<span>{t('insights.aiReviewDoesNotExclude')}</span>}>
      {blockers === null ? <div className={cx('note')}><Info size={13} />{t('insights.blockersUnreadable')}</div>
        : blockers.length ? blockers.slice(0, 6).map(b => (
          <div className={cx('kv', 'click')} key={b.blocker} role="button" tabIndex={0}
            onClick={() => onBlocker(b.blocker)} onKeyDown={activate(() => onBlocker(b.blocker))}>
            <span className={cx('k')}>{b.blocker}</span><span className={cx('v')}>{fmt(b.count)}</span><ArrowRight size={12} className={cx('go')} />
          </div>
        )) : <div className={cx('note')}><Info size={13} />{t('insights.noCandidateWaiting')}</div>}
    </Card>
  )
}

export function CveSignalsCard({ s, onOpen }: { s: InsightsSummary; onOpen: () => void }) {
  const { t } = useI18n()
  const v = s.cveSignals
  const rows: [string, number | null | undefined, boolean?][] = [
    [t('insights.proofOnTarget'), v?.evidence, true],
    [t('insights.kevOnObservedTech'), v?.kev],
    ['EPSS ≥ 0.5', v?.epss50],
    [t('insights.scannerHitOrProven'), v?.corroborated],
    [t('insights.associationOnly'), v?.associationOnly],
  ]
  return (
    <Card icon={Bug} title={t('insights.cvesExploitEvidence')} sub={t('insights.cveSignalsSub')} flush
      foot={<span>{t('insights.cveLeadNotVulnerability')}</span>}>
      {rows.map(([k, n, proof]) => (
        <div className={cx('kv', 'click')} key={k} role="button" tabIndex={0} onClick={onOpen} onKeyDown={activate(onOpen)}>
          <span className={cx('k')}>{k}</span>
          <span className={cx('v', proof && 'proof-ink')}>{v ? fmt(n) : t('cve.unknown')}</span>
          <ArrowRight size={12} className={cx('go')} />
        </div>
      ))}
    </Card>
  )
}
