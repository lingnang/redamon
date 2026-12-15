'use client'

import { Fragment, type ReactNode } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ArrowUpRight } from 'lucide-react'
import { sourceLabel } from '@/lib/insights/vocab'
import { DispChip, LabelTag, Signals, TierChip, activate } from '../../ui/primitives'
import { cx } from '../../ui/cx'
import { dispositionLine, type WorkRow } from './rows'

export function WorkRowView({ r, onOpen, proofKind, showDisp = true }: {
  r: WorkRow; onOpen: (r: WorkRow) => void; proofKind?: string | null; showDisp?: boolean
}) {
  const { t } = useI18n()
  const f = r.f
  const open = () => onOpen(r)
  return (
    <tr className={cx('click')} tabIndex={0} onClick={open} onKeyDown={activate(open)} aria-label={`${f.name || f.id}: ${t('insights.openEvidence')}`}
      data-finding={f.id}>
      <td style={{ maxWidth: 420 }}>
        <div className={cx('t1')}>{f.name || f.id}{r.lead && <span className={cx('chip', 'infoc', 'sm', 'lead-chip')}>{t('insights.leadForAgentNotCounted')}</span>}</div>
        <div className={cx('t2')}>{f.location || f.host || ''}</div>
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        {r.section === 1 ? <span className={cx('faint')}>{t('insights.chartNotRanked')}</span>
          : r.section >= 2 ? <span className={cx('faint')}>{r.section === 3 ? t('insights.resolved') : t('insights.falsePositive')}</span>
            : <>{r.score !== null && <span className={cx('score')}>{r.score.toFixed(1)}</span>}{r.tier && <TierChip tier={r.tier} sm />}</>}
      </td>
      {showDisp && (
        <td style={{ whiteSpace: 'nowrap' }}>
          <DispChip d={r.disposition} />
          <span className={cx('sub')}>{dispositionLine(r, proofKind, t)}</span>
        </td>
      )}
      <td><LabelTag label={f.label} /><span className={cx('sub')}>{f.source === 'agent' ? t('insights.foundByAgent') : sourceLabel(f.source)}</span></td>
      <td><Signals list={f.triage_signals} max={2} /></td>
      <td className={cx('r')}>
        <button type="button" className={cx('open-btn')} tabIndex={-1} aria-hidden="true"
          onClick={e => { e.stopPropagation(); open() }}><ArrowUpRight size={13} /></button>
      </td>
    </tr>
  )
}

export function WorkTable({ rows, onOpen, proofKinds, sectionHeads = false, sectionCounts, empty }: {
  rows: WorkRow[]; onOpen: (r: WorkRow) => void; proofKinds?: Map<string, string>; sectionHeads?: boolean
  /** Rows per section across every page; the page's own rows when absent. */
  sectionCounts?: Map<number, number>
  empty?: ReactNode
}) {
  const { t } = useI18n()
  const counts = sectionCounts ?? new Map<number, number>()
  if (!sectionCounts) for (const r of rows) counts.set(r.section, (counts.get(r.section) ?? 0) + 1)
  const heads = rows.map((r, i) => sectionHeads && (i === 0 || rows[i - 1].section !== r.section))
  return (
    <div className={cx('tbl-wrap')}>
      <table className={cx('tbl')}>
        <thead>
          <tr>
            <th scope="col">{t('insights.findingAffectedAsset')}</th><th scope="col">{t('insights.scoreTier')}</th><th scope="col">{t('insights.disposition')}</th>
            <th scope="col">{t('insights.type')}</th><th scope="col">{t('insights.signals')}</th><th aria-label={t('insights.openEvidence')} />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const head = heads[i]
            return (
              <Fragment key={r.key}>
                {head && (
                  <tr className={cx('section-row')}><td colSpan={6}>{([t('insights.sectionRanked'), t('insights.sectionNotTriaged'), t('insights.sectionLikelyFalsePositive'), t('insights.sectionResolved')][r.section] ?? t('insights.sectionOther'))} · {counts.get(r.section)}</td></tr>
                )}
                <WorkRowView r={r} onOpen={onOpen} proofKind={proofKinds?.get(r.f.id)} />
              </Fragment>
            )
          })}
          {!rows.length && empty && <tr><td colSpan={6}>{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
