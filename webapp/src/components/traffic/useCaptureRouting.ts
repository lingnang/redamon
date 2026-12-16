'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/ui'
import { ApiError, errorMessage, toApiError } from '@/lib/apiError'
import { announceProjectWrite, versionOf } from '@/lib/projectVersion'
import { STALE_FIELD_NOTICE, saveProjectFields } from '@/lib/projectFieldSave'
import { PROJECT_READ_FAILED, fetchProjectRow } from '@/hooks/useProjectRow'
import { useI18n } from '@/i18n/I18nProvider'

/** The switch's words for a failed read; a reason the server gave is kept. */
function readFailureText(err: unknown, fallback: string): string {
  const failure = toApiError(err, fallback)
  return failure.reason === PROJECT_READ_FAILED ? new ApiError({ ...failure, reason: fallback }).message : failure.message
}

/**
 * One project's TrafficMind capture routing (`captureProxyEnabled`), read and written the one way:
 * a single-field PUT /api/projects/[id] carrying the row's `updatedAt` as it was read, so a value
 * someone else changed meanwhile is refused and shown as it is now (step 5.2). The settings matrix's
 * switches and the TrafficMind page's Enable/Disable button both go through here, so they have the
 * same effect, the same toasts and the same stale-row handling.
 *
 * `initialEnabled` (with `initialVersion`) lets a caller that already read the row skip the read.
 * A failed read leaves `enabled` null and says why in `loadError`: it is never shown as "off".
 */
export function useCaptureRouting({ projectId, projectName, initialEnabled, initialVersion }: {
  projectId: string
  projectName?: string | null
  initialEnabled?: boolean
  initialVersion?: string | null
}) {
  const { t } = useI18n()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [enabled, setEnabled] = useState<boolean | null>(initialEnabled === undefined ? null : initialEnabled)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const versionRef = useRef<string | null>(versionOf(initialVersion))

  useEffect(() => {
    setLoadError(null)
    if (initialEnabled !== undefined) {
      setEnabled(initialEnabled)
      versionRef.current = versionOf(initialVersion)
      return
    }
    let cancelled = false
    setEnabled(null)
    if (!projectId) return
    // Read now, not from the cache: the switch is copied into state here, so a cached row would stay
    // on screen after MCP or another tab turned capture on or off. Every reader of the row gets it.
    fetchProjectRow(queryClient, projectId)
      .then((p) => {
        if (cancelled) return
        setEnabled(!!p.captureProxyEnabled)
        versionRef.current = versionOf(p.updatedAt)
      })
      .catch((err) => { if (!cancelled) setLoadError(readFailureText(err, t('traffic.captureReadFailed'))) })
    return () => { cancelled = true }
  }, [projectId, initialEnabled, initialVersion, queryClient, t])

  const setCapture = useCallback(async (next: boolean) => {
    if (saving || !projectId) return
    const prev = enabled
    setEnabled(next)
    setSaving(true)
    try {
      const saved = await saveProjectFields(projectId, { captureProxyEnabled: next }, versionRef.current, t('traffic.captureSaveFailed'))
      if (!saved.ok) {
        toast.warning(t('traffic.captureStale'))
        const row = await fetchProjectRow(queryClient, projectId).catch(() => null)
        setEnabled(row ? !!row.captureProxyEnabled : prev ?? false)
        if (row) versionRef.current = versionOf(row.updatedAt)
        return
      }
      versionRef.current = saved.version ?? versionRef.current
      // ProjectProvider's summary (the version the graph header saves with) takes the row.
      announceProjectWrite(projectId, saved.version, saved.row)
      toast.success(`${t(next ? 'traffic.captureEnabled' : 'traffic.captureDisabled')}${projectName ? `：${projectName}` : ''}`)
    } catch (err) {
      setEnabled(prev ?? false)
      toast.error(errorMessage(err, t('traffic.captureSaveFailed')))
    } finally {
      setSaving(false)
    }
  }, [saving, projectId, projectName, enabled, toast, queryClient, t])

  return { enabled, loadError, saving, setCapture }
}
