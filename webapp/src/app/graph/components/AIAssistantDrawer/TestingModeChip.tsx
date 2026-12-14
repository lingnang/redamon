'use client'

/**
 * The drawer's Black-box / White-box chip. The project's source code is managed in Project
 * Settings > Source Code; here a person only switches their own conversation to white-box, which
 * pins the project's current snapshot (the server picks it). The switch is one-way: code knowledge
 * cannot be removed from a session, so going back is refused and the menu says to start a new one.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Code2 } from 'lucide-react'
import { useOptionalAlertModal } from '@/components/ui'
import { readApiError } from '@/lib/apiError'
import styles from './TestingModeChip.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface ModeView {
  mode: 'black_box' | 'white_box'
  enabled?: boolean
  snapshot?: { id: string; label: string; sha7: string; status: string; briefStatus: string } | null
  newerAvailable?: boolean
}

interface CodeStatus {
  enabled: boolean
  current: { label: string; commitSha: string; manifestSha256: string; status: string; briefStatus: string } | null
}

interface Props {
  projectId?: string | null
  sessionId?: string | null
  /** A shared or read-only conversation shows the mode but cannot change it. */
  readOnly?: boolean
}

export function TestingModeChip({ projectId, sessionId, readOnly = false }: Props) {
  // Optional: the bar also renders in tests without the app shell; the chip then cannot switch.
  const modal = useOptionalAlertModal()
  const { t } = useI18n()
  const [mode, setMode] = useState<ModeView | null>(null)
  const [code, setCode] = useState<CodeStatus | null>(null)
  const [open, setOpen] = useState(false)
  const [working, setWorking] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    if (!projectId || !sessionId) return
    const [m, c] = await Promise.all([
      fetch(`/api/projects/${encodeURIComponent(projectId)}/agent-sessions/${encodeURIComponent(sessionId)}/testing-mode`,
        { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`/api/projects/${encodeURIComponent(projectId)}/source-code`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ])
    setMode(m)
    setCode(c)
  }, [projectId, sessionId])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  if (!projectId || !sessionId || !mode || mode.enabled === false) return null

  const white = mode.mode === 'white_box'
  const current = code?.current ?? null
  const ready = current?.status === 'ready'
  const label = current ? `${current.label}@${(current.commitSha || current.manifestSha256).slice(0, 7)}` : ''

  async function switchToWhite() {
    if (!projectId || !sessionId || !modal) return
    const ok = await modal.confirm(
      t('assistant.testingModeConfirm').replace('{label}', label),
      t('assistant.switchToWhiteBoxQuestion'), { confirmLabel: t('assistant.switchToWhiteBox') })
    if (!ok) return
    setWorking(true)
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/agent-sessions/${encodeURIComponent(sessionId)}/testing-mode`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'white_box' }),
      })
      if (!res.ok) await modal.alertError((await readApiError(res, t('assistant.switchToWhiteBoxFailed'))).message, t('assistant.switchToWhiteBoxFailed'))
    } finally {
      setWorking(false)
      setOpen(false)
      void load()
    }
  }

  const building = white && mode.snapshot?.briefStatus === 'building'
  const title = white
    ? `${t('assistant.whiteBox')}：${t('assistant.agentReads')} ${mode.snapshot ? `${mode.snapshot.label}@${mode.snapshot.sha7}` : t('assistant.attachedCode')}`
      + (mode.newerAvailable ? `。${t('assistant.newerCodeStartNew')}` : '')
    : `${t('assistant.blackBox')}：${t('assistant.agentSeesLiveTarget')}`

  return (
    <div className={styles.wrapper} ref={ref}>
      <button type="button" className={`${styles.chip} ${white ? styles.chipWhite : ''}`} title={title}
              onClick={() => setOpen((v) => !v)} data-testid="testing-mode-chip" aria-haspopup="menu" aria-expanded={open}>
        <Code2 size={11} />
        {white
          ? <>{t('assistant.whiteBox')}{mode.snapshot ? ` · ${mode.snapshot.sha7}` : ''} <span className={`${styles.dot} ${building ? styles.dotBuilding : ''}`} /></>
          : t('assistant.blackBox')}
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <button type="button" className={`${styles.item} ${!white ? styles.itemActive : ''}`} role="menuitem"
                  disabled={white} title={white ? t('assistant.cannotSwitchBack') : undefined}>
            {t('assistant.blackBox')} {white ? `（${t('assistant.startNewConversation')}）` : `（${t('assistant.current')}）`}
          </button>
          <button type="button" className={`${styles.item} ${white ? styles.itemActive : ''}`} role="menuitem"
                  disabled={white || readOnly || !ready || working} onClick={() => void switchToWhite()} data-testid="testing-mode-white">
            {t('assistant.whiteBox')} {white ? `（${t('assistant.current')}）` : ready ? `· ${label}` : ''}
          </button>
          {!white && !ready && (
            <span className={styles.hint}>
              {current ? t('assistant.sourceCodeNotReady') : t('assistant.noSourceCode')}{' '}
              <a href={`/projects/${encodeURIComponent(projectId)}/settings?tab=sourcecode`}>{t('assistant.projectSourceCodeSettings')}</a>
            </span>
          )}
          {white && mode.newerAvailable && <span className={styles.hint}>{t('assistant.newerCodeStartNew')}</span>}
          {white && mode.snapshot && (
            <span className={styles.hint}>
              {t('assistant.briefStatus')}：{mode.snapshot.briefStatus === 'ready' ? t('assistant.ready') : mode.snapshot.briefStatus.replace('_', ' ')}。{t('assistant.modeAppliesNextMessage')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
