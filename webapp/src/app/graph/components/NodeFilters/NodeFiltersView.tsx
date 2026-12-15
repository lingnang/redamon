'use client'

/**
 * Mute Rules: rules, per node kind, that mute findings project-wide.
 *
 * Muting here is the existing `:Muted` label, so a filtered finding disappears
 * from the graph, the agent, analytics and reports exactly as a hand-muted one
 * does, and reappears when its rule is disabled and applied again. Every rule
 * shows, live, what it would do to the active version.
 *
 * The rules are edited as a draft and saved explicitly; Apply saves them and
 * then applies to the current graph, arms them for new scans, or both.
 *
 * A preset is a saved mode + rules document. Loading one replaces the rules
 * and saves them; the header badges its name while the rules still match it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Loader2, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useAlertModal, useToast, WikiInfoButton } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { NODE_FILTER_CATALOG, enabledKinds } from '@/lib/nodeFilters/catalog'
import type { NodeFilterDoc, NodeFilterMode } from '@/lib/nodeFilters/model'
import type { MuteRulesPresetSummary } from '@/lib/nodeFilters/presets'
import { countActiveRules } from '@/lib/nodeFilters/validate'
import { formatApiError, readApiError } from '@/lib/apiError'
import { ApplyModal } from './ApplyModal'
import { ArmedStatus } from './ArmedStatus'
import { KindPanel } from './KindPanel'
import { KindRail, LOCKED_ID } from './KindRail'
import { ModeToggle } from './ModeToggle'
import { PresetListModal, type PresetListMode } from './PresetListModal'
import { PresetMenu } from './PresetMenu'
import { PresetSaveModal } from './PresetSaveModal'
import { useApplyRun, type ApplyTarget } from './useApplyRun'
import { useNodeFilters, type NodeFilterRunSummary } from './useNodeFilters'
import { usePreview } from './usePreview'
import styles from './NodeFilters.module.css'

interface NodeFiltersViewProps {
  projectId: string | null
  isViewingPastVersion: boolean
  viewedVersionLabel?: string
  /**
   * The version on screen. Apply sends it, and the server refuses a
   * current-graph apply unless it is the active one, so a stale page viewing
   * an old snapshot cannot change the live graph.
   */
  viewedVersionId?: string | null
  focus?: { kind: string; ruleId?: string } | null
  /** The armed badge on the header tab has to be refreshed. */
  onStatusChange?: () => void
  /** An apply changed mute state: the graph and the tables should refetch. */
  onGraphChanged?: () => void
}

function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export function NodeFiltersView({
  projectId, isViewingPastVersion, viewedVersionLabel, viewedVersionId, focus, onStatusChange, onGraphChanged,
}: NodeFiltersViewProps) {
  const { t } = useI18n()
  const catalog = NODE_FILTER_CATALOG
  const kinds = useMemo(() => enabledKinds(catalog), [catalog])
  const nf = useNodeFilters(projectId)
  // The draft lives only in this view, so leaving it (a header link, a refresh,
  // or a graph-page tab, which unmounts it) would drop the edits unasked.
  useUnsavedChangesGuard(nf.dirty)
  const { confirm, alertError, alertWarning } = useAlertModal()
  const toast = useToast()
  const [selected, setSelected] = useState<string>(focus?.kind ?? kinds[0]?.id ?? LOCKED_ID)
  const [applyOpen, setApplyOpen] = useState(false)
  const [busyAction, setBusyAction] = useState(false)
  const [presetSaveOpen, setPresetSaveOpen] = useState(false)
  const [presetList, setPresetList] = useState<PresetListMode | null>(null)

  useEffect(() => {
    if (focus?.kind && catalog.kinds[focus.kind]) setSelected(focus.kind)
  }, [focus, catalog])

  const preview = usePreview(projectId, nf.draftMode, nf.draft, !!nf.saved)

  const onFinished = useCallback((run: NodeFilterRunSummary) => {
    const totals = run.stats?.totals ?? {}
    if (run.status === 'completed') {
      toast.success(
        t('graph.nodeFilters.rulesApplied').replace('{muted}', (totals.muted ?? 0).toLocaleString()).replace('{unmuted}', (totals.unmuted ?? 0).toLocaleString()),
        'Mute rules',
      )
    } else {
      toast.error(t('graph.nodeFilters.applyStatus').replace('{status}', run.status).replace('{error}', run.error ? `: ${run.error}` : '.'), 'Mute rules')
    }
    void nf.load(true)
    preview.retry()
    onStatusChange?.()
    onGraphChanged?.()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, toast, onStatusChange, onGraphChanged])

  const run = useApplyRun(projectId, nf.saved?.liveRunId ?? null, onFinished)

  const saved = nf.saved
  const armedCounts = useMemo(
    () => (saved ? countActiveRules(saved.mode, saved.rules) : { rules: 0, kinds: 0 }), [saved])
  const draftCounts = useMemo(() => countActiveRules(nf.draftMode, nf.draft), [nf.draftMode, nf.draft])

  const handleSaveResult = useCallback(async (result: Awaited<ReturnType<typeof nf.save>>): Promise<number | null> => {
    if (result.ok) return result.revision
    if (result.conflict) {
      const overwrite = await confirm(
        'Someone saved these rules since you opened them. Overwrite their version with yours, or keep editing: '
          + 'your changes stay on screen, and Discard replaces them with theirs.',
        t('graph.nodeFilters.rulesChangedElsewhere'),
        { confirmLabel: t('graph.nodeFilters.overwrite'), cancelLabel: t('graph.nodeFilters.keepEditing') },
      )
      if (overwrite) {
        const forced = await nf.save(true)
        return forced.ok ? forced.revision : null
      }
      // Escape and the close button land here too, so this must never lose the
      // edits: only the saved copy underneath is refreshed.
      await nf.load(true)
      return null
    }
    await alertError([result.error, ...(result.errors ?? [])].join('\n'), t('graph.nodeFilters.saveFailed'))
    return null
  }, [t, nf, confirm, alertError])

  const save = useCallback(async () => {
    const revision = await handleSaveResult(await nf.save())
    if (revision !== null) {
      toast.success(t('graph.nodeFilters.rulesSaved'), t('graph.nodeFilters.title'))
      onStatusChange?.()
    }
  }, [t, nf, handleSaveResult, toast, onStatusChange])

  const changeMode = useCallback(async (mode: NodeFilterMode) => {
    if (mode === 'allowlist' && saved?.applyToScans) {
      const ok = await confirm(
        t('graph.nodeFilters.switchAllowlistWarning'),
        t('graph.nodeFilters.switchAllowlistTitle'),
        { confirmLabel: t('graph.nodeFilters.switch') },
      )
      if (!ok) return
    }
    nf.setDraftMode(mode)
  }, [t, saved, confirm, nf])

  const doApply = useCallback(async (target: ApplyTarget) => {
    if (!saved) return
    let revision: number | null = saved.revision
    if (nf.dirty) revision = await handleSaveResult(await nf.save())
    if (revision === null) return
    try {
      const versionId = viewedVersionId !== undefined ? viewedVersionId : saved.activeVersion?.id ?? null
      const result = await run.apply(target, revision, versionId)
      setApplyOpen(false)
      if (result.runId) toast.info(t('graph.nodeFilters.applyingToCurrentGraph'), t('graph.nodeFilters.title'))
      else toast.success(t('graph.nodeFilters.activeOnNewScans'), t('graph.nodeFilters.title'))
      await nf.load(true)
      onStatusChange?.()
    } catch (e) {
      await alertError(e instanceof Error ? e.message : t('graph.nodeFilters.applyFailed'), t('graph.nodeFilters.applyMuteRules'))
    }
  }, [t, saved, nf, handleSaveResult, run, toast, alertError, onStatusChange, viewedVersionId])

  const disarm = useCallback(async () => {
    if (!projectId) return
    setBusyAction(true)
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/node-filters/disarm`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Turn off failed (${res.status})`)
      toast.success(t('graph.nodeFilters.disarmed'), t('graph.nodeFilters.title'))
      await nf.load(true)
      onStatusChange?.()
    } catch (e) {
      await alertError(e instanceof Error ? e.message : t('graph.nodeFilters.turnOffFailed'), 'Mute rules')
    } finally {
      setBusyAction(false)
    }
  }, [t, projectId, nf, toast, alertError, onStatusChange])

  const loadPreset = useCallback(async (summary: MuteRulesPresetSummary): Promise<boolean> => {
    // Whether the draft was replaced: the list closes once the preset is on screen.
    let onScreen = false
    try {
      const res = await fetch(`/api/mute-rule-presets/${encodeURIComponent(summary.id)}`)
      if (!res.ok) {
        const err = await readApiError(res, t('graph.nodeFilters.couldNotRead'))
        await alertError(`${formatApiError({ ...err, reason: t('graph.nodeFilters.presetCouldNotRead').replace('{name}', summary.name) })}.`, t('graph.nodeFilters.loadPreset'))
        return false
      }
      const preset = await res.json() as { name: string; mode: NodeFilterMode; rules: NodeFilterDoc }
      const armedNote = saved?.applyToScans
        ? preset.mode === 'allowlist'
          ? ' These rules are active on new scans, so the next scan mutes in ALLOWLIST mode: '
            + 'every finding of an active kind that no rule keeps.'
          : ` ${t('graph.nodeFilters.presetActiveOnScans')}`
        : ''
      const ok = await confirm(
        t('graph.nodeFilters.replaceWithPreset').replace('{name}', preset.name)
          + (nf.dirty ? ` ${t('graph.nodeFilters.unsavedChangesLost')}` : '')
          + armedNote
          + ` ${t('graph.nodeFilters.graphUnchangedUntilApply')}`,
        t('graph.nodeFilters.loadPreset'),
        { confirmLabel: t('graph.nodeFilters.loadAndSave') },
      )
      if (!ok) return false

      const next = { name: preset.name, mode: preset.mode, rules: preset.rules }
      onScreen = true
      let result = await nf.applyPreset(next)
      if (!result.ok && result.conflict) {
        const overwrite = await confirm(
          'Someone saved these rules since you opened them. Overwrite their version with the preset, or keep '
            + 'the preset on screen unsaved: Discard replaces it with theirs.',
          t('graph.nodeFilters.rulesChangedElsewhere'),
          { confirmLabel: t('graph.nodeFilters.overwrite'), cancelLabel: t('graph.nodeFilters.keepUnsaved') },
        )
        if (!overwrite) {
          await nf.load(true)
          return true
        }
        result = await nf.applyPreset(next, true)
      }
      if (result.ok) {
        toast.success(t('graph.nodeFilters.presetLoaded').replace('{name}', preset.name), t('graph.nodeFilters.title'))
        onStatusChange?.()
      } else if (!result.conflict) {
        // Still on screen: a rule can name a field the catalog has since dropped.
        await alertWarning(
          t('graph.nodeFilters.presetNotSaved').replace('{name}', preset.name) + '\n'
            + [result.error, ...(result.errors ?? [])].join('\n')
            + `\n\n${t('graph.nodeFilters.fixMarkedRulesThenSave')}`,
          t('graph.nodeFilters.loadPreset'),
        )
      }
      return true
    } catch (e) {
      // A dropped connection can land after the save committed, so the saved
      // copy is re-read rather than assumed: the header then says what is true.
      if (onScreen) await nf.load(true)
      await alertError(
        t('graph.nodeFilters.presetLoadFailed').replace('{name}', summary.name).replace('{error}', e instanceof Error ? e.message : t('graph.nodeFilters.requestFailed'))
          + (onScreen ? ` ${t('graph.nodeFilters.checkIfSaved')}` : ''),
        t('graph.nodeFilters.loadPreset'),
      )
      return onScreen
    }
  }, [t, saved, nf, confirm, alertError, alertWarning, toast, onStatusChange])

  const clearExemptions = useCallback(async (label: string) => {
    if (!projectId) return
    const ok = await confirm(
      t('graph.nodeFilters.clearExemptionsConfirm').replace('{label}', label),
      t('graph.nodeFilters.clearExemptionsTitle'),
      { confirmLabel: t('graph.nodeFilters.clear') },
    )
    if (!ok) return
    const res = await fetch(
      `/api/projects/${encodeURIComponent(projectId)}/node-filters/exemptions?label=${encodeURIComponent(label)}`,
      { method: 'DELETE' })
    if (!res.ok) {
      await alertError(t('graph.nodeFilters.exemptionsClearFailed'), t('graph.nodeFilters.title'))
      return
    }
    const { cleared } = await res.json()
    toast.success(t('graph.nodeFilters.exemptionsCleared').replace('{count}', String(cleared)), t('graph.nodeFilters.title'))
    await nf.load(true)
    preview.retry()
  }, [t, projectId, confirm, alertError, toast, nf, preview])

  if (!projectId) return <div className={styles.empty}>{t('graph.nodeFilters.selectProjectToEdit')}</div>

  if (nf.error?.status === 404) {
    return <div className={styles.empty}>{t('graph.nodeFilters.notAvailable')}</div>
  }
  if (nf.error && !saved) {
    return (
      <div className={styles.empty}>
        <p>{nf.error.message}</p>
        <button type="button" className={styles.button} onClick={() => void nf.load()}>
          <RotateCcw size={12} /> {t('graph.nodeFilters.retry')}
        </button>
      </div>
    )
  }
  if (nf.loading && !saved) {
    return (
      <div className={styles.wrap} aria-busy="true">
        <div className={styles.header}>
          {[0, 1, 2].map(i => <div key={i} className={styles.skeleton} style={{ width: `${60 - i * 12}%` }} />)}
        </div>
      </div>
    )
  }
  if (!saved) return null

  const kind = catalog.kinds[selected]
  const last = saved.lastCompleted
  const lastFailed = saved.lastRun && saved.lastRun.status !== 'completed' && saved.lastRun.status !== 'running'
    ? saved.lastRun : null
  const changedSinceApply = !!last && (
    (saved.activeVersion && last.versionId !== saved.activeVersion.id) || last.revision !== saved.revision)
  const scanned = run.run?.stats?.progress?.scanned
  const kindErrors = kind ? nf.validation.kindErrors[kind.id] ?? [] : []
  const docErrors = nf.validation.errors

  return (
    <div className={styles.wrap}>
      <div className={styles.header}>
        <div className={styles.headerRow}>
          <SlidersHorizontal size={14} />
          <span className={styles.label}>{t('graph.nodeFilters.mode')}</span>
          <ModeToggle mode={nf.draftMode} onChange={m => void changeMode(m)} disabled={run.running} />
          <PresetMenu
            disabled={run.running || nf.saving}
            saveBlockedReason={nf.errors.length ? t('graph.nodeFilters.fixMarkedRulesFirst') : null}
            onSave={() => setPresetSaveOpen(true)}
            onLoad={() => setPresetList('load')}
            onManage={() => setPresetList('manage')}
          />
          <span className={styles.spacer} />
          {nf.appliedPreset && (
            <span
              className={styles.presetApplied}
              title={t('graph.nodeFilters.presetMatchHint').replace('{name}', nf.appliedPreset)}
            >
              <span className={styles.presetAppliedLabel}>{t('graph.nodeFilters.preset')}</span>
              <Check size={12} strokeWidth={3} />
              <span className={styles.presetAppliedName}>{nf.appliedPreset}</span>
            </span>
          )}
          {nf.dirty && <span className={styles.dirty}>{t('graph.nodeFilters.unsavedChanges')}</span>}
          {nf.dirty && (
            <button type="button" className={styles.button} onClick={nf.discard} disabled={nf.saving}>{t('graph.nodeFilters.discard')}</button>
          )}
          <button
            type="button"
            className={styles.button}
            onClick={() => void save()}
            disabled={!nf.dirty || nf.saving || run.running || nf.errors.length > 0}
            title={nf.errors.length ? t('graph.nodeFilters.fixMarkedRulesFirst') : undefined}
          >
            {nf.saving && <Loader2 size={12} className={styles.spin} />} Save
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            onClick={() => setApplyOpen(true)}
            disabled={run.running || nf.saving || nf.errors.length > 0}
          >
            Apply…
          </button>
          <WikiInfoButton target="NodeFilters" />
        </div>
        <div className={styles.headerRow}>
          <ArmedStatus
            armed={saved.applyToScans}
            rules={armedCounts.rules}
            kinds={armedCounts.kinds}
            mode={saved.mode}
            onTurnOff={() => void disarm()}
            busy={busyAction}
          />
        </div>
        {(last || lastFailed) && (
          <div className={styles.headerRow}>
            {last && (
              <span className={styles.lastApply}>
                {t('graph.nodeFilters.lastAppliedToCurrentGraph').replace('{date}', fmtWhen(last.finishedAt ?? last.startedAt))}
                {' · '}{t('graph.nodeFilters.mutedCount').replace('{count}', (last.stats?.totals?.muted ?? 0).toLocaleString())}
                {' · '}{t('graph.nodeFilters.unmutedCount').replace('{count}', (last.stats?.totals?.unmuted ?? 0).toLocaleString())}
              </span>
            )}
            {changedSinceApply && (
              <span className={styles.changedNote}>· {t('graph.nodeFilters.changedSinceApply')}</span>
            )}
            {lastFailed && (
              <span className={styles.changedNote}>
                · {t('graph.nodeFilters.lastApplyStatus').replace('{status}', lastFailed.status).replace('{error}', lastFailed.error ? `: ${lastFailed.error}` : '')}
              </span>
            )}
          </div>
        )}
        {(preview.state === 'unavailable' || preview.result?.partial) && (
          <div className={styles.headerRow}>
            {preview.state === 'unavailable' && (
              <span className={styles.changedNote}>
                {t('graph.nodeFilters.previewUnavailable').replace('{message}', preview.message)}{' '}
                <button type="button" className={styles.linkButton} onClick={preview.retry}>{t('graph.nodeFilters.retry')}</button>
              </span>
            )}
            {preview.result?.partial && <span className={styles.lastApply}>{t('graph.nodeFilters.partialCounts')}</span>}
          </div>
        )}
        {run.running && (
          <div className={styles.progress} role="status">
            <Loader2 size={13} className={styles.spin} />
            {t('graph.nodeFilters.applyingProgress')}{typeof scanned === 'number' ? ` ${t('graph.nodeFilters.nodesChecked').replace('{count}', scanned.toLocaleString())}` : ''}
          </div>
        )}
        {docErrors.length > 0 && (
          <div className={`${styles.banner} ${styles.bannerWarn}`} role="alert">
            <ul className={styles.errorList}>{docErrors.map(e => <li key={e}>{e}</li>)}</ul>
          </div>
        )}
      </div>

      <div className={styles.body}>
        <KindRail
          catalog={catalog}
          kinds={kinds}
          doc={nf.draft}
          active={nf.validation.activeKinds}
          selected={selected}
          onSelect={setSelected}
        />
        {kind ? (
          <KindPanel
            projectId={projectId}
            catalog={catalog}
            kind={kind}
            doc={nf.draft}
            mode={nf.draftMode}
            kindErrors={kindErrors}
            active={nf.validation.activeKinds.includes(kind.id)}
            preview={preview.result?.kinds?.[kind.id] ?? null}
            previewState={preview.state}
            partial={!!preview.result?.partial}
            exemptions={saved.exemptionCounts[kind.graph_label] ?? 0}
            focusRuleId={focus?.kind === kind.id ? focus.ruleId : undefined}
            disabled={run.running}
            onChange={nf.setDraft}
            onClearExemptions={label => void clearExemptions(label)}
          />
        ) : (
          <section className={styles.panel} aria-label={t('graph.nodeFilters.lockedKinds')}>
            <h3 className={styles.panelTitle}>{t('graph.nodeFilters.locked')}</h3>
            {catalog.locked.map(l => (
              <p key={l.label} className={styles.note}><strong>{l.label}</strong>: {l.reason}</p>
            ))}
            <h3 className={styles.panelTitle}>{t('graph.nodeFilters.laterPhases')}</h3>
            {catalog.planned.map(p => (
              <p key={p.id} className={styles.note}>
                <strong>{p.label}</strong>: {p.behaviour === 'finding' ? 'mute' : p.behaviour}, phase {p.phase}
              </p>
            ))}
          </section>
        )}
      </div>

      <ApplyModal
        isOpen={applyOpen}
        onClose={() => setApplyOpen(false)}
        projectId={projectId}
        catalog={catalog}
        mode={nf.draftMode}
        rules={nf.draft}
        ruleCount={draftCounts.rules}
        dirty={nf.dirty}
        isViewingPastVersion={isViewingPastVersion}
        viewedVersionLabel={viewedVersionLabel}
        onConfirm={doApply}
      />
      <PresetSaveModal
        isOpen={presetSaveOpen}
        onClose={() => setPresetSaveOpen(false)}
        mode={nf.draftMode}
        rules={nf.draft}
        counts={draftCounts}
      />
      <PresetListModal
        isOpen={presetList !== null}
        mode={presetList ?? 'load'}
        onClose={() => setPresetList(null)}
        onLoad={loadPreset}
      />
    </div>
  )
}

export default NodeFiltersView
