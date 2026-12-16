'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bot, Bug, Cog, Eye, FolderOpen, History, Inbox, KeyRound, ListFilter, Loader2, Lock, Plug, Radar, Server,
  Share2, SlidersHorizontal, UserCog, EyeOff, type LucideIcon,
} from 'lucide-react'
import { useAlertModal } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { IdentityLabel } from '@/components/auth/IdentityLabel'
import { ConsoleHeader } from '@/app/admin/ConsoleHeader'
import { readApiError, toApiError } from '@/lib/apiError'
import { AUDIT_GROUP_IDS, type AuditGroup } from '@/lib/authz/auditLabels'
import type { MessageKey } from '@/i18n/messages'
import type { ActivityEvent, ActivityPage, ActivityPerson } from '@/lib/authz/projectActivity'
import styles from './ActivityFeed.module.css'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'denied' }
  | { kind: 'unavailable' }
  | { kind: 'ready'; page: ActivityPage }

type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'violet' | 'cyan'

/** Admin access and acting-as are the rows an owner most needs to spot, so they carry the warning tone. */
const GROUP_LOOK: Record<AuditGroup, { icon: LucideIcon; tone: Tone }> = {
  sharing: { icon: Share2, tone: 'info' },
  oversight: { icon: Eye, tone: 'warning' },
  acting: { icon: UserCog, tone: 'warning' },
  project: { icon: SlidersHorizontal, tone: 'neutral' },
  scans: { icon: Radar, tone: 'success' },
  findings: { icon: Bug, tone: 'danger' },
  agent: { icon: Bot, tone: 'violet' },
  mcp: { icon: Plug, tone: 'cyan' },
  accounts: { icon: KeyRound, tone: 'neutral' },
  platform: { icon: Server, tone: 'neutral' },
  system: { icon: Cog, tone: 'neutral' },
}
const UNKNOWN_LOOK = { icon: History, tone: 'neutral' as Tone }

const TONE_CLASS: Record<Tone, string> = {
  neutral: styles.toneNeutral, info: styles.toneInfo, warning: styles.toneWarning, success: styles.toneSuccess,
  danger: styles.toneDanger, violet: styles.toneViolet, cyan: styles.toneCyan,
}

/** The local calendar day, so rows group by the day the reader lives in, not by UTC. */
const GROUP_KEYS: Record<AuditGroup, MessageKey> = {
  sharing: 'activity.group.sharing',
  oversight: 'activity.group.oversight',
  acting: 'activity.group.acting',
  project: 'activity.group.project',
  scans: 'activity.group.scans',
  findings: 'activity.group.findings',
  agent: 'activity.group.agent',
  mcp: 'activity.group.mcp',
  accounts: 'activity.group.accounts',
  platform: 'activity.group.platform',
  system: 'activity.group.system',
}

function groupLabel(group: AuditGroup, t: (key: MessageKey) => string): string {
  return t(GROUP_KEYS[group])
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function dayLabel(d: Date, now: Date, t: (key: MessageKey) => string, locale: 'en' | 'zh-CN'): string {
  if (dayKey(d) === dayKey(now)) return t('activity.today')
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(d) === dayKey(yesterday)) return t('activity.yesterday')
  return d.toLocaleDateString(locale, {
    weekday: 'long', month: 'long', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}

function byDay(events: ActivityEvent[], t: (key: MessageKey) => string, locale: 'en' | 'zh-CN'): { key: string; label: string; events: ActivityEvent[] }[] {
  const now = new Date()
  const days: { key: string; label: string; events: ActivityEvent[] }[] = []
  for (const event of events) {
    const at = new Date(event.at)
    const key = dayKey(at)
    const last = days[days.length - 1]
    if (last && last.key === key) last.events.push(event)
    else days.push({ key, label: dayLabel(at, now, t, locale), events: [event] })
  }
  return days
}

function Person({ person, t }: { person: ActivityPerson; t: (key: MessageKey) => string }) {
  if (person.deleted || !person.email) {
    return <span className={styles.deleted}>{person.email ? t('activity.deletedAccountEmail').replace('{email}', person.email) : t('activity.deletedAccount')}</span>
  }
  return <IdentityLabel name={person.name} email={person.email} accountType={person.accountType ?? undefined} />
}

function Actor({ event, t }: { event: ActivityEvent; t: (key: MessageKey) => string }) {
  if (event.actor) return <Person person={event.actor} t={t} />
  return <span className={styles.system}>{event.source === 'system' ? t('activity.automatically') : t('activity.noRecordedAccount')}</span>
}

function Row({ event, t, locale }: { event: ActivityEvent; t: (key: MessageKey) => string; locale: 'en' | 'zh-CN' }) {
  const look = event.group ? GROUP_LOOK[event.group] : UNKNOWN_LOOK
  const Icon = look.icon
  const at = new Date(event.at)
  return (
    <li className={`${styles.item} ${TONE_CLASS[look.tone]}`}>
      <span className={styles.marker} aria-hidden="true"><Icon size={15} strokeWidth={1.9} /></span>
      <div className={styles.body}>
        <div className={styles.headline}>
          <span className={styles.label}>{event.label}</span>
          {event.group && <span className={styles.group}>{groupLabel(event.group, t)}</span>}
          {event.source === 'mcp' && <span className={styles.tag}><Plug size={11} aria-hidden="true" />{t('activity.throughMcp')}</span>}
        </div>
        <div className={styles.people}>
          <span className={styles.by}>{t('activity.by')}</span> <Actor event={event} t={t} />
          {event.onBehalfOf && (
            <>
              {' '}<span className={styles.by}>{t('activity.actingAs')}</span> <Person person={event.onBehalfOf} t={t} />
            </>
          )}
          {event.target && (
            <>
              {' '}<span className={styles.by}>{t('activity.with')}</span> <Person person={event.target} t={t} />
            </>
          )}
        </div>
      </div>
      <time className={styles.when} dateTime={event.at} title={at.toLocaleString(locale)}>
        {at.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}
      </time>
    </li>
  )
}

/**
 * The project activity feed (step 4.13; UI-08, AU-07, AU-09): the owner's (and an overseer's) view of
 * who did what on the project, newest first, a page at a time, filtered by group. A refusal is told
 * on the page (who may see it); a failed next page in the app's dialog, keeping the rows shown.
 */
export function ActivityFeed({ projectId }: { projectId: string }) {
  const { t, locale } = useI18n()
  const { alertError } = useAlertModal()
  const [group, setGroup] = useState<AuditGroup | ''>('')
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [loadingMore, setLoadingMore] = useState(false)
  // A slow answer for a group the person has since left must not replace the newer one.
  const generation = useRef(0)

  const url = useCallback((cursor?: string) => {
    const params = new URLSearchParams()
    if (group) params.set('group', group)
    if (cursor) params.set('cursor', cursor)
    const query = params.toString()
    return `/api/projects/${encodeURIComponent(projectId)}/activity${query ? `?${query}` : ''}`
  }, [projectId, group])

  const load = useCallback(async () => {
    const mine = ++generation.current
    setState({ kind: 'loading' })
    try {
      const res = await fetch(url())
      if (mine !== generation.current) return
      if (res.status === 403) return setState({ kind: 'denied' })
      if (res.status === 404) return setState({ kind: 'unavailable' })
      if (!res.ok) return setState({ kind: 'error', message: (await readApiError(res, t('activity.fallback'))).message })
      const page = await res.json() as ActivityPage
      if (mine === generation.current) setState({ kind: 'ready', page })
    } catch (err) {
      if (mine === generation.current) setState({ kind: 'error', message: toApiError(err, t('activity.fallback')).message })
    }
  }, [url, t])

  useEffect(() => {
    void load()
  }, [load])

  const loadMore = async () => {
    if (state.kind !== 'ready' || !state.page.nextCursor) return
    const mine = generation.current
    setLoadingMore(true)
    try {
      const res = await fetch(url(state.page.nextCursor))
      if (!res.ok) throw await readApiError(res, t('activity.fallback'))
      const next = await res.json() as ActivityPage
      setLoadingMore(false)
      if (mine !== generation.current) return
      setState(prev => (prev.kind === 'ready'
        ? { kind: 'ready', page: { ...next, events: [...prev.page.events, ...next.events] } }
        : prev))
    } catch (err) {
      // The button is usable again while the dialog is open: the dialog waits to be dismissed.
      setLoadingMore(false)
      await alertError(toApiError(err, t('activity.fallback')).message, t('activity.loadMoreFailed'))
    }
  }

  const projectName = state.kind === 'ready' ? state.page.project?.name : null
  const events = state.kind === 'ready' ? state.page.events : null
  const days = useMemo(() => (events ? byDay(events, t, locale) : []), [events, t, locale])

  return (
    <section className={styles.feed} aria-labelledby="project-activity-title">
      <ConsoleHeader
        icon={History}
        title={(
          <span id="project-activity-title" className={styles.title}>
            {t('activity.title')}
            {projectName && (
              <>
                {' '}
                <span className={styles.project}><FolderOpen size={14} aria-hidden="true" />{projectName}</span>
              </>
            )}
          </span>
        )}
        lead={t('activity.lead')}
        actions={(
          <div className={styles.filter}>
            <label htmlFor="project-activity-group" className={styles.filterLabel}>
              <ListFilter size={14} aria-hidden="true" />{t('activity.show')}
            </label>
            <select
              id="project-activity-group"
              className={`select ${styles.select}`}
              value={group}
              onChange={e => setGroup(e.target.value as AuditGroup | '')}
            >
              <option value="">{t('activity.all')}</option>
              {AUDIT_GROUP_IDS.map(id => <option key={id} value={id}>{groupLabel(id, t)}</option>)}
            </select>
          </div>
        )}
      />

      <div className={styles.card}>
        {state.kind === 'loading' && (
          <p className={styles.state} role="status">
            <Loader2 size={16} className={styles.spin} aria-hidden="true" />{t('activity.loading')}
          </p>
        )}
        {state.kind === 'error' && (
          <div className={styles.callout}>
            <div className={styles.error} role="alert">{state.message}</div>
            <button type="button" className="secondaryButton" onClick={() => void load()}>{t('activity.retry')}</button>
          </div>
        )}
        {state.kind === 'denied' && (
          <div className={styles.empty}>
            <span className={styles.emptyIcon} aria-hidden="true"><Lock size={20} /></span>
            <p className={styles.emptyTitle} role="alert">
              {t('activity.denied')}
            </p>
          </div>
        )}
        {state.kind === 'unavailable' && (
          <div className={styles.empty}>
            <span className={styles.emptyIcon} aria-hidden="true"><Inbox size={20} /></span>
            <p className={styles.emptyText}>
              {t('activity.unavailable')}
            </p>
            <Link className={styles.emptyLink} href="/projects">{t('activity.backToProjects')}</Link>
          </div>
        )}
        {state.kind === 'ready' && (
          <>
            {state.page.sharesHidden && (
              <div className={styles.notice}>
                <EyeOff size={15} aria-hidden="true" />
                <p>{t('activity.sharesHidden')}</p>
              </div>
            )}
            {state.page.events.length === 0 ? (
              <div className={styles.empty}>
                <span className={styles.emptyIcon} aria-hidden="true"><Inbox size={20} /></span>
                <p className={styles.emptyTitle}>{t('activity.emptyTitle')}</p>
                <p className={styles.emptyText}>{t('activity.emptyText')}</p>
              </div>
            ) : (
              days.map(day => (
                <section key={day.key} className={styles.day} aria-labelledby={`activity-day-${day.key}`}>
                  <h2 id={`activity-day-${day.key}`} className={styles.dayHeading}>
                    <span>{day.label}</span>
                    <span className={styles.dayCount}>{day.events.length} {t(day.events.length === 1 ? 'activity.event' : 'activity.events')}</span>
                  </h2>
                  <ol className={styles.list}>
                    {day.events.map(e => <Row key={e.id} event={e} t={t} locale={locale} />)}
                  </ol>
                </section>
              ))
            )}
            {state.page.events.length > 0 && (
              <div className={styles.footer}>
                <span className={styles.footerCount}>
                  {t(state.page.nextCursor ? 'activity.showing' : 'activity.showingAll')} {state.page.events.length} {t(state.page.events.length === 1 ? 'activity.event' : 'activity.events')}
                </span>
                {state.page.nextCursor && (
                  <button type="button" className="secondaryButton" onClick={() => void loadMore()} disabled={loadingMore}>
                    {loadingMore ? t('activity.loadingMore') : t('activity.loadMore')}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}

export default ActivityFeed
