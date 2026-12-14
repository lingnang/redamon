'use client'

import { useEffect, useState } from 'react'
import { Modal } from '@/components/ui'
import { fetchJson, toApiError } from '@/lib/apiError'
import type { AuditEntryView, AuditLogDetail } from '@/lib/authz/auditReader'
import { Person, when } from './AuditRows'
import { valueText } from './auditView'
import pageStyles from '@/app/settings/users/page.module.css'
import styles from './audit.module.css'
import { useI18n } from '@/i18n/I18nProvider'

type Loaded = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; row: AuditLogDetail }

/**
 * One row's details. An audit log row is read again through GET /api/admin/audit/[id], which adds the
 * email it recorded and its `before` and `after` with credentials, tokens, hashes and step-up fields
 * withheld; an act-as or Fireteam row shows what the list already carries.
 */
export function AuditDetails({ entry, onClose }: { entry: AuditEntryView | null; onClose: () => void }) {
  const { t } = useI18n()
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!entry || entry.kind !== 'audit') return
    let live = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch in an effect: opening another row, or Retry, shows the loading state until that row's read answers
    setLoaded({ kind: 'loading' })
    fetchJson<{ row: AuditLogDetail }>(`/api/admin/audit/${encodeURIComponent(entry.id)}`, { cache: 'no-store' }, t('admin.couldNotReadAuditRow'))
      .then(({ row }) => { if (live) setLoaded({ kind: 'ready', row }) })
      .catch((err) => { if (live) setLoaded({ kind: 'error', message: toApiError(err, t('admin.couldNotReadAuditRow')).message }) })
    return () => { live = false }
  }, [entry, attempt])

  if (!entry) return null
  const title = entry.kind === 'audit' ? entry.label : entry.kind === 'act_as' ? entry.label : `${entry.field} ${t('admin.changed')}`
  return (
    <Modal isOpen onClose={onClose} title={title} size="large">
      <dl className={styles.facts}>
        <dt>{t('admin.when')}</dt><dd><time dateTime={entry.at}>{when(entry.at)}</time></dd>
        <dt>{t('admin.rowId')}</dt><dd><code>{entry.id}</code></dd>
        {entry.kind === 'audit' && <LogFacts entry={entry} />}
        {entry.kind === 'act_as' && (
          <>
            <dt>{t('admin.admin')}</dt><dd><Person person={entry.admin} /></dd>
            <dt>{t('admin.accountActedAs')}</dt><dd><Person person={entry.target} /></dd>
            <dt>{t('admin.event')}</dt><dd><code>{entry.event}</code></dd>
            <dt>{t('admin.reason')}</dt><dd>{entry.reason ?? '—'}</dd>
            <dt>{t('admin.duration')}</dt><dd>{entry.durationMinutes !== null ? `${entry.durationMinutes} ${t('admin.minutes')}` : '—'}</dd>
            <dt>{t('admin.endedBy')}</dt><dd>{entry.endedBy ?? '—'}</dd>
            <dt>{t('admin.source')}</dt><dd>{entry.source}</dd>
          </>
        )}
        {entry.kind === 'fireteam' && (
          <>
            <dt>{t('admin.project')}</dt><dd>{entry.project.name ?? '—'} <code>{entry.project.id}</code></dd>
            <dt>{t('admin.setting')}</dt><dd><code>{entry.field}</code></dd>
            <dt>{t('admin.before')}</dt><dd><code>{valueText(entry.oldValue)}</code></dd>
            <dt>{t('admin.after')}</dt><dd><code>{valueText(entry.newValue)}</code></dd>
            <dt>{t('admin.changedBy')}</dt><dd><Person person={entry.user} /></dd>
            <dt>{t('admin.source')}</dt><dd>{entry.source}</dd>
          </>
        )}
      </dl>
      {entry.kind === 'audit' && (
        <section aria-label={t('admin.whatRowRecorded')} className={styles.recorded}>
          {loaded.kind === 'loading' && <p role="status">{t('admin.loadingRowDetails')}</p>}
          {loaded.kind === 'error' && (
            <div className={pageStyles.errorState}>
              <div className={pageStyles.error} role="alert">{loaded.message}</div>
              <button type="button" className={pageStyles.actionButton} onClick={() => setAttempt((n) => n + 1)}>{t('admin.retry')}</button>
            </div>
          )}
          {loaded.kind === 'ready' && (
            <>
              <p className={styles.note}>
                {t('admin.recordedActorEmail')} {loaded.row.actorEmailRecorded ?? t('admin.none')}. {t('admin.sensitiveFieldsWithheld')}
              </p>
              <h3 className={styles.recordedTitle}>{t('admin.before')}</h3>
              <pre className={styles.json}>{loaded.row.before === null ? '—' : JSON.stringify(loaded.row.before, null, 2)}</pre>
              <h3 className={styles.recordedTitle}>{t('admin.after')}</h3>
              <pre className={styles.json}>{loaded.row.after === null ? '—' : JSON.stringify(loaded.row.after, null, 2)}</pre>
            </>
          )}
        </section>
      )}
    </Modal>
  )
}

function LogFacts({ entry }: { entry: Extract<AuditEntryView, { kind: 'audit' }> }) {
  const { t } = useI18n()
  return (
    <>
      <dt>{t('admin.action')}</dt><dd>{entry.label} <code>{entry.action}</code></dd>
      <dt>{t('admin.actor')}</dt><dd><Person person={entry.actor} /></dd>
      <dt>{t('admin.onBehalfOf')}</dt><dd>{entry.onBehalfOf ? <Person person={entry.onBehalfOf} /> : '—'}</dd>
      <dt>{t('admin.target')}</dt><dd>{entry.target.account ? <Person person={entry.target.account} /> : <>{entry.target.type} {entry.target.id && <code>{entry.target.id}</code>}</>}</dd>
      <dt>{t('admin.project')}</dt><dd>{entry.project ? <>{entry.project.name ?? '—'} <code>{entry.project.id}</code></> : '—'}</dd>
      <dt>{t('admin.permissionUsed')}</dt><dd>{entry.permission ? <code>{entry.permission}</code> : '—'}</dd>
      <dt>{t('admin.source')}</dt><dd>{entry.source}</dd>
    </>
  )
}
