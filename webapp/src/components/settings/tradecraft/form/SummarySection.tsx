'use client'

import type { MessageKey } from '@/i18n/messages'
import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toApiError } from '@/lib/apiError'
import { tradecraftClient, type ResourceView } from '@/lib/tradecraft/client'
import { FormSection } from './FormSection'
import { OverrideList, type FormContext } from './OverrideList'
import { SECTION_KEYS, defsOf, overrideStatus } from './sections'
import css from './form.module.css'
import tc from '../tradecraft.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const SUMMARY_MAX = 6000

export function summaryStatus(resource: Pick<ResourceView, 'summarySource' | 'summaryLocked'> | null, overrideLine: string, translate?: (key: MessageKey) => string): string {
  const source = translate ? translate(resource?.summarySource === 'manual' ? 'settings.writtenByMe' : 'settings.generated') : resource?.summarySource === 'manual' ? 'Written by me' : 'Generated'
  const lock = resource?.summaryLocked ? (translate ? translate('settings.locked') : 'locked') : null
  const inherited = overrideLine === 'Inherit' ? null : translate ? (overrideLine === '1 override' ? translate('settings.overrideCountOne') : translate('settings.overrideCountMany').replace('{count}', String(Number.parseInt(overrideLine, 10) || 0))) : overrideLine
  return [source, lock, inherited].filter(Boolean).join(' · ')
}

/**
 * Summary (§6.9): the settings the summary is written with, and on a saved resource the editor:
 * the text the agent reads, Generated or Written by me, the lock, and Regenerate. The editor saves
 * at once, apart from the form's Save, and starts no ingestion.
 */
export function SummarySection({ ctx, resource, onResource, onJob }: {

  ctx: FormContext
  resource: ResourceView | null
  onResource: (r: ResourceView) => void
  onJob: () => void
}) {
  const { t, locale } = useI18n()
  const [text, setText] = useState(resource?.summary ?? '')
  const [locked, setLocked] = useState(resource?.summaryLocked ?? false)
  const [busy, setBusy] = useState<null | 'save' | 'regenerate'>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => {
    setText(resource?.summary ?? '')
    setLocked(resource?.summaryLocked ?? false)
  }, [resource?.summary, resource?.summaryLocked])

  const manual = resource?.summarySource === 'manual'
  const changed = !!resource && (text !== resource.summary || locked !== resource.summaryLocked)
  const act = async (kind: 'save' | 'regenerate', work: () => Promise<void>) => {
    setBusy(kind)
    setMessage(null)
    try { await work() } catch (e) {
      setMessage({ ok: false, text: toApiError(e, kind === 'save' ? t('settings.summarySaveFailed') : t('settings.summaryRegenerateFailed')).message })
    } finally { setBusy(null) }
  }
  const save = () => act('save', async () => {
    const body = text !== resource!.summary ? { text, locked } : { locked }
    const { resource: saved } = await tradecraftClient.saveSummary(ctx.userId, resource!.id, body)
    if (saved) onResource(saved)
    setMessage({ ok: true, text: t('settings.summarySaved') })
  })
  const backToGenerated = () => act('save', async () => {
    const { resource: saved } = await tradecraftClient.saveSummary(ctx.userId, resource!.id, { source: 'generated' })
    if (saved) onResource(saved)
  })
  const regenerate = () => act('regenerate', async () => {
    await tradecraftClient.regenerateSummary(ctx.userId, resource!.id)
    setMessage({ ok: true, text: t('settings.regeneratingSummary') })
    onJob()
  })

  return (
    <FormSection title={t('settings.summary')} status={summaryStatus(resource, overrideStatus(SECTION_KEYS.summary, ctx.overrides), t)}>
      {resource && (
        <div className={css.field} aria-label={t('settings.summaryEditor')} role="group">
          <label className={css.fieldLabel} htmlFor="tc-summary-text">
            {t('settings.summaryAgentReads')} {manual ? `(${t('settings.writtenByMe')})` : `(${t('settings.generated')})`}
          </label>
          <textarea
            id="tc-summary-text" className="textarea" rows={6} maxLength={SUMMARY_MAX} value={text}
            onChange={e => setText(e.target.value)}
          />
          <span className="formHint">{text.length.toLocaleString(locale)} / {SUMMARY_MAX.toLocaleString(locale)} {t('settings.summaryCharactersHint')}</span>
          <label className={css.checkLine}>
            <input type="checkbox" className="checkbox" checked={locked} onChange={e => setLocked(e.target.checked)} />
            <span>{t('settings.lockSummaryHint')}</span>
          </label>
          <div className={css.row}>
            <button type="button" className="secondaryButton" onClick={save} disabled={!changed || !!busy || !text.trim()}>
              {busy === 'save' && <Loader2 size={14} className={tc.spin} />} {t('settings.saveSummary')}
            </button>
            {manual && <button type="button" className="textButton" onClick={backToGenerated} disabled={!!busy}>{t('settings.backToGenerated')}</button>}
            <button
              type="button" className="secondaryButton" onClick={regenerate} disabled={!!busy || manual || resource.summaryLocked}
              title={resource.summaryLocked ? t('settings.unlockSummaryHint') : manual ? t('settings.switchToGeneratedHint') : undefined}
            >
              {busy === 'regenerate' && <Loader2 size={14} className={tc.spin} />} {t('settings.regenerateSummary')}
            </button>
          </div>
          {message && <span className={message.ok ? css.checkResult : css.checkFailed} role={message.ok ? 'status' : 'alert'}>{message.text}</span>}
        </div>
      )}
      <OverrideList ctx={ctx} defs={defsOf('summary')} />
    </FormSection>
  )
}
