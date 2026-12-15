'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { useParams } from 'next/navigation'
import { ActivityFeed } from './ActivityFeed'
import styles from './page.module.css'
import { useI18n } from '@/i18n/I18nProvider'

/** /projects/[id]/activity (step 4.13): the project's activity feed, reached from its settings page. */
export default function ProjectActivityPage() {
  const { t } = useI18n()
  const projectId = useParams().id as string
  return (
    <main className={styles.page}>
      <Link className={styles.back} href={`/projects/${encodeURIComponent(projectId)}/settings`}>
        <ArrowLeft size={14} aria-hidden="true" />{t('projects.projectSettings')}
      </Link>
      <ActivityFeed projectId={projectId} />
    </main>
  )
}
