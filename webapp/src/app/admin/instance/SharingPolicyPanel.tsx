'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useToast } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import type { SharingPolicy } from '@/lib/authz/sharingPolicy'
import type { InstanceSettingsView } from './instanceView'
import { putInstanceSettings } from './instanceSettingsClient'
import { CheckField, FieldRow, Panel, RootOnlyNote, Rows } from './Panel'
import styles from './instance.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * Root's instance sharing policy (step 4.2, SH-21 UI). The instance settings carry it only to
 * administrators and only with RBAC_SHARING_ENABLED on, so with the switch off this panel is never
 * shown (the page asks `sharingPolicyOf` first). The confirmed Root changes it with its password;
 * the Save sends only the settings that changed, as `sharingPolicy: {...}`.
 *
 * The bound is lib/authz/sharingPolicy.ts DEFAULT_EXPIRY_DAYS_BOUNDS; that module reads the
 * database, so only its types come here (instanceView.test.ts pins the copy).
 */
export const EXPIRY_DAYS_BOUNDS = [1, 3650] as const

const BOOLEANS = ['enabled', 'membersMayGrantExploit', 'adminsSeeAllShares'] as const

/** The policy the settings carry, or null when they carry none (switch off, or not an administrator). */
export function sharingPolicyOf(settings: InstanceSettingsView | null): SharingPolicy | null {
  const raw = settings?.sharingPolicy
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Partial<SharingPolicy>
  return {
    enabled: p.enabled === true,
    maxLevel: p.maxLevel === 'read' ? 'read' : 'write',
    membersMayGrantExploit: p.membersMayGrantExploit === true,
    defaultExpiryDays: typeof p.defaultExpiryDays === 'number' ? p.defaultExpiryDays : null,
    adminsSeeAllShares: p.adminsSeeAllShares === true,
  }
}

interface Draft {
  enabled: boolean
  maxLevel: 'read' | 'write'
  membersMayGrantExploit: boolean
  defaultExpiryDays: string
  adminsSeeAllShares: boolean
}

const draftOf = (p: SharingPolicy): Draft => ({ ...p, defaultExpiryDays: p.defaultExpiryDays === null ? '' : String(p.defaultExpiryDays) })

function expiryProblem(text: string, message = 'Empty, or a whole number of days from {min} to {max}.'): string | null {
  const v = text.trim()
  if (!v) return null
  const [min, max] = EXPIRY_DAYS_BOUNDS
  const n = Number(v)
  return /^\d+$/.test(v) && n >= min && n <= max ? null : message.replace('{min}', String(min)).replace('{max}', String(max))
}

/** The settings that differ from the policy in force, typed as the route takes them. */
export function sharingPatch(current: SharingPolicy, draft: Draft): Partial<SharingPolicy> {
  const patch: Partial<SharingPolicy> = {}
  for (const k of BOOLEANS) if (draft[k] !== current[k]) patch[k] = draft[k]
  if (draft.maxLevel !== current.maxLevel) patch.maxLevel = draft.maxLevel
  const days = draft.defaultExpiryDays.trim() === '' ? null : Number(draft.defaultExpiryDays.trim())
  if (days !== current.defaultExpiryDays) patch.defaultExpiryDays = days
  return patch
}

const LABELS: Record<(typeof BOOLEANS)[number], { label: string; hint: string }> = {
  enabled: { label: 'admin.sharingEnabledLabel', hint: 'admin.sharingEnabledHint' },
  membersMayGrantExploit: { label: 'admin.membersMayGrantExploitLabel', hint: 'admin.membersMayGrantExploitHint' },
  adminsSeeAllShares: { label: 'admin.adminsSeeAllSharesLabel', hint: 'admin.adminsSeeAllSharesHint' },
}

export function SharingPolicyPanel({ settings, unconfirmedRoot, onSaved }: {
  settings: InstanceSettingsView
  unconfirmedRoot: boolean
  onSaved: (settings: InstanceSettingsView) => void
}) {
  const { t } = useI18n()
  const toast = useToast()
  const policy = useMemo(() => sharingPolicyOf(settings), [settings])
  const canEdit = settings.canManageSharingPolicy === true
  const saved = useMemo(() => (policy ? draftOf(policy) : null), [policy])
  const [draft, setDraft] = useState<Draft | null>(saved)
  const [confirming, setConfirming] = useState(false)
  // New settings (a save, a reload) start the draft again from what is in force.
  const [draftBase, setDraftBase] = useState(saved)
  if (draftBase !== saved) {
    setDraftBase(saved)
    setDraft(saved)
  }
  if (!policy || !draft || !saved) return null

  const lead = t('admin.sharingPolicyLead')
  if (!canEdit) {
    return (
      <Panel id="sharing" title={t('admin.sharingPolicy')} lead={lead}>
        <dl className={styles.readList}>
          {BOOLEANS.map((k) => (
            <div key={k} style={{ display: 'contents' }}><dt>{t(LABELS[k].label as never)}</dt><dd>{policy[k] ? t('admin.yes') : t('admin.no')}</dd></div>
          ))}
          <dt>{t('admin.highestShareLevel')}</dt><dd>{policy.maxLevel === 'read' ? t('admin.read') : t('admin.write')}</dd>
          <dt>{t('admin.defaultShareExpiry')}</dt><dd>{policy.defaultExpiryDays === null ? t('admin.none') : `${policy.defaultExpiryDays} ${t('admin.daysUnit')}`}</dd>
        </dl>
        <RootOnlyNote unconfirmedRoot={unconfirmedRoot} />
      </Panel>
    )
  }

  const problem = expiryProblem(draft.defaultExpiryDays, t('admin.sharingExpiryProblem'))
  const patch = sharingPatch(policy, draft)
  const dirty = Object.keys(patch).length > 0
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (dirty && !problem) setConfirming(true)
  }

  return (
    <Panel id="sharing" title={t('admin.sharingPolicy')} lead={lead}>
      <form onSubmit={submit} noValidate className={styles.page}>
        <Rows>
          {BOOLEANS.map((k) => (
            <CheckField
              key={k}
              id={`sharing-${k}`}
              label={t(LABELS[k].label as never)}
              hint={t(LABELS[k].hint as never)}
              checked={draft[k]}
              onChange={(checked) => setDraft((d) => (d ? { ...d, [k]: checked } : d))}
            />
          ))}
          <FieldRow id="sharing-maxLevel" label={t('admin.highestShareLevel')} hint={t('admin.highestShareLevelHint')}>
            <select
              id="sharing-maxLevel"
              className="select"
              value={draft.maxLevel}
              aria-describedby="sharing-maxLevel-hint"
              onChange={(e) => setDraft((d) => (d ? { ...d, maxLevel: e.target.value === 'read' ? 'read' : 'write' } : d))}
            >
              <option value="read">{t('admin.read')}</option>
              <option value="write">{t('admin.write')}</option>
            </select>
          </FieldRow>
          <FieldRow
            id="sharing-defaultExpiryDays"
            label={t('admin.defaultShareExpiryDays')}
            hint={t('admin.defaultShareExpiryHint')}
            error={problem}
          >
            <input
              id="sharing-defaultExpiryDays"
              className="textInput"
              inputMode="numeric"
              value={draft.defaultExpiryDays}
              placeholder={t('admin.none')}
              aria-invalid={problem ? true : undefined}
              aria-describedby="sharing-defaultExpiryDays-hint"
              onChange={(e) => setDraft((d) => (d ? { ...d, defaultExpiryDays: e.target.value } : d))}
            />
          </FieldRow>
        </Rows>
        <div className={styles.actions}>
          <button type="submit" className="primaryButton" disabled={!dirty || !!problem}>{t('admin.saveSharingPolicy')}</button>
          {dirty && <button type="button" className="secondaryButton" onClick={() => setDraft(saved)}>{t('admin.revert')}</button>}
          <span className={styles.hint}>{t('admin.savingNeedsPassword')}</span>
        </div>
      </form>
      <StepUpModal
        isOpen={confirming}
        title={t('admin.changeSharingPolicy')}
        message={t('admin.changeSharingPolicyConfirm')}
        confirmLabel={t('admin.saveSharingPolicy')}
        onConfirm={async (password) => {
          const answer = await putInstanceSettings({ sharingPolicy: patch, stepUpPassword: password }, t('admin.sharingPolicySaveFailed'))
          onSaved(answer)
          toast.success(t('admin.sharingPolicySaved'))
        }}
        onClose={() => setConfirming(false)}
      />
    </Panel>
  )
}
