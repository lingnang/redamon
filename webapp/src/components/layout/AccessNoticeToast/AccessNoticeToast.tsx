'use client'

import { useEffect } from 'react'
import { useToast } from '@/components/ui'
import { useOptionalProject } from '@/providers/ProjectProvider'
import type { MyAccess } from '@/lib/authz/projectAccess'
import { useI18n } from '@/i18n/I18nProvider'

function accessLabel(access: MyAccess, t: (key: import('@/i18n/messages').MessageKey) => string): string {
  if (access.level === 'owner') return t('layout.accessNotice.owner')
  if (access.via === 'oversight') return t('layout.accessNotice.oversightRead')
  if (access.via === 'break_glass') return t('layout.accessNotice.breakGlassRead')
  if (access.level === 'write') {
    const toggles = [
      access.toggles.runScans ? t('layout.accessNotice.runScans') : null,
      access.toggles.useAgent ? t('layout.accessNotice.useAgent') : null,
      access.toggles.exploit ? t('layout.accessNotice.exploit') : null,
      access.toggles.manage ? t('layout.accessNotice.manage') : null,
    ].filter(Boolean)
    return [t('layout.accessNotice.readWrite'), ...toggles].join(' + ')
  }
  return access.toggles.rawData ? t('layout.accessNotice.readRaw') : t('layout.accessNotice.read')
}

/**
 * Shows what the stale-access poll found (ProjectProvider, step 4.11) as a toast, once: the provider
 * sits above the toast layer, so this sits under it. Renders nothing.
 */
export function AccessNoticeToast() {
  const { t } = useI18n()
  const project = useOptionalProject()
  const toast = useToast()
  const notice = project?.accessNotice ?? null
  const dismiss = project?.dismissAccessNotice

  useEffect(() => {
    if (!notice || !dismiss) return
    if (notice.kind === 'ended') {
      toast.warning(
        t('layout.accessNotice.ended').replace('{project}', notice.projectName),
        t('layout.accessNotice.endedTitle'),
      )
    } else if (notice.myAccess) {
      toast.info(t('layout.accessNotice.changed').replace('{project}', notice.projectName).replace('{access}', accessLabel(notice.myAccess, t)), t('layout.accessNotice.changedTitle'))
    }
    dismiss()
  }, [notice, dismiss, toast, t])

  return null
}
