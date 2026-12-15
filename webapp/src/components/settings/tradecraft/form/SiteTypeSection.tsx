'use client'

import type { MessageKey } from '@/i18n/messages'
import { SITE_TYPES } from '@/lib/tradecraft/agentContract'
import { FormSection } from './FormSection'
import { OverrideList, type FormContext } from './OverrideList'
import { SECTION_KEYS, TYPE_LABELS, defsOf, overrideStatus } from './sections'
import css from './form.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/** "Auto (detected: Website)" or the forced type: the status line of the Site type section. */
export function siteTypeStatus(forcedType: string, detectedType: string, translate?: (key: MessageKey) => string): string {
  const label = (type: string) => translate ? (translate(`settings.tradecraft.typeLabel.${type}` as MessageKey) || TYPE_LABELS[type] || type) : TYPE_LABELS[type] ?? type
  if (forcedType) return label(forcedType)
  return detectedType ? (translate ? translate('settings.autoDetected').replace('{type}', label(detectedType)) : `Auto (detected: ${label(detectedType)})`) : (translate ? translate('settings.autoDetect') : 'Auto')
}

/**
 * Site type (§6.5): Auto, today's detection, or a forced type that skips it. With Auto, the
 * detection thresholds can be overridden for this resource.
 */
export function SiteTypeSection({ ctx, forcedType, detectedType, onForcedType }: {

  ctx: FormContext
  forcedType: string
  detectedType: string
  onForcedType: (type: string) => void
}) {
  const { t } = useI18n()
  const status = siteTypeStatus(forcedType, detectedType, t)
  const rawDetection = overrideStatus(SECTION_KEYS.detection, ctx.overrides)
  const detection = rawDetection === 'Inherit' ? t('settings.inherit') : rawDetection === '1 override' ? t('settings.overrideCountOne') : t('settings.overrideCountMany').replace('{count}', String(SECTION_KEYS.detection.filter(k => Object.hasOwn(ctx.overrides, k)).length))
  return (
     <FormSection title={t('settings.siteType')} status={rawDetection === 'Inherit' ? status : `${status} · ${detection}`}>
      <div className={css.field}>
        <label className={css.fieldLabel} htmlFor="tc-site-type">{t('settings.type')}</label>
        <select id="tc-site-type" className="select" value={forcedType} onChange={e => onForcedType(e.target.value)}>
          <option value="">{detectedType ? t('settings.autoDetected').replace('{type}', t(`settings.tradecraft.typeLabel.${detectedType}` as Parameters<typeof t>[0]) || TYPE_LABELS[detectedType] || detectedType) : t('settings.autoDetect')}</option>
          {SITE_TYPES.map(typeId => <option key={typeId} value={typeId}>{t(`settings.tradecraft.typeLabel.${typeId}` as Parameters<typeof t>[0]) || TYPE_LABELS[typeId]}</option>)}
        </select>
        <span className="formHint">{t('settings.forcedTypeHint')}</span>
      </div>
      {!forcedType && <OverrideList ctx={ctx} defs={defsOf('detection')} />}
    </FormSection>
  )
}
