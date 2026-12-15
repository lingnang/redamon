'use client'

import { useRouter } from 'next/navigation'
import { ProjectForm } from '@/components/projects'
import { UnsavedProjectContext } from '@/components/projects/ProjectForm/WorkflowView/useToolNodeCounts'
import { useCreateProject } from '@/hooks/useProjects'
import { useProject } from '@/providers/ProjectProvider'
import { toProjectSummary } from '@/lib/projectSummary'
import type { Project } from '@prisma/client'
import { useAlertModal, useToast } from '@/components/ui'
import styles from './page.module.css'
import { rememberedDefaults } from '@/lib/agentInTheLoop'
import { useI18n } from '@/i18n/I18nProvider'

type ProjectFormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

export default function NewProjectPage() {
  const { t } = useI18n()
  const router = useRouter()
  const { userId, setCurrentProject } = useProject()
  const createProjectMutation = useCreateProject()
  const { alertError, alertWarning } = useAlertModal()
  const toast = useToast()

  const createProject = async (data: ProjectFormData & { roeFile?: File | null }) => {
    if (!userId) {
      await alertWarning(t('projects.selectUserFirst'))
      router.push('/projects')
      return null
    }

    const { roeFile, ...projectData } = data
    const project = await createProjectMutation.mutateAsync({
      ...projectData,
      userId,
      name: projectData.name,
      targetDomain: projectData.targetDomain,
      roeFile,
    })

    // Remember the chosen models so the next new project pre-fills them.
    // Fire-and-forget: a failure here must not block project creation.
    const defaults = rememberedDefaults(projectData.agentOpenaiModel, projectData.aiPipelineModel)
    if (defaults) {
      fetch(`/api/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(defaults),
      }).catch(() => {})
    }

    setCurrentProject(toProjectSummary(project))

    return project
  }

  const handleSubmit = async (data: ProjectFormData & { roeFile?: File | null }) => {
    try {
      const project = await createProject(data)
      if (project) {
        toast.success(t('projects.projectCreated'))
        router.push(`/graph?project=${project.id}`)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : t('projects.createFailed')
      if (message.toLowerCase().includes('guardrail')) {
        throw error
      }
      alertError(message)
    }
  }

  const handleSaveAndStay = async (data: ProjectFormData & { roeFile?: File | null }) => {
    const project = await createProject(data)
    if (project) {
      toast.success(t('projects.projectCreated'))
      router.replace(`/projects/${project.id}/settings`)
    }
  }

  const handleCancel = () => {
    router.push('/projects')
  }

  if (!userId) {
    return (
      <div className={styles.container}>
        <div className={styles.message}>
          <p>{t('projects.selectUserBeforeCreate')}</p>
          <button className="primaryButton" onClick={() => router.push('/projects')}>
            {t('projects.goToProjects')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.container}>
      {/* A project not saved yet has no graph: the workflow badges ask for none. */}
      <UnsavedProjectContext.Provider value={true}>
        <ProjectForm
          mode="create"
          onSubmit={handleSubmit}
          onSaveAndStay={handleSaveAndStay}
          onCancel={handleCancel}
          isSubmitting={createProjectMutation.isPending}
        />
      </UnsavedProjectContext.Provider>
    </div>
  )
}
