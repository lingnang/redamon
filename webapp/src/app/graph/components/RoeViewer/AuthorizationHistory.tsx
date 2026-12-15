'use client'

/**
 * What authorized this engagement, and when.
 *
 * Append-only: a later record does not replace an earlier one, it says the
 * engagement continued under a new authority from that moment. So the list is
 * the history, the newest entry is the authority a run today is covered by, and
 * nothing here can edit or remove one.
 *
 * Four states, all of which happen:
 *
 *   loading   the fetch is in flight
 *   error     the fetch failed, which is NOT the same as "no record"
 *   empty     an internal engagement legitimately has none; a third-party one
 *             with none cannot start, and that is worth saying loudly
 *   listed    one or more records
 *
 * The distinction between `error` and `empty` is the one that matters. Rendering
 * a failed fetch as "no records" would tell an operator their third-party
 * engagement is unauthorized when the truth is that nobody asked.
 */
import { useEffect, useState } from 'react'
import { FileCheck } from 'lucide-react'

import { ExternalLink } from '@/components/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { formatApiError, readApiError, toApiError } from '@/lib/apiError'
import styles from './RoeViewer.module.css'

export interface AuthorizationRecord {
  id: string
  documentSha256: string
  documentKind: string
  sourceUrl: string
  programHandle: string | null
  issuedAt: string
  recordedAt: string
  recordedVia: string
  recordedByTokenId: string | null
  summary: string
}

const KIND_LABELS: Record<string, string> = {
  hackerone_program: 'HackerOne program',
  bugcrowd_program: 'Bugcrowd program',
  roe_document: 'Rules of Engagement document',
  internal_ticket: 'Internal ticket',
  other: 'Other',
}

const VIA_LABELS: Record<string, string> = {
  mcp: 'recorded by an agent over MCP',
  ui: 'recorded in the app',
  import: 'copied in with an imported project',
}

function kindLabel(kind: string, t: (key: any) => string): string {
  switch (kind) {
    case 'hackerone_program': return t('graph.roe.authorization.kind.hackerone')
    case 'bugcrowd_program': return t('graph.roe.authorization.kind.bugcrowd')
    case 'roe_document': return t('graph.roe.authorization.kind.roe')
    case 'internal_ticket': return t('graph.roe.authorization.kind.ticket')
    case 'other': return t('graph.roe.authorization.kind.other')
    default: return kind
  }
}

function viaLabel(via: string, t: (key: any) => string): string {
  switch (via) {
    case 'mcp': return t('graph.roe.authorization.via.mcp')
    case 'ui': return t('graph.roe.authorization.via.ui')
    case 'import': return t('graph.roe.authorization.via.import')
    default: return via
  }
}

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}


export function AuthorizationHistory({
  projectId,
  engagementKind,
  currentDocumentSha256,
}: {
  projectId: string
  engagementKind?: string
  /** digestScopeDocument of the current RoE text, when the stored parse records it. */
  currentDocumentSha256?: string | null
}) {
  const { t } = useI18n()
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading')
  const [records, setRecords] = useState<AuthorizationRecord[]>([])
  const [failure, setFailure] = useState<string | null>(null)

  const [loadedFor, setLoadedFor] = useState(projectId)
  if (loadedFor !== projectId) {
    setLoadedFor(projectId)
    if (projectId) setState('loading')
  }

  useEffect(() => {
    if (!projectId) return
    let cancelled = false
    fetch(`/api/projects/${projectId}/authorizations`)
      .then(async r => {
        if (!r.ok) throw await readApiError(r, t('graph.roe.authorization.readFailed'))
        return r.json()
      })
      .then(body => {
        if (cancelled) return
        setRecords(Array.isArray(body.authorizations) ? body.authorizations : [])
        setState('ready')
      })
      .catch(err => {
        if (cancelled) return
        // The panel's own sentence, which says what a failure means here, with the cause.
        const { code, status } = toApiError(err, t('graph.roe.authorization.readFailed'))
        setFailure(formatApiError({ reason: t('graph.roe.authorization.readFailed'), code, status }))
        setState('error')
      })
    return () => { cancelled = true }
  }, [projectId, t])

  if (state === 'loading') {
    return <p className={styles.authState}>{t('graph.roe.authorization.loading')}</p>
  }

  if (state === 'error') {
    return (
      <p className={styles.authWarn}>
        {failure ?? t('graph.roe.authorization.readFailed')}{t('graph.roe.authorization.errorHint')}
      </p>
    )
  }

  if (records.length === 0) {
    return engagementKind === 'third_party' ? (
      <p className={styles.authWarn}>
        {t('graph.roe.authorization.noThirdPartyRecord')}
        {' '}<code>attach_engagement_authorization</code>.
      </p>
    ) : (
      <p className={styles.authState}>
        {t('graph.roe.authorization.noInternalRecord')}
      </p>
    )
  }

  // An authorization records ONE document's digest; after a replace the scans
  // run under terms nobody authorized, which the start gate (it counts rows)
  // cannot see.
  const newestRoe = records.find(r => r.documentKind === 'roe_document')
  const mismatch = Boolean(currentDocumentSha256 && newestRoe && newestRoe.documentSha256 !== currentDocumentSha256)

  return (
    <div className={styles.authList}>
      {mismatch && (
        <p className={styles.authWarn} role="status">
          {t('graph.roe.authorization.documentMismatch')}
          {' '}<code>attach_engagement_authorization</code>.
        </p>
      )}
      {records.map((record, index) => (
        <div
          key={record.id}
          className={`${styles.authItem} ${index === 0 ? styles.authCurrent : styles.authSuperseded}`}
        >
          <div className={styles.authHead}>
            <span className={styles.authProgram}>
              {record.programHandle || kindLabel(record.documentKind, t)}
              {index === 0 ? ` · ${t('graph.roe.authorization.current')}` : ''}
            </span>
            <span className={styles.authWhen}>
              {t('graph.roe.authorization.issued')} {formatWhen(record.issuedAt)} · {t('graph.roe.authorization.recorded')} {formatWhen(record.recordedAt)}
            </span>
          </div>
          {record.summary && <span className={styles.authMeta}>{record.summary}</span>}
          <span className={styles.authDigest}>sha256:{record.documentSha256}</span>
          <span className={styles.authMeta}>
            {kindLabel(record.documentKind, t)}
            {' · '}
            {viaLabel(record.recordedVia, t)}
            {record.recordedByTokenId ? ` · token ${record.recordedByTokenId}` : ''}
          </span>
          {record.sourceUrl && (
            <span className={styles.authMeta}>
              {/* An agent holding engagement:authorize supplies this string and
                  nothing constrains its scheme, so it reaches here as untrusted
                  input. ExternalLink renders a non-http(s) value as plain text
                  rather than a link the operator can click. */}
              <ExternalLink href={record.sourceUrl}>{record.sourceUrl}</ExternalLink>
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

export function AuthorizationSectionIcon() {
  return <FileCheck size={15} />
}
