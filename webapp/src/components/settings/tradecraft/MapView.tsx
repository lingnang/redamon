'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { ExternalLink, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal/Modal'
import { ApiError, toApiError } from '@/lib/apiError'
import {
  tradecraftClient, type CurateOp, type MapEntryView, type MapStatus, type PageTextView, type ReadNowResult,
} from '@/lib/tradecraft/client'
import { failureText } from '@/components/settings/failureText'
import css from './mapView.module.css'
import tc from './tradecraft.module.css'

export interface MapViewResource {
  id: string
  name: string
  url: string
  storageMode: string
}

export const READ_ONLY_NOTE = 'Read-only: pins, blocks, renames and restores are made in Global Settings > Tradecraft.'
export const BLOCK_NOTE = 'Their stored text is deleted now, and a refresh never adds them back.'
export const READ_NOW_NOTE = 'Downloaded now the way the agent reads it; nothing is kept.'

type Load =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'error'; text: string }
  | { kind: 'denied'; text: string }

type Viewing = {
  entry: MapEntryView
  page?: PageTextView
  read?: ReadNowResult
  busy: boolean
  error: string
}

type Confirming =
  | { kind: 'selected'; urls: string[] }
  | { kind: 'matching'; count: number; changed?: string }

const TABS: ReadonlyArray<[MapStatus, MessageKey]> = [['kept', 'tradecraft.map.kept'], ['dropped', 'tradecraft.map.droppedTab'], ['blocked', 'tradecraft.map.blockedTab']]

/** Only a web address becomes a link: a map entry is page data, and a `javascript:` one must never run. */
function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

function fetchedText(iso: string | null, t: (key: MessageKey) => string): string {
  if (!iso) return t('tradecraft.map.dateUnknown')
  const d = new Date(iso)
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : t('tradecraft.map.dateUnknown')
}

/**
 * The Map view of a resource (§6.10): its map searched by title or URL, the count, each entry's
 * source, tags and one-line description; View shows the page's text exactly as the agent reads it,
 * always as plain text in a `<pre>` (nothing in it runs); Open on the site opens a new tab; Read
 * now downloads it once and keeps nothing. Curation: Pin a URL, Block one, the ticked ones or all
 * matching the search (the confirmation shows the count, and a changed count is refused and shown
 * again), the Blocked filter with Unblock, Rename, the Dropped filter with Restore. `readOnly` (a
 * project's Pages, §3.4) keeps search, tags, descriptions, View, Open and Read now only.
 */
export function MapView({ userId, resource, readOnly = false, onClose }: {
  userId: string
  resource: MapViewResource
  readOnly?: boolean
  onClose: () => void
}) {
  const { t } = useI18n()
  const [status, setStatus] = useState<MapStatus>('kept')
  const [queryDraft, setQueryDraft] = useState('')
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [entries, setEntries] = useState<MapEntryView[]>([])
  const [total, setTotal] = useState(0)
  const [cursor, setCursor] = useState<string | null>(null)
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [moreBusy, setMoreBusy] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [viewing, setViewing] = useState<Viewing | null>(null)
  const [renaming, setRenaming] = useState<{ url: string; title: string } | null>(null)
  const [pinDraft, setPinDraft] = useState('')
  const [confirming, setConfirming] = useState<Confirming | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [reloadToken, setReloadToken] = useState(0)

  const read = useCallback(async (after: string | null) => {
    return tradecraftClient.map(userId, resource.id, { query: query || undefined, status, tag: tag || undefined, cursor: after })
  }, [userId, resource.id, query, status, tag])

  useEffect(() => {
    let live = true
    setLoad({ kind: 'loading' })
    setSelected(new Set())
    read(null)
      .then(page => {
        if (!live) return
        setEntries(page.entries)
        setTotal(page.total)
        setCursor(page.nextCursor)
        setLoad({ kind: 'ready' })
      })
      .catch(e => {
        if (!live) return
        const denied = e instanceof ApiError && (e.status === 401 || e.status === 403)
        setLoad({ kind: denied ? 'denied' : 'error', text: failureText(t('tradecraft.map.loadFailed'), e) })
      })
    return () => { live = false }
  }, [read, reloadToken, t])

  const reload = () => setReloadToken(t => t + 1)

  const more = async () => {
    if (!cursor) return
    setMoreBusy(true)
    try {
      const page = await read(cursor)
      setEntries(prev => [...prev, ...page.entries])
      setTotal(page.total)
      setCursor(page.nextCursor)
    } catch (e) {
      setActionError(toApiError(e, t('tradecraft.map.loadFailed')).message)
    } finally {
      setMoreBusy(false)
    }
  }

  const switchTab = (next: MapStatus) => {
    setStatus(next)
    setViewing(null)
    setConfirming(null)
    setNotice('')
    setActionError('')
  }

  const search = (e: FormEvent) => {
    e.preventDefault()
    setQuery(queryDraft.trim())
    setConfirming(null)
  }

  /** Runs one operation; a refusal is shown in its own words, a success re-reads the list. */
  const run = async (op: CurateOp, done: (count: number) => string): Promise<boolean> => {
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      const { count } = await tradecraftClient.curate(userId, resource.id, op)
      setNotice(done(count))
      setConfirming(null)
      setRenaming(null)
      setViewing(null)
      reload()
      return true
    } catch (e) {
      const err = toApiError(e, t('tradecraft.map.changeFailed'))
      if (op.op === 'block' && 'matching' in op && err.code === 'count_changed' && typeof err.body?.count === 'number') {
        // A refresh changed what the search matches: the person confirms the new count.
        setConfirming({ kind: 'matching', count: err.body.count, changed: err.reason })
        reload()
      } else {
        setActionError(err.message)
      }
      return false
    } finally {
      setBusy(false)
    }
  }

  const pages = (count: number) => count === 1 ? t('tradecraft.map.pageOne') : t('tradecraft.map.pagesMany').replace('{count}', count.toLocaleString())

  const blockOne = (e: MapEntryView) => run({ op: 'block', urls: [e.url] }, () => t('tradecraft.map.blockedEntry').replace('{entry}', e.title || e.url))
  const unblock = (urls: string[]) => run({ op: 'unblock', urls }, c => t('tradecraft.map.unblocked').replace('{pages}', pages(c)))
  const restore = (e: MapEntryView) => run({ op: 'restore', url: e.url }, () => t('tradecraft.map.restoredAndPinned').replace('{entry}', e.title || e.url))
  const confirmBlock = () => {
    if (!confirming) return
    if (confirming.kind === 'selected') {
      void run({ op: 'block', urls: confirming.urls }, c => t('tradecraft.map.blockedCount').replace('{pages}', pages(c)))
    } else {
      void run({
        op: 'block',
        matching: { ...(query ? { query } : {}), status: status === 'dropped' ? 'dropped' : 'kept', ...(tag ? { tag } : {}) },
        expectedCount: confirming.count,
      }, c => t('tradecraft.map.blockedCount').replace('{pages}', pages(c)))
    }
  }
  const pin = async (e: FormEvent) => {
    e.preventDefault()
    const url = pinDraft.trim()
    if (!url) return
    if (await run({ op: 'pin', url }, () => t('tradecraft.map.pinnedSuccess'))) setPinDraft('')
  }
  const saveRename = () => {
    if (!renaming) return
    void run({ op: 'rename', url: renaming.url, title: renaming.title.trim() }, () => (renaming.title.trim() ? t('tradecraft.map.renamedSuccess') : t('tradecraft.map.keepOwnTitle')))
  }

  const view = async (entry: MapEntryView) => {
    setViewing({ entry, busy: true, error: '' })
    try {
      const page = await tradecraftClient.page(userId, resource.id, entry.pageId)
      setViewing({ entry, page, busy: false, error: '' })
    } catch (e) {
      setViewing({ entry, busy: false, error: toApiError(e, t('tradecraft.map.readPageFailed')).message })
    }
  }

  const readNow = async (entry: MapEntryView) => {
    setViewing(prev => ({ ...(prev?.entry.url === entry.url ? prev : {}), entry, read: undefined, busy: true, error: '' }))
    try {
      const { result } = await tradecraftClient.readNow(userId, resource.id, entry.pageId)
      setViewing(prev => ({ ...(prev?.entry.url === entry.url ? prev : {}), entry, read: result, busy: false, error: '' }))
    } catch (e) {
      setViewing(prev => ({ ...(prev?.entry.url === entry.url ? prev : {}), entry, busy: false, error: toApiError(e, t('tradecraft.map.readNowFailed')).message }))
    }
  }

  const toggle = (url: string, on: boolean) => setSelected(prev => {
    const next = new Set(prev)
    if (on) next.add(url)
    else next.delete(url)
    return next
  })

  const sources = [...new Set(entries.map(e => e.source).filter(Boolean))]
  const curating = !readOnly
  const tabs = readOnly ? TABS.slice(0, 1) : TABS

  return (
    // React events bubble along the component tree through the portal: an Escape that closed this
    // view must not also close the window it was opened from (the chat drawer's, a form).
    <div onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}>
      <Modal isOpen onClose={onClose} title={t('tradecraft.map.title').replace('{name}', resource.name)} size="large">
        <div data-testid="tc-map-view">
          {readOnly && <p className={css.hint}>{t('tradecraft.map.readOnlyNote')}</p>}
          <div className={css.toolbar}>
            {tabs.length > 1 && (
              <div className={css.tabs} role="group" aria-label={t('tradecraft.map.whichPages')}>
                {tabs.map(([id, label]) => (
                  <button key={id} type="button" className={css.tab} aria-pressed={status === id} onClick={() => switchTab(id)}>{t(label)}</button>
                ))}
              </div>
            )}
            <form className={css.grow} onSubmit={search} role="search" style={{ display: 'flex', gap: 6 }}>
              <input
                className="textInput" aria-label={t('tradecraft.map.searchLabel')} placeholder={t('tradecraft.map.searchPlaceholder')}
                value={queryDraft} onChange={e => setQueryDraft(e.target.value)} maxLength={200}
              />
              <button type="submit" className="secondaryButton">{t('tradecraft.map.search')}</button>
            </form>
            {tag && (
              <button type="button" className={css.chip} onClick={() => setTag('')} aria-label={t('tradecraft.map.clearTag').replace('{tag}', tag)}>{t('tradecraft.map.tagPrefix')} {tag} ×</button>
            )}
          </div>

          {curating && status === 'kept' && (
            <form className={css.toolbar} onSubmit={pin}>
              <input
                className={`textInput ${css.grow}`} aria-label={t('tradecraft.map.pinUrl')} placeholder={t('tradecraft.map.pinPlaceholder')}
                value={pinDraft} onChange={e => setPinDraft(e.target.value)} maxLength={2048}
              />
              <button type="submit" className="secondaryButton" disabled={busy || !pinDraft.trim()}>{t('tradecraft.map.pin')}</button>
            </form>
          )}

          {load.kind === 'ready' && (
            <div className={css.toolbar}>
              <span className={css.count} data-testid="tc-map-count">
                {pages(total)}{query || tag ? t('tradecraft.map.matchSuffix') : ''}{sources.length > 0 ? ` · ${t('tradecraft.map.from')} ${sources.join(', ')}` : ''}
              </span>
              {curating && status !== 'blocked' && (
                <>
                  <button
                    type="button" className="secondaryButton" disabled={busy || selected.size === 0}
                    onClick={() => setConfirming({ kind: 'selected', urls: [...selected] })}
                  >
                    {t('tradecraft.map.blockSelected').replace('{count}', String(selected.size))}
                  </button>
                  {(query || tag) && (
                    <button
                      type="button" className="secondaryButton" disabled={busy || total === 0}
                      onClick={() => setConfirming({ kind: 'matching', count: total })}
                    >
                      {t('tradecraft.map.blockAllMatching')}
                    </button>
                  )}
                </>
              )}
              {curating && status === 'blocked' && (
                <button type="button" className="secondaryButton" disabled={busy || selected.size === 0} onClick={() => void unblock([...selected])}>
                  {t('tradecraft.map.unblockSelected').replace('{count}', String(selected.size))}
                </button>
              )}
            </div>
          )}

          {confirming && (
            <div className={css.confirm} role="alertdialog" aria-label={t('tradecraft.map.confirmBlockLabel')}>
              {confirming.kind === 'matching' && confirming.changed && <span className={css.error}>{confirming.changed}.</span>}
              <span>
                {t('tradecraft.map.confirmBlock').replace('{pages}', pages(confirming.kind === 'selected' ? confirming.urls.length : confirming.count)).replace('{matching}', confirming.kind === 'matching' ? t('tradecraft.map.matchingFilter').replace('{filter}', [query, tag && `${t('tradecraft.map.tagPrefix')} ${tag}`].filter(Boolean).join(', ')) : '').replace('{note}', t('tradecraft.map.blockNote'))}
              </span>
              <button type="button" className="secondaryButton" onClick={() => setConfirming(null)} disabled={busy}>{t('tradecraft.map.cancel')}</button>
              <button type="button" className="primaryButton" onClick={confirmBlock} disabled={busy}>
                {busy && <Loader2 size={12} className={tc.spin} />} {t('tradecraft.map.block')}
              </button>
            </div>
          )}
          {notice && <div className={css.notice} role="status">{notice}</div>}
          {actionError && <div className={css.error} role="alert">{actionError}</div>}

          {load.kind === 'loading' && <div className={tc.state}>{t('tradecraft.map.loading')}</div>}
          {load.kind === 'denied' && <div className={tc.state} role="alert">{t('tradecraft.map.cannotSeeMap').replace('{reason}', load.text)}</div>}
          {load.kind === 'error' && (
            <div className={tc.state} role="alert">
              {load.text}.{' '}<button type="button" className="textButton" onClick={reload}>{t('tradecraft.map.retry')}</button>
            </div>
          )}
          {load.kind === 'ready' && entries.length === 0 && (
            <div className={tc.state}>
              {query || tag ? t('tradecraft.map.noPageMatches')
                : status === 'blocked' ? t('tradecraft.map.noPageBlocked')
                  : status === 'dropped' ? t('tradecraft.map.focusDroppedNoPage')
                    : t('tradecraft.map.noPagesYet')}
            </div>
          )}
          {load.kind === 'ready' && entries.length > 0 && (
            <ul className={css.entries}>
              {entries.map(e => (
                <li key={e.url} className={css.entry} data-entry={e.url}>
                  {curating && (
                    <input
                      type="checkbox" className="checkbox" aria-label={t('tradecraft.map.selectEntry').replace('{entry}', e.title || e.url)} checked={selected.has(e.url)}
                      onChange={ev => toggle(e.url, ev.target.checked)}
                    />
                  )}
                  <div className={css.entryBody}>
                    {renaming?.url === e.url ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          className="textInput" aria-label={t('tradecraft.map.newTitle')} value={renaming.title} maxLength={300}
                          onChange={ev => setRenaming({ url: e.url, title: ev.target.value })}
                        />
                        <button type="button" className="primaryButton" onClick={saveRename} disabled={busy}>{t('tradecraft.map.saveTitle')}</button>
                        <button type="button" className="secondaryButton" onClick={() => setRenaming(null)} disabled={busy}>{t('tradecraft.map.cancel')}</button>
                      </div>
                    ) : (
                      <span className={css.entryTitle}>{e.title || t('tradecraft.map.noTitle')}{e.renamed && <span className={css.hint}> {t('tradecraft.map.renamed')}</span>}</span>
                    )}
                    <span className={css.entryUrl}>{e.url}</span>
                    <div className={css.entryMeta}>
                      {e.pageId && <span>{e.pageId}</span>}
                      {e.source && <span>{t('tradecraft.map.sourcePrefix')} {e.source}</span>}
                      {e.pinned && <span className={tc.badge}>{t('tradecraft.map.pinned')}</span>}
                      {e.stored && <span className={tc.badge}>{t('tradecraft.map.stored')}</span>}
                      {[...e.topics, ...e.kinds, ...e.technologies].map(tagValue => (
                        <button key={tagValue} type="button" className={css.chip} onClick={() => setTag(tagValue)} aria-label={t('tradecraft.map.filterByTag').replace('{tag}', tagValue)}>{tagValue}</button>
                      ))}
                    </div>
                    {e.description && <span className={css.count}>{e.description}</span>}
                    {e.status === 'dropped' && <span className={css.hint}>{t('tradecraft.map.droppedReason').replace('{reason}', e.reason || '')}</span>}
                    <div className={css.actions}>
                      {e.pageId && <button type="button" className="secondaryButton" onClick={() => void view(e)}>{t('tradecraft.map.view')}</button>}
                      {isWebUrl(e.url) && (
                        <a className="secondaryButton" href={e.url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink size={12} /> {t('tradecraft.map.openOnSite')}
                        </a>
                      )}
                      {e.pageId && status !== 'blocked' && (
                        <button type="button" className="secondaryButton" onClick={() => void readNow(e)}>{t('tradecraft.map.readNow')}</button>
                      )}
                      {curating && status === 'kept' && (
                        <button type="button" className="secondaryButton" onClick={() => setRenaming({ url: e.url, title: e.renamed ? e.title : '' })} disabled={busy}>
                          {t('tradecraft.map.rename')}
                        </button>
                      )}
                      {curating && status !== 'blocked' && (
                        <button type="button" className="secondaryButton" onClick={() => void blockOne(e)} disabled={busy}>{t('tradecraft.map.block')}</button>
                      )}
                      {curating && status === 'dropped' && (
                        <button type="button" className="secondaryButton" onClick={() => void restore(e)} disabled={busy}>{t('tradecraft.map.restore')}</button>
                      )}
                      {curating && status === 'blocked' && (
                        <button type="button" className="secondaryButton" onClick={() => void unblock([e.url])} disabled={busy}>{t('tradecraft.map.unblock')}</button>
                      )}
                    </div>
                    {viewing?.entry.url === e.url && <PagePanel viewing={viewing} storageMode={resource.storageMode} onReadNow={() => void readNow(e)} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {load.kind === 'ready' && cursor && (
            <div style={{ marginTop: 8 }}>
              <button type="button" className="secondaryButton" onClick={() => void more()} disabled={moreBusy}>
                {moreBusy && <Loader2 size={12} className={tc.spin} />} {t('tradecraft.map.loadMore')}
              </button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  )
}

/** What View and Read now answered: always plain text, never rendered as a page. */
function PagePanel({ viewing, storageMode, onReadNow }: { viewing: Viewing; storageMode: string; onReadNow: () => void }) {
  const { t } = useI18n()
  const { page, read, busy, error } = viewing
  return (
    <div data-testid="tc-page-panel">
      {busy && <span className={css.hint}><Loader2 size={12} className={tc.spin} /> {t('tradecraft.map.reading')}</span>}
      {error && <div className={css.error} role="alert">{error}</div>}
      {page && page.blocked && <span className={css.hint}>{t('tradecraft.map.blockedReadHint')}</span>}
      {page && !page.blocked && page.stored && (
        <>
          <span className={css.hint}>{t('tradecraft.map.storedTextNotice').replace('{date}', fetchedText(page.fetchedAt, t))}</span>
          <pre className={css.pageText} data-testid="tc-page-text">{page.text}</pre>
        </>
      )}
      {page && !page.blocked && !page.stored && !read && (
        <span className={css.hint}>
          {storageMode === 'stored' ? t('tradecraft.map.notStoredHint') : t('tradecraft.map.liveNoTextHint')}
          {t('tradecraft.map.openOr')}{' '}
          <button type="button" className={tc.linkButton} onClick={onReadNow} disabled={busy}>{t('tradecraft.map.readNow')}</button>.
        </span>
      )}
      {read && (
        <>
          <span className={css.hint}>
            {t('tradecraft.map.readNowNote')}{read.truncated ? t('tradecraft.map.readTruncated') : ''}
            {read.error_code ? t('tradecraft.map.readFailedCode').replace('{code}', read.error_code) : ''}
          </span>
          {!read.error_code && <pre className={css.pageText} data-testid="tc-read-now-text">{read.text}</pre>}
        </>
      )}
    </div>
  )
}
