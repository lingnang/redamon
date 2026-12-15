'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useToast } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import type { InstanceSettingsView } from './instanceView'
import { putInstanceSettings } from './instanceSettingsClient'
import { FieldRow, Panel, RootOnlyNote, Rows, ValueRow } from './Panel'
import styles from './instance.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/** lib/authz/auditRetention.ts AUDIT_RETENTION_MAX_DAYS; that module reads the database (instanceView.test.ts pins the copy). */
export const RETENTION_MAX_DAYS = 36_500

export interface RetentionView {
  /** The retention in force; null keeps every row. */
  days: number | null
  pending: { days: number | null; requestedAt: string; effectiveAt: string } | null
  minDays: number
  delayDays: number
}

/** The retention the settings carry, or null (switch off, or not an administrator). */
export function retentionOf(settings: InstanceSettingsView | null): RetentionView | null {
  const raw = settings?.auditRetention as Partial<RetentionView> | undefined
  if (!raw || typeof raw !== 'object' || typeof raw.minDays !== 'number' || typeof raw.delayDays !== 'number') return null
  return {
    days: typeof raw.days === 'number' ? raw.days : null,
    pending: raw.pending && typeof raw.pending === 'object' ? raw.pending : null,
    minDays: raw.minDays,
    delayDays: raw.delayDays,
  }
}

export const keptText = (days: number | null) => (days === null ? 'Kept forever' : `Deleted after ${days} days`)
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })

/** The draft's problem, or null: whole days from the floor to the bound. */
export function retentionProblem(text: string, minDays: number, message = 'A whole number of days from {min} (the shortest retention allowed) to {max}.'): string | null {
  const v = text.trim()
  const n = Number(v)
  return /^\d+$/.test(v) && n >= minDays && n <= RETENTION_MAX_DAYS
    ? null
    : message.replace('{min}', String(minDays)).replace('{max}', String(RETENTION_MAX_DAYS))
}

/**
 * How long the audit log keeps its rows (step 6.6, AU-04, OQ-40): every administrator reads it, the
 * confirmed Root changes it with its password. A change never applies at once: it waits its delay (7
 * days), shown with its date, and Root may cancel it meanwhile (by asking for the value in force). The
 * marker rows the code reads back and the act-as and Fireteam tables are always kept.
 */
export function AuditRetentionPanel({ settings, unconfirmedRoot, onSaved }: {
  settings: InstanceSettingsView
  unconfirmedRoot: boolean
  onSaved: (settings: InstanceSettingsView) => void
}) {
  const { t } = useI18n()
  const toast = useToast()
  const kept = (days: number | null) => days === null ? t('admin.keptForever') : t('admin.deletedAfterDays').replace('{days}', String(days))
  const retention = useMemo(() => retentionOf(settings), [settings])
  const canEdit = settings.canManageAuditRetention === true
  const [forever, setForever] = useState(retention?.days === null)
  const [daysText, setDaysText] = useState(retention?.days === null ? '' : String(retention?.days ?? ''))
  const [asking, setAsking] = useState<null | { days: number | null; cancel: boolean }>(null)
  // New settings (a save, a reload) start the draft again from what is in force.
  const [draftBase, setDraftBase] = useState(retention)
  if (draftBase !== retention) {
    setDraftBase(retention)
    setForever(retention?.days === null)
    setDaysText(retention?.days == null ? '' : String(retention.days))
  }
  if (!retention) return null

  const lead = t('admin.auditRetentionLead').replace('{delay}', String(retention.delayDays))
  const pending = retention.pending && (
    <div className={styles.callout}>
      <span role="status">
        {t('admin.auditRetentionWaiting').replace('{retention}', kept(retention.pending.days).toLowerCase()).replace('{effective}', day(retention.pending.effectiveAt)).replace('{requested}', day(retention.pending.requestedAt))}
      </span>
      {canEdit && (
        <button type="button" className="secondaryButton" onClick={() => setAsking({ days: retention.days, cancel: true })}>
          {t('admin.cancelWaitingChange')}
        </button>
      )}
    </div>
  )

  if (!canEdit) {
    return (
      <Panel id="retention" title={t('admin.auditRetention')} lead={lead}>
        <dl className={styles.readList}>
          <dt >{t('admin.auditRows')}</dt><dd>{kept(retention.days)}</dd>
        </dl>
        {pending}
        <RootOnlyNote unconfirmedRoot={unconfirmedRoot} />
      </Panel>
    )
  }

  const problem = forever ? null : retentionProblem(daysText, retention.minDays, t('admin.auditRetentionDaysProblem'))
  const asked = forever ? null : Number(daysText.trim())
  const target = retention.pending ? retention.pending.days : retention.days
  const dirty = !problem && asked !== target
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (dirty) setAsking({ days: asked, cancel: false })
  }

  return (
    <Panel id="retention" title={t('admin.auditRetention')} lead={lead}>
      {pending}
      <form onSubmit={submit} noValidate className={styles.page}>
        <Rows>
          <ValueRow label={t('admin.inForceNow')}>{kept(retention.days)}</ValueRow>
          <ValueRow label={t('admin.keepAuditRows')} labelId="retention-mode-label" hint={t('admin.nextChangeAsksFor')}>
            <fieldset className={styles.choice} aria-labelledby="retention-mode-label">
              <label className={styles.choiceOption}>
                <input type="radio" className="radio" name="retention-mode" checked={forever} onChange={() => setForever(true)} /> {t('admin.forever')}
              </label>
              <label className={styles.choiceOption}>
                <input type="radio" className="radio" name="retention-mode" checked={!forever} onChange={() => setForever(false)} /> {t('admin.forNumberOfDays')}
              </label>
            </fieldset>
          </ValueRow>
          {!forever && (
            <FieldRow
              id="retention-days"
              label={t('admin.daysToKeepAuditRows')}
              hint={t('admin.auditRetentionDaysHint').replace('{min}', String(retention.minDays))}
              error={problem}
            >
              <input
                id="retention-days"
                className="textInput"
                inputMode="numeric"
                value={daysText}
                aria-invalid={problem ? true : undefined}
                aria-describedby="retention-days-hint"
                onChange={(e) => setDaysText(e.target.value)}
              />
            </FieldRow>
          )}
        </Rows>
        <div className={styles.actions}>
          <button type="submit" className="primaryButton" disabled={!dirty}>{t('admin.askForRetention')}</button>
          <span className={styles.hint}>{t('admin.askRetentionPasswordHint').replace('{delay}', String(retention.delayDays))}</span>
        </div>
      </form>
      <StepUpModal
        isOpen={asking !== null}
        title={asking?.cancel ? t('admin.cancelWaitingChange') : t('admin.changeAuditRetention')}
        message={asking?.cancel
          ? t('admin.retentionStaysConfirm').replace('{retention}', kept(retention.days).toLowerCase())
          : t('admin.retentionChangeConfirm').replace('{retention}', kept(asking?.days ?? null).toLowerCase()).replace('{delay}', String(retention.delayDays))}
        confirmLabel={asking?.cancel ? t('admin.cancelTheChange') : t('admin.askForRetention')}
        onConfirm={async (password) => {
          const answer = await putInstanceSettings({ auditRetentionDays: asking!.days, stepUpPassword: password }, t('admin.auditRetentionSaveFailed'))
          onSaved(answer)
          toast.success(asking!.cancel ? t('admin.waitingRetentionCancelled') : t('admin.newRetentionApplies').replace('{delay}', String(retention.delayDays)))
        }}
        onClose={() => setAsking(null)}
      />
    </Panel>
  )
}
