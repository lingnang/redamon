/**
 * A settings dialog's draft: what a person typed, read through the spec. A number field keeps
 * its raw text while it is edited (an empty or half-typed number is not a value yet), so the
 * draft holds strings where the saved value is a number.
 */
import type { MessageKey } from '@/i18n/messages'
import { canonicalJson } from '@/lib/tradecraft/effectiveSettings'
import { describeRange, isValidValue, type SettingDef, type SettingValue } from '@/lib/tradecraft/settingsSpec'

export type Draft = Record<string, unknown>

export function parseDraft(def: SettingDef, raw: unknown): unknown {
  if ((def.type === 'int' || def.type === 'number') && typeof raw === 'string') {
    const t = raw.trim()
    return t === '' ? NaN : Number(t)
  }
  if (def.type === 'list' && Array.isArray(raw)) return raw.map(x => String(x).trim()).filter(Boolean)
  return raw
}

/** The inline message for a draft value a save would refuse, or '' when it is valid. */
export function draftError(def: SettingDef, raw: unknown, translate?: (key: MessageKey) => string): string {
  if (isValidValue(def, parseDraft(def, raw))) return ''
  if (!translate) return `Must be ${describeRange(def)}`
  if (def.type === 'int' || def.type === 'number') {
    const key = def.type === 'int' ? 'settings.tradecraft.mustBeIntegerRange' : 'settings.tradecraft.mustBeNumberRange'
    return translate(key).replace('{min}', String(def.min)).replace('{max}', String(def.max))
  }
  if (def.type === 'string') return translate('settings.tradecraft.maxCharacters').replace('{count}', String(def.maxLength))
  if (def.type === 'list') return translate('settings.tradecraft.maxItems').replace('{count}', String(def.maxItems))
  return translate('settings.tradecraft.invalidValue')
}

export function sameValue(a: unknown, b: unknown): boolean {
  return canonicalJson(a) === canonicalJson(b)
}

export function formatValue(def: SettingDef, v: SettingValue, labels?: Record<string, string>, translate?: (key: MessageKey) => string, locale = 'en-US'): string {
  if (def.type === 'bool') return translate ? translate(v ? 'settings.on' : 'settings.off') : v ? 'on' : 'off'
  if (def.type === 'enum') return labels?.[v as string] ?? String(v)
  if (def.type === 'list') {
    const items = v as string[]
    if (items.length === 0) return translate ? translate('settings.none') : 'none'
    return items.map(i => labels?.[i] ?? i).join(translate ? translate('settings.listSeparator') : ', ')
  }
  if (def.type === 'string') return v === '' ? (translate ? translate('settings.empty') : 'empty') : String(v)
  return `${(v as number).toLocaleString(locale)}${def.unit ? ` ${def.unit}` : ''}`
}

/** The allowed values in a field's footnote, shorter than `describeRange`. */
export function allowedText(def: SettingDef, translate?: (key: MessageKey) => string, locale = 'en-US'): string {
  if (def.type === 'int' || def.type === 'number') {
    return `${def.min!.toLocaleString(locale)}–${def.max!.toLocaleString(locale)}${def.unit ? ` ${def.unit}` : ''}`
  }
  if (def.type === 'string') return translate ? translate('settings.tradecraft.upToCharacters').replace('{count}', String(def.maxLength)) : `up to ${def.maxLength} characters`
  if (def.type === 'list') return translate ? translate('settings.tradecraft.upToItems').replace('{count}', String(def.maxItems)) : `up to ${def.maxItems} items`
  return ''
}
