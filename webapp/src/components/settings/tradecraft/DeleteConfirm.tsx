'use client'

import type { ResourceView } from '@/lib/tradecraft/client'
import { isRunning } from '@/lib/tradecraft/client'
import css from './tradecraft.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/**
 * What deleting a 2.0 resource removes (R-196), shown in the danger confirmation. Every item
 * the resource holds is named, so nobody deletes stored pages or a login without being told.
 */
export function DeleteConfirm({ resource }: { resource: ResourceView }) {
  const { t } = useI18n()
  const goes: string[] = []
  goes.push(resource.storageMode === 'stored'
    ? t('settings.deletedMapPages').replace('{count}', String(resource.entryCount)).replace('{pages}', t(resource.entryCount === 1 ? 'settings.page' : 'settings.pages'))
    : t('settings.deletedMapEntries').replace('{count}', String(resource.entryCount)).replace('{entries}', t(resource.entryCount === 1 ? 'settings.entry' : 'settings.entries')))
  goes.push(t('settings.deletedSummaryReport'))
  if (isRunning(resource.job)) goes.push(t('settings.deletedRunningJob'))
  if (resource.hasLogin) goes.push(t('settings.deletedSiteLogin'))
  if (resource.githubTokenOverride) goes.push(t('settings.deletedGithubToken'))
  goes.push(t('settings.deletedProjectChoices'))
  return (
    <div>
      <p>{t('settings.deleteResourceQuestion').replace('{name}', resource.name)}</p>
      <ul className={css.goes} aria-label={t('settings.whatIsDeleted')}>
        {goes.map(item => <li key={item}>{item}</li>)}
      </ul>
      <p>{t('settings.deletedConversationText')}</p>
    </div>
  )
}
