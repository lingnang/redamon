'use client'

import { useEffect } from 'react'
import { useToast } from '@/components/ui'
import { useOptionalProject } from '@/providers/ProjectProvider'
import { accessBadge } from '@/lib/sharedProjects'
import { useI18n } from '@/i18n/I18nProvider'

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
      toast.info(t('layout.accessNotice.changed').replace('{project}', notice.projectName).replace('{access}', accessBadge(notice.myAccess)), t('layout.accessNotice.changedTitle'))
    }
    dismiss()
  }, [notice, dismiss, toast, t])

  return null
}
