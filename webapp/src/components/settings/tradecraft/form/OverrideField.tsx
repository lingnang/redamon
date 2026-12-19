'use client'

import { useId } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { cloneValue, type SettingDef, type SettingValue } from '@/lib/tradecraft/settingsSpec'
import { Control, VALUE_LABELS } from '../dialog/SettingField'
import { formatValue } from '../dialog/draft'
import { ListModeField } from './ListModeField'
import css from './form.module.css'

export interface OverrideFieldProps {
  def: SettingDef
  /** What the resource gets without an override: the account's value, or the default of a resource-only key. */
  inherited: SettingValue
  /** The override as the form holds it, or undefined while the field inherits. */
  value: unknown
  onChange: (value: unknown) => void
  userId: string
  error?: string
  /** Extra controls under the field, such as Check URL's suggestions. */
  hint?: React.ReactNode
}

/**
 * One per-resource setting (§6.1): Inherit by default, showing the inherited value; Override
 * unlocks it, starting from that value; turning Override off returns to it.
 */
export function OverrideField(props: OverrideFieldProps) {
  const { def, inherited, value, onChange, userId, error, hint } = props
  const id = useId()
  const { t, locale } = useI18n()
  if (def.listMode) return <ListModeField {...props} />
  const overridden = value !== undefined
  const rawLabels = VALUE_LABELS[def.key]
  const labels = rawLabels
    ? Object.fromEntries(Object.entries(rawLabels).map(([value, label]) => [value, t(`settings.tradecraft.enum.${def.key}.${value}` as import('@/i18n/messages').MessageKey) || label]))
    : undefined
  const fieldLabel = t(`settings.tradecraft.field.${def.key}.label` as import('@/i18n/messages').MessageKey) || def.label
  const helpText = t(`settings.tradecraft.field.${def.key}.help` as import('@/i18n/messages').MessageKey) || def.help
  const inheritedValue = formatValue(def, inherited, labels, t, locale)
  const inheritedText = def.level === 'resource'
    ? `${t('settings.tradecraft.defaultLabel')}: ${inheritedValue}`
    : t('settings.tradecraft.usingYourSetting').replace('{value}', inheritedValue)
  return (
    <div className={css.field} data-setting={def.key}>
      <div className={css.fieldHead}>
        <label className={css.fieldLabel} htmlFor={id}>{fieldLabel}</label>
        <label className={css.overrideToggle}>
          <input
            type="checkbox" className="checkbox" aria-label={t("settings.tradecraft.overrideField").replace("{field}", fieldLabel)} checked={overridden}
            onChange={e => onChange(e.target.checked ? cloneValue(inherited) : undefined)}
          />
          {t('settings.tradecraft.override')}
        </label>
      </div>
      {overridden ? (
        def.type === 'bool' ? (
          <label className={css.checkLine}>
            <input id={id} type="checkbox" className="checkbox" checked={value === true} onChange={e => onChange(e.target.checked)} />
            <span>{value === true ? t('settings.on') : t('settings.off')}</span>
          </label>
        ) : (
          <Control id={id} def={def} value={value} labels={labels} fieldLabel={fieldLabel} userId={userId} onChange={onChange} />
        )
      ) : (
        <span id={id} className={css.inheritedValue}>{inheritedText}</span>
      )}
      <span className="formHint">{helpText}</span>
      {hint}
      {error && <div className="formError" role="alert">{error}</div>}
    </div>
  )
}
