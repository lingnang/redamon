'use client'

import { useState } from 'react'
import { History } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { useAlertModal, useToast } from '@/components/ui'
import { PluginBadge } from '@/components/plugins/PluginBadge'
import { dormantCopy } from '@/components/plugins/review/dormantCopy'
import { OverrideApiError, resetSkill } from '@/components/plugins/review/overridesClient'
import { errorMessage } from '@/lib/apiError'
import type { SkillSummary } from '@/lib/plugins/summaryModel'
import { runPluginAction } from '@/components/plugins/runPluginAction'
import { useFeatureModelGate } from '@/components/shared/FeatureModelGate'
import type { ProjectSkillRowAction } from './usePluginSkillOverrides'
import styles from './PluginSkillRow.module.css'

/** The chip wording for one skill's governing version. */
function chip(applies: NonNullable<SkillSummary['applies']>, t: (key: MessageKey) => string): string {
  if (applies.applied) return t('pluginVersions.skillRow.changedBy').replace('{plugin}', applies.pluginDisplayName).replace('{revision}', String(applies.revision))
  if (applies.status === 'stale') {
    return applies.staleReason === 'part_removed' ? t('pluginVersions.statusStalePartRemoved') : t('pluginVersions.statusStaleFactoryChanged')
  }
  const why = applies.dormantReason ? dormantCopy(applies.dormantReason, t) : t('pluginVersions.skillRow.notApplied')
  return t('pluginVersions.statusActiveNotApplied').replace('{reason}', why)
}

/**
 * The plugin controls under one built-in skill in project settings (design §6, X23). Shown
 * only for a saved project. Reset is its own API call with a visible error, never part of the
 * project PUT (the debounced whole-row PUT swallows errors). project.skills.row contributions
 * render after, each with the plugin badge, calling their action with the skill id.
 */
export function PluginSkillRow({
  skillId,
  projectId,
  scopeOwnerId,
  summary,
  rowActions,
  onVersions,
  onPending,
  onReset,
}: {
  skillId: string
  projectId: string
  scopeOwnerId: string | null
  summary: SkillSummary | undefined
  rowActions: ProjectSkillRowAction[]
  onVersions: (skillId: string) => void
  onPending: (skillId: string) => void
  onReset: () => void
}) {
  const { t } = useI18n()
  const { dangerConfirm } = useAlertModal()
  const toast = useToast()
  const gate = useFeatureModelGate()
  const [busy, setBusy] = useState(false)
  const applies = summary?.applies ?? null
  const pending = summary?.pending ?? 0

  // Reset clears whichever scope governs this project: its own version if that is what applies,
  // otherwise the owner's user-scope version.
  const scopeType = applies?.scope ?? 'user'

  const reset = async () => {
    const ok = await dangerConfirm(
      scopeType === 'project' ? t('pluginVersions.resetProjectBody') : t('pluginVersions.resetUserBody'),
      t('pluginVersions.skillRow.resetConfirmTitle'),
      { confirmLabel: t('pluginVersions.resetToFactory') },
    )
    if (!ok) return
    setBusy(true)
    try {
      await resetSkill({ group: skillId, scopeType, scopeOwnerId: scopeType === 'user' ? scopeOwnerId : null, projectId: scopeType === 'project' ? projectId : null })
      toast.success(t('pluginVersions.resetSuccess'))
      onReset()
    } catch (e) {
      toast.error(errorMessage(e, t('pluginVersions.actionFailed')))
      // The reset took effect; only what came after it failed. Show the factory state now.
      if (e instanceof OverrideApiError && e.extra.committed === true) onReset()
    } finally {
      setBusy(false)
    }
  }

  const runRow = async (row: ProjectSkillRowAction) => {
    await runPluginAction({
      plugin: { pluginId: row.pluginId, displayName: row.pluginDisplayName },
      item: { key: row.action, label: row.label, action: row.action, llm: false, async: false },
      context: { projectId },
      gate,
      handlers: {
        onReviewProposal: () => onReset(),
        onCoreScreen: () => {},
        onJob: () => toast.info(t('plugins.job.startedInChat')),
        toast,
      },
    })
  }

  const nothing = !applies && pending === 0 && rowActions.length === 0
  if (nothing) return null

  return (
    <div className={styles.row} data-testid={`plugin-skill-row-${skillId}`}>
      {applies && (
        <span className={`${styles.chip} ${applies.applied ? '' : styles.chipDormant}`} data-testid="plugin-skill-chip">
          {chip(applies, t)}
        </span>
      )}
      {applies && (
        <>
          <button type="button" className={styles.linkBtn} onClick={() => onVersions(skillId)}>
            <History size={12} aria-hidden /> {t('pluginVersions.skillRow.versions')}
          </button>
          <button type="button" className={styles.linkBtn} onClick={() => void reset()} disabled={busy}>
            {t('pluginVersions.resetToFactory')}
          </button>
        </>
      )}
      {pending > 0 && (
        <button type="button" className={styles.pending} onClick={() => onPending(skillId)}>
          {t('pluginVersions.skillRow.pendingCount').replace('{count}', String(pending))}
        </button>
      )}
      {rowActions.map((row) => (
        <span key={`${row.pluginId}:${row.action}`} className={styles.rowAction}>
          <PluginBadge label={row.pluginDisplayName} />
          <button type="button" className={styles.linkBtn} disabled={busy} onClick={() => void runRow(row)}>
            {row.label}
          </button>
        </span>
      ))}
    </div>
  )
}
