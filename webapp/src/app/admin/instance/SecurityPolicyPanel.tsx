'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useToast } from '@/components/ui'
import { StepUpModal } from '@/components/auth/StepUpModal'
import {
  SECURITY_POLICY_GROUPS, baseUrlOf, policyDraftErrors, policyDraftOf, policyPatch,
  type InstanceSettingsView, type PolicyDraft,
} from './instanceView'
import { putInstanceSettings } from './instanceSettingsClient'
import { CheckField, FieldRow, Panel, RootOnlyNote, Rows } from './Panel'
import styles from './instance.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface Props {
  settings: InstanceSettingsView
  unconfirmedRoot: boolean
  onSaved: (settings: InstanceSettingsView) => void
}

/**
 * The instance security policy (step 2.6's fields): every administrator reads it, the confirmed
 * Root changes it with its password. The Save sends only the fields that changed.
 */
export function SecurityPolicyPanel({ settings, unconfirmedRoot, onSaved }: Props) {
  const { t } = useI18n()
  const toast = useToast()
  const canEdit = settings.canManageSecurityPolicy === true
  const saved = useMemo(() => policyDraftOf(settings.securityPolicy), [settings.securityPolicy])
  const [draft, setDraft] = useState<PolicyDraft>(saved)
  const [confirming, setConfirming] = useState(false)
  // New settings (a save, a reload) start the draft again from what is in force.
  const [draftBase, setDraftBase] = useState(saved)
  if (draftBase !== saved) {
    setDraftBase(saved)
    setDraft(saved)
  }

  const errors = policyDraftErrors(draft)
  const patch = policyPatch(saved, draft)
  const dirty = Object.keys(patch).length > 0
  const invalid = Object.keys(errors).length > 0

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (dirty && !invalid) setConfirming(true)
  }

  const lead = t('admin.securityPolicyLead')
  if (!canEdit) {
    return (
      <Panel id="security" title={t('admin.securityPolicy')} lead={lead}>
        {SECURITY_POLICY_GROUPS.map((g) => (
          <div key={g.title} className={styles.group}>
            <h3 className={styles.groupTitle}>{({ Passwords: t('admin.securityGroupPasswords'), 'Sessions and links': t('admin.securityGroupSessions'), 'Acting as another account': t('admin.securityGroupActAs') } as Record<string, string>)[g.title]}</h3>
            <dl className={styles.readList}>
              {g.integers.map((f) => (
                <div key={f.field} style={{ display: 'contents' }}>
                  <dt>{t(`admin.securityField.${f.field}` as never)}</dt>
                  <dd>{saved[f.field] ? `${saved[f.field]} ${t(`admin.unit.${f.unit}` as never)}` : t('admin.notSet')}</dd>
                </div>
              ))}
              {g.booleans.map((f) => (
                <div key={f.field} style={{ display: 'contents' }}>
                  <dt>{f.label}</dt>
                  <dd>{saved[f.field] ? t('admin.yes') : t('admin.no')}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        <RootOnlyNote unconfirmedRoot={unconfirmedRoot} />
      </Panel>
    )
  }

  return (
    <Panel id="security" title={t('admin.securityPolicy')} lead={lead}>
      <form onSubmit={submit} noValidate className={styles.page}>
        {SECURITY_POLICY_GROUPS.map((g) => (
          <fieldset key={g.title} className={styles.group}>
            <legend className={styles.groupTitle}>{g.title}</legend>
            <Rows>
              {g.integers.map((f) => {
                const id = `policy-${f.field}`
                return (
                  <FieldRow key={f.field} id={id} label={`${t(`admin.securityField.${f.field}` as never)} (${t(`admin.unit.${f.unit}` as never)})`} hint={`${t(`admin.securityHint.${f.field}` as never)} ${f.min}–${f.max}.`} error={errors[f.field] ? t('admin.securityPolicyNumberError').replace('{unit}', t(`admin.unit.${f.unit}` as never)).replace('{min}', String(f.min)).replace('{max}', String(f.max)) : undefined}>
                    <input
                      id={id}
                      className="textInput"
                      inputMode="numeric"
                      value={draft[f.field]}
                      aria-invalid={errors[f.field] ? true : undefined}
                      aria-describedby={`${id}-hint`}
                      onChange={(e) => setDraft((d) => ({ ...d, [f.field]: e.target.value }))}
                    />
                  </FieldRow>
                )
              })}
              {g.booleans.map((f) => (
                <CheckField
                  key={f.field}
                  id={`policy-${f.field}`}
                  label={t(`admin.securityField.${f.field}` as never)}
                  hint={t(`admin.securityHint.${f.field}` as never)}
                  checked={draft[f.field]}
                  onChange={(checked) => setDraft((d) => ({ ...d, [f.field]: checked }))}
                />
              ))}
            </Rows>
          </fieldset>
        ))}
        <div className={styles.actions}>
          <button type="submit" className="primaryButton" disabled={!dirty || invalid}>{t('admin.saveSecurityPolicy')}</button>
          {dirty && <button type="button" className="secondaryButton" onClick={() => setDraft(saved)}>{t('admin.revert')}</button>}
          <span className={styles.hint}>{t('admin.savingNeedsPassword')}</span>
        </div>
      </form>
      <StepUpModal
        isOpen={confirming}
        title={t('admin.changeSecurityPolicy')}
        message={t('admin.changeSecurityPolicyConfirm').replace('{count}', String(Object.keys(patch).length))}
        confirmLabel={t('admin.saveSecurityPolicy')}
        onConfirm={async (password) => {
          const answer = await putInstanceSettings({ ...patch, stepUpPassword: password }, t('admin.securityPolicySaveFailed'))
          onSaved(answer)
          toast.success(t('admin.securityPolicySaved'))
        }}
        onClose={() => setConfirming(false)}
      />
    </Panel>
  )
}

/** A light check before the route's own (which also refuses credentials, a query or a fragment). */
function baseUrlProblem(text: string, message = 'An http:// or https:// address, e.g. https://redamon.example.com'): string | null {
  const v = text.trim()
  if (!v) return null
  return /^https?:\/\/[^\s/]+/i.test(v) ? null : message
}

/**
 * The public base URL invite and reset links are built on (step 2.9). Empty means the links use
 * the address the person's browser used. Root's, with its password.
 */
export function PublicUrlPanel({ settings, unconfirmedRoot, onSaved }: Props) {
  const { t } = useI18n()
  const toast = useToast()
  const canEdit = settings.canManageSecurityPolicy === true
  const saved = baseUrlOf(settings.securityPolicy)
  const [value, setValue] = useState(saved)
  const [confirming, setConfirming] = useState(false)
  // New settings (a save, a reload) start the field again from what is in force.
  const [valueBase, setValueBase] = useState(saved)
  if (valueBase !== saved) {
    setValueBase(saved)
    setValue(saved)
  }

  const problem = baseUrlProblem(value, t('admin.publicUrlProblem'))
  const dirty = value.trim() !== saved
  const lead = t('admin.publicUrlLead')

  if (!canEdit) {
    return (
      <Panel id="public-url" title={t('admin.publicAddress')} lead={lead}>
        <dl className={styles.readList}>
          <dt>{t('admin.publicBaseUrl')}</dt>
          <dd>{saved || t('admin.notSet')}</dd>
        </dl>
        <RootOnlyNote unconfirmedRoot={unconfirmedRoot} />
      </Panel>
    )
  }

  return (
    <Panel id="public-url" title={t('admin.publicAddress')} lead={lead}>
      <form
        onSubmit={(e) => { e.preventDefault(); if (dirty && !problem) setConfirming(true) }}
        noValidate
        className={styles.page}
      >
        <Rows>
          <FieldRow id="policy-publicBaseUrl" label={t('admin.publicBaseUrl')} hint={t('admin.publicBaseUrlHint')} error={problem}>
            <input
              id="policy-publicBaseUrl"
              className="textInput"
              type="url"
              value={value}
              placeholder="https://redamon.example.com"
              aria-invalid={problem ? true : undefined}
              aria-describedby="policy-publicBaseUrl-hint"
              onChange={(e) => setValue(e.target.value)}
            />
          </FieldRow>
        </Rows>
        <div className={styles.actions}>
          <button type="submit" className="primaryButton" disabled={!dirty || !!problem}>{t('admin.savePublicAddress')}</button>
          <span className={styles.hint}>{t('admin.savingNeedsPassword')}</span>
        </div>
      </form>
      <StepUpModal
        isOpen={confirming}
        title={t('admin.changePublicAddress')}
        message={t('admin.changePublicAddressConfirm')}
        confirmLabel={t('admin.savePublicAddress')}
        onConfirm={async (password) => {
          const answer = await putInstanceSettings({ publicBaseUrl: value.trim() || null, stepUpPassword: password }, t('admin.publicAddressSaveFailed'))
          onSaved(answer)
          toast.success(t('admin.publicAddressSaved'))
        }}
        onClose={() => setConfirming(false)}
      />
    </Panel>
  )
}
