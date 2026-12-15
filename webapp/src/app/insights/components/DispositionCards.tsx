'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { ArrowRight, CircleDashed, EyeOff, Info, ShieldCheck } from 'lucide-react'
import type { InsightsSummary } from '@/lib/insights/types'
import type { Disposition } from '@/lib/triage/disposition'
import { fmt, TierChip } from '../ui/primitives'
import { cx } from '../ui/cx'

const CARDS: { key: Disposition; label: string; icon: typeof ShieldCheck; meaning: string }[] = [
  { key: 'reportable', label: 'Reportable', icon: ShieldCheck, meaning: 'Proven, or confirmed by a person' },
  { key: 'candidate', label: 'Candidates', icon: CircleDashed, meaning: 'Might be real · verify before reporting' },
  { key: 'info', label: 'Info', icon: Info, meaning: 'No impact, even if real' },
  { key: 'excluded', label: 'Excluded', icon: EyeOff, meaning: 'A person called it false, or it was resolved' },
]

/** The four disposition cards of the counted set; a card opens the worklist on its disposition. */
export function DispositionCards({ s, onOpen }: { s: InsightsSummary; onOpen: (d: Disposition) => void }) {
  const { t } = useI18n()
  const d = s.disposition
  const foot = (key: Disposition) => {
    if (key === 'reportable') {
      const tiers = (['T1', 'T2', 'T3'] as const).filter(t => (s.reportableTiers?.[t] ?? 0) > 0)
      return d?.reportable && tiers.length ? tiers.map(t => <TierChip key={t} tier={t} sm />) : <span>{t('insights.noneProven')}</span>
    }
    if (key === 'candidate') {
      const top = s.blockers?.[0]
      return <span>{top ? <>{t('insights.topGapShort').replace('{blocker}', top.blocker).replace('{count}', fmt(top.count))}</> : '—'}</span>
    }
    if (key === 'info') {
      const n = s.infoSplit?.publicKeys
      return <span>{n == null ? t('insights.publicKeysUnknown') : t('insights.publicKeysByDesign').replace('{count}', fmt(n))}</span>
    }
    const j = s.judged
    return <span>{j ? `${fmt(j.personFalsePositive)} ${t('insights.falsePositivePerson')} · ${j.personDuplicate ? `${fmt(j.personDuplicate)} ${t('insights.sameAsAnother')} · ` : ''}${fmt(j.resolved)} ${t('insights.resolved')}` : t('insights.breakdownUnknown')}</span>
  }
  return (
    <div className={cx('dcards')}>
      {CARDS.map(c => (
        <button key={c.key} type="button" className={cx('dcard', c.key)} onClick={() => onOpen(c.key)}
          aria-label={`${t(`insights.${c.key === 'reportable' ? 'reportable' : c.key === 'candidate' ? 'candidates' : c.key === 'info' ? 'info' : 'excluded'}`)}: ${d ? fmt(d[c.key]) : 'unknown'}. ${t('insights.openWorklist')}`}>
          <div className={cx('dcard-top')}><span className={cx('dcard-label')}>{t(`insights.${c.key === 'reportable' ? 'reportable' : c.key === 'candidate' ? 'candidates' : c.key === 'info' ? 'info' : 'excluded'}`)}</span><span className={cx('dcard-icon')}><c.icon size={14} /></span></div>
          <div className={cx('dcard-value')}>{d ? fmt(d[c.key]) : '—'}</div>
          <div className={cx('dcard-meaning')}>{t(c.key === 'reportable' ? 'insights.provenByPerson' : c.key === 'candidate' ? 'insights.mightBeReal' : c.key === 'info' ? 'insights.noImpact' : 'insights.excludedMeaning')}</div>
          {c.key === 'reportable' && (s.agentFindings?.reportable ?? 0) > 0 && (
            <div className={cx('dcard-meaning')} data-testid="reportable-by-agent">
              {fmt(s.agentFindings!.reportable)} {t('insights.foundByAgent')}
            </div>
          )}
          <div className={cx('dcard-foot')}>{foot(c.key)}<ArrowRight size={13} className={cx('arrow')} /></div>
        </button>
      ))}
    </div>
  )
}

/** "N counted · not counted: …": the reconciliation the worklist footer repeats. */
export function ScopeNote({ s }: { s: InsightsSummary }) {
  const { t } = useI18n()
  return (
    <div className={cx('scope-note')}>
      <span>{t('insights.countedScope').replace('{count}', fmt(s.total))}</span>
      <span>·</span>
      <span>
        {t('insights.notCountedScope').replace('{leads}', fmt(s.leadsPending)).replace('{stale}', fmt(s.stale)).replace('{muted}', fmt(s.muted))}
      </span>
    </div>
  )
}
