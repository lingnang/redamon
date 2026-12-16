'use client'

import type { SettingDef } from '@/lib/tradecraft/settingsSpec'
import { useI18n } from '@/i18n/I18nProvider'
import { SectionFields, type SectionFieldsProps } from './SettingsSection'
import css from './dialog.module.css'

const TITLE_KEYS: ReadonlySet<string> = new Set(['knownTypes.realTitles', 'knownTypes.maxTitleFetches'])

/**
 * Known site types: the per-type map limits first, then real page titles (§4.3: fetch each page's
 * title on wikis, docs sites, GitBooks and repositories, up to a limit), then the language, GitHub
 * and PDF settings.
 */
export function KnownTypesFields(props: SectionFieldsProps) {
  const { t } = useI18n()
  const maps = props.defs.filter(d => d.key.startsWith('knownTypes.maxMapEntries.'))
  const titles = props.defs.filter(d => TITLE_KEYS.has(d.key))
  const rest = props.defs.filter(d => !d.key.startsWith('knownTypes.maxMapEntries.') && !TITLE_KEYS.has(d.key))
  const titlesOff = props.draft['knownTypes.realTitles'] !== true
  return (
    <>
      <h4 className={css.subhead}>{t('tradecraft.knownTypes.maxMapEntriesTitle')}</h4>
      <SectionFields {...props} defs={maps} />
      {titles.length > 0 && (
        <>
          <h4 className={css.subhead}>{t('tradecraft.knownTypes.realPageTitlesTitle')}</h4>
          <SectionFields
            {...props} defs={titles}
            inactive={key => (key === 'knownTypes.maxTitleFetches' && titlesOff ? t('tradecraft.knownTypes.realTitlesEnabledHint') : props.inactive(key))}
          />
        </>
      )}
      <h4 className={css.subhead}>{t('tradecraft.knownTypes.languageGithubPdfTitle')}</h4>
      <SectionFields {...props} defs={rest as SettingDef[]} />
    </>
  )
}
