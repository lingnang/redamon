'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Modal, useAlertModal } from '@/components/ui'
import { ApiError, errorMessage, readApiError, toApiError } from '@/lib/apiError'
import { useI18n } from '@/i18n/I18nProvider'

interface RecordingSummary {
  hasCookie: boolean
  hasBearer: boolean
  authType?: string
  extraHeaderNames: string[]
  hosts: string[]
}
interface RecordingSessionView {
  id: string
  state: string
  scopeHosts: string[]
  expiresAt: string
  observedCount: number
  lastError: string | null
}

const PROXY_ADDR = '127.0.0.1:8888'

/** A recording route's JSON, or an ApiError whose message carries the code and status (a proxy's HTML page too). */
async function callRecording<T>(url: string, init: RequestInit | undefined, fallback: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, init)
  } catch (err) {
    throw toApiError(err, fallback)
  }
  if (!res.ok) throw await readApiError(res, fallback)
  try {
    return await res.json() as T
  } catch {
    throw new ApiError({ reason: fallback, status: res.status, code: 'invalid_json' })
  }
}

export function RecordingModal({ isOpen, onClose, projectId, onSaved }: {
  isOpen: boolean
  onClose: () => void
  projectId: string
  onSaved?: () => void
}) {
  const { t } = useI18n()
  const { alertError } = useAlertModal()
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'stopped' | 'saving'>('idle')
  const [session, setSession] = useState<RecordingSessionView | null>(null)
  const [summary, setSummary] = useState<RecordingSummary | null>(null)
  const [blocked, setBlocked] = useState<string | null>(null)
  // The live counter's last poll failed: the count on screen may be behind.
  const [stale, setStale] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null } }

  const start = useCallback(async () => {
    setPhase('starting'); setBlocked(null); setSummary(null)
    try {
      const json = await callRecording<{ session: RecordingSessionView }>(
        `/api/projects/${projectId}/recording/start`, { method: 'POST' }, t('traffic.recording.startFailed'))
      setSession(json.session)
      setPhase('recording')
    } catch (err) { setBlocked(errorMessage(err, t('traffic.recording.startFallback'))); setPhase('idle') }
  }, [projectId, t])

  // Polling stops only once the stop succeeded: a refused stop leaves the
  // recording live, and its counter must keep moving.
  const stop = useCallback(async () => {
    try {
      const json = await callRecording<{ session: RecordingSessionView | null; summary: RecordingSummary | null }>(
        `/api/projects/${projectId}/recording/stop`, { method: 'POST' }, t('traffic.recording.stopFailed'))
      stopPolling()
      setSession(json.session)
      setSummary(json.summary)
      setPhase('stopped')
    } catch (err) { alertError(errorMessage(err, t('traffic.recording.stopFallback'))) }
  }, [projectId, alertError, t])

  const commit = useCallback(async (save: boolean) => {
    setPhase('saving')
    try {
      await callRecording(`/api/projects/${projectId}/recording/commit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ save }),
      }, t('traffic.recording.saveFailed'))
      onSaved?.()
      onClose()
    } catch (err) { alertError(errorMessage(err, t('traffic.recording.saveFallback'))); setPhase('stopped') }
  }, [projectId, onClose, onSaved, alertError, t])

  // Poll the live counter while recording so "nothing captured yet" is visible (G4).
  useEffect(() => {
    if (phase !== 'recording') return
    pollRef.current = setInterval(async () => {
      try {
        const json = await callRecording<{ session: RecordingSessionView | null; summary: RecordingSummary | null }>(
          `/api/projects/${projectId}/recording/status`, undefined, t('traffic.recording.counterFailed'))
        setStale(null)
        if (json.session) { setSession(json.session); setSummary(json.summary) }
      } catch (err) { setStale(errorMessage(err, t('traffic.recording.counterFallback'))) }
    }, 3000)
    return stopPolling
  }, [phase, projectId, t])

  // Closing resets the modal (while rendering, so it reopens clean) and stops the live counter.
  const [wasOpen, setWasOpen] = useState(isOpen)
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen)
    if (!isOpen) { setPhase('idle'); setSession(null); setSummary(null); setBlocked(null); setStale(null) }
  }
  useEffect(() => { if (!isOpen) stopPolling() }, [isOpen])

  // Closing the modal must end the recording. Without this the session stays
  // active server-side until its 30-minute TTL: the proxy keeps tagging the
  // operator's browsing and every other project is refused the single global
  // recording slot, while the UI shows nothing at all.
  const handleClose = useCallback(() => {
    if (phase === 'recording' || phase === 'starting') {
      stopPolling()
      void fetch(`/api/projects/${projectId}/recording/stop`, { method: 'POST' }).catch(() => {})
    }
    onClose()
  }, [phase, projectId, onClose])

  const captured = summary && (summary.hasCookie || summary.hasBearer || summary.extraHeaderNames.length > 0)

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="large" title={t('traffic.recording.title')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '75vh', overflowY: 'auto', paddingRight: 6 }}>
        <p style={{ margin: 0, color: 'var(--text-tertiary)', fontSize: 13 }}>
          {t('traffic.recording.intro')}
        </p>

        {/* The proxy gate is the usual reason a recording captures nothing: the
            modal happily starts, the operator logs in, and no request is ever
            tagged. State the prerequisite before the steps, not after. */}
        <p style={{
          margin: 0, fontSize: 12, color: 'var(--text-secondary)',
          borderLeft: '3px solid #7aa2f7', paddingLeft: 10,
        }}>
          <strong>{t('traffic.recording.beforeStart')}</strong> {t('traffic.recording.beforeStartBody')} <strong>{t('nav.settings')} → TrafficMind</strong> {t('traffic.recording.admin')} <strong>{t('traffic.recording.httpCapture')}</strong>{t('traffic.recording.forProject')}
        </p>

        <div style={{ background: 'var(--bg-secondary, rgba(255,255,255,0.03))', borderRadius: 8, padding: 12, fontSize: 13 }}>
          <div>{t('traffic.recording.proxyStep')} <strong>{PROXY_ADDR}</strong></div>
          <div>
            {t('traffic.recording.caStep')} <a href="http://mitm.it" target="_blank" rel="noreferrer">http://mitm.it</a> {t('traffic.recording.installCa')}
          </div>
          <div>{t('traffic.recording.loginStep')}</div>
          <div>{t('traffic.recording.stopStep')} <strong>{t('traffic.recording.stop')}</strong>.</div>
          <p style={{ marginTop: 8, color: '#e0af68', fontSize: 12 }}>
            {t('traffic.recording.safetyNote')}
          </p>
        </div>

        {blocked && <p style={{ color: '#f7768e', fontSize: 13, margin: 0 }}>{blocked}</p>}

        {phase === 'recording' && session && (
          <div style={{ fontSize: 13 }}>
            <span style={{ color: '#e0af68' }}>{t('traffic.recording.recording')}</span>{' '}
            {t('traffic.recording.capturedRequests').replace('{count}', String(session.observedCount))}{session.observedCount === 0 ? t('traffic.recording.waitingForLogin') : ''}.
            {session.lastError && <div style={{ color: '#f7768e' }}>{session.lastError}</div>}
            {stale && <div style={{ color: 'var(--text-tertiary)', fontSize: 12 }} role="status">{stale}; {t('traffic.recording.staleCount')}</div>}
          </div>
        )}

        {phase === 'stopped' && (
          <div style={{ fontSize: 13 }}>
            {captured ? (
              <>
                <div style={{ color: '#9ece6a' }}>{t('traffic.recording.capturedSession')}</div>
                <ul style={{ margin: '6px 0' }}>
                  {summary!.hasCookie && <li>{t('traffic.recording.cookieSet')}</li>}
                  {summary!.hasBearer && <li>{t('traffic.recording.bearerSet')}</li>}
                  {summary!.extraHeaderNames.map(n => <li key={n}>{t('traffic.recording.headerSet').replace('{name}', n)}</li>)}
                  {summary!.hosts.length > 0 && <li>{t('traffic.recording.hosts')} {summary!.hosts.join(', ')}</li>}
                </ul>
              </>
            ) : (
              <div style={{ color: '#f7768e' }}>{t('traffic.recording.noLogin')}</div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          {phase === 'idle' && <button className="primaryButton" type="button" onClick={start}>{t('traffic.recording.start')}</button>}
          {phase === 'starting' && <button className="primaryButton" type="button" disabled>{t('traffic.recording.starting')}</button>}
          {phase === 'recording' && <button className="primaryButton" type="button" onClick={stop}>{t('traffic.recording.stop')}</button>}
          {phase === 'stopped' && (
            <>
              <button className="secondaryButton" type="button" onClick={() => commit(false)}>{t('traffic.recording.discard')}</button>
              {captured && <button className="primaryButton" type="button" onClick={() => commit(true)}>{t('traffic.recording.save')}</button>}
            </>
          )}
          {phase === 'saving' && <button className="primaryButton" type="button" disabled>{t('traffic.recording.saving')}</button>}
        </div>
      </div>
    </Modal>
  )
}
