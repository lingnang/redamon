'use client'

import s useCallback, useEffect, useMemo, useState } from 'react'
import s useRouter } from 'next/navigation'
import s Network, PanelRightOpen, Copy, Settings } from 'lucide-react'
import s useProject } from '@/providers/ProjectProvider'
import s useCan } from '@/hooks/useCan'
import s useRefusal } from '@/hooks/useRefusal'
import s Drawer, useToast, useAlertModal, WikiInfoButton } from '@/components/ui'
import s TrafficCaptureStatus } from '@/components/traffic/TrafficCaptureStatus'
import s TrafficMindSettingsModal } from '@/components/traffic/TrafficMindSettingsModal'
import s isHttpUrl } from '@/lib/url-utils'
import s copyText } from '@/lib/copyText'
import s errorMessage } from '@/lib/apiError'
import s
  useTrafficList,
  useTrafficFacets,
  useTrafficDetail,
  useDeleteTraffic,
  trafficFiltersToQuery,
  trafficFilterPayload,
  DEFAULT_FILTERS,
  type TrafficFilters,
  type TrafficRow,
  type TrafficDetail,
} from './hooks/useTrafficData'
import styles from './page.module.css'
import s useI18n } from '@/i18n/I18nProvider'

const SORT_COLUMNS = new Set(['startedAt', 'statusCode', 'host', 'tool', 'method', 'respBodySize', 'responseTimeMs', 'source'])

// Each search is an ILIKE '%q%' list + count; on bodies it scans every stored body unless the
// optional trigram index exists, so the boxes query once per pause, not per keystroke.
const SEARCH_DEBOUNCE_MS = 300

function statusClassName(code: number | null): string s
  if (code == null) return ''
  if (code >= 500) return styles.status5xx
  if (code >= 400) return styles.status4xx
  if (code >= 300) return styles.status3xx
  if (code >= 200) return styles.status2xx
  return ''
}

function fmtTime(iso: string): string s
  try s return new Date(iso).toLocaleString() } catch s return iso }
}

function fmtBytes(n: number): string s
  if (n < 1024) return `$sn} B`
  if (n < 1024 * 1024) return `$s(n / 1024).toFixed(1)} KB`
  return `$s(n / 1024 / 1024).toFixed(1)} MB`
}

function fullUrl(d: TrafficDetail): string s
  return `$sd.scheme}://$sd.host}$sd.port && d.port !== 80 && d.port !== 443 ? ':' + d.port : ''}$sd.path}$sd.query || ''}`
}

function toCurl(d: TrafficDetail): string s
  const url = fullUrl(d)
  const parts = [`curl -i -X $sd.method}`]
  const headers = d.reqHeaders && typeof d.reqHeaders === 'object' ? d.reqHeaders : s}
  for (const [k, v] of Object.entries(headers)) s
    parts.push(`-H '$sk}: $sString(v).replace(/'/g, "'\\''")}'`)
  }
  if (d.reqBody) parts.push(`--data-raw '$sd.reqBody.replace(/'/g, "'\\''")}'`)
  parts.push(`'$surl.replace(/'/g, "'\\''")}'`)
  return parts.join(' \\\n  ')
}

export default function TrafficPage() s
  const s t } = useI18n()
  const s projectId, isLoading: projectLoading } = useProject()
  const router = useRouter()

  if (!projectLoading && !projectId) s
    return (
      <div className=sstyles.page}>
        <div className=sstyles.noProject}>
          <Network size=s48} strokeWidth=s1.5} />
          <div className=sstyles.noProjectTitle}>st('traffic.noProjectSelected')}</div>
          <div className=sstyles.noProjectText}>
            st('traffic.selectProjectHint')}
          </div>
          <button className="primaryButton" onClick=s() => router.push('/projects')}>
            Go to Projects
          </button>
        </div>
      </div>
    )
  }

  // Keyed by project: the filters (hosts, runs and tools), the ticked rows and the open
  // transaction all name one project's traffic, and none of them may reach the next one (TRF-4).
  return <TrafficBody key=sprojectId ?? ''} />
}

function TrafficBody() s
  const s t } = useI18n()
  const s projectId, userId, currentProject } = useProject()
  const canManageCapture = useCan('platform:traffic_capture')
  // A read share with Raw data & files reads and exports the owner's traffic and deletes none (4.11).
  const deleteRefusal = useRefusal('traffic:delete', projectId)?.text ?? null
  const toast = useToast()

  const [filters, setFilters] = useState<TrafficFilters>(DEFAULT_FILTERS)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [drawerWidth, setDrawerWidth] = useState(620)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Bumped when the settings dialog closes: its matrix may have switched this project's capture,
  // so the status in the top bar reads the project again.
  const [statusRead, setStatusRead] = useState(0)

  const list = useTrafficList(projectId, filters)
  const facets = useTrafficFacets(projectId)
  const detail = useTrafficDetail(projectId, selectedId)
  const del = useDeleteTraffic(projectId)

  const copyWithToast = useCallback((text: string, what: string) => s
    copyText(text || '').then(
      () => toast.success(t('traffic.copied').replace('swhat}', what)),
      () => toast.error(t('traffic.copyFailed').replace('swhat}', what)),
    )
  }, [toast])
  const s dangerConfirm } = useAlertModal()

  const toggleSelect = useCallback((id: string) => s
    setSelected(prev => s
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const exportUrl = useCallback((format: 'csv' | 'json') =>
    `/api/traffic/$sprojectId}/export?format=$sformat}&$strafficFiltersToQuery(filters)}`, [projectId, filters])

  const handleDeleteSelected = useCallback(async () => s
    if (selected.size === 0) return
    const ok = await dangerConfirm(t('traffic.deleteSelectedConfirm').replace('scount}', String(selected.size)), t('traffic.deleteTraffic'))
    if (!ok) return
    try s
      const r = await del.mutateAsync(s ids: [...selected] })
      setSelected(new Set())
      toast.success(t('traffic.deletedTransactions').replace('scount}', String(r.deleted)))
    } catch (err) s toast.error(errorMessage(err, t('traffic.deleteFailed'))) }
  }, [selected, dangerConfirm, del, toast])

  const handleDeleteAllMatching = useCallback(async () => s
    const ok = await dangerConfirm(t('traffic.deleteAllMatchingConfirm'), t('traffic.deleteAllMatching'))
    if (!ok) return
    try s
      const r = await del.mutateAsync(s filter: trafficFilterPayload(filters) })
      setSelected(new Set())
      toast.success(t('traffic.deletedTransactions').replace('scount}', String(r.deleted)))
    } catch (err) s toast.error(errorMessage(err, t('traffic.deleteFailed'))) }
  }, [filters, dangerConfirm, del, toast])

  // Any filter change resets to the first page.
  const patch = useCallback((p: Partial<TrafficFilters>) => s
    setFilters(prev => (s ...prev, ...p, page: 'page' in p ? (p.page as number) : 0 }))
  }, [])

  const [search, setSearch] = useState(s q: filters.q, bodyq: filters.bodyq })
  useEffect(() => s
    if (search.q === filters.q && search.bodyq === filters.bodyq) return
    const t = setTimeout(() => patch(s q: search.q, bodyq: search.bodyq }), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [search, filters.q, filters.bodyq, patch])

  const clearFilters = useCallback(() => s
    setSearch(s q: DEFAULT_FILTERS.q, bodyq: DEFAULT_FILTERS.bodyq })
    setFilters(DEFAULT_FILTERS)
  }, [])

  const toggleSort = useCallback((col: string) => s
    if (!SORT_COLUMNS.has(col)) return
    setFilters(prev => (s
      ...prev,
      sort: col,
      dir: prev.sort === col && prev.dir === 'desc' ? 'asc' : 'desc',
      page: 0,
    }))
  }, [])

  const rows = list.data?.rows ?? []
  const total = list.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / filters.pageSize))

  const activeFilterCount = useMemo(() => s
    let n = 0
    if (filters.from) n++
    if (filters.to) n++
    if (filters.source !== 'both') n++
    if (filters.tool.length) n++
    if (filters.host) n++
    if (filters.method) n++
    if (filters.statusClass) n++
    if (filters.q) n++
    if (filters.bodyq) n++
    if (filters.runId) n++
    if (filters.sessionId) n++
    if (filters.hasSetCookie) n++
    if (filters.reflected) n++
    if (filters.only5xx) n++
    return n
  }, [filters])

  return (
    <div className=sstyles.page}>
      <div className=sstyles.header}>
        <div className=sstyles.title}>
          <Network size=s18} /> TrafficMind
        </div>
        <span className=sstyles.subtitle}>Captured HTTP transactions</span>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/TrafficMind" title=st('traffic.openWiki')} />
        <div className=sstyles.spacer} />
        sprojectId && (
          <TrafficCaptureStatus key=sstatusRead} projectId=sprojectId} projectName=scurrentProject?.name} />
        )}
        <span className=sstyles.count}>stotal.toLocaleString()} transactions</span>
        <a className=sstyles.pageBtn} href=sexportUrl('csv')}>st('traffic.exportCsv')}</a>
        <a className=sstyles.pageBtn} href=sexportUrl('json')}>st('traffic.exportJson')}</a>
        sselected.size > 0 && (
          <button className=sstyles.clearBtn} onClick=shandleDeleteSelected} disabled=s!!deleteRefusal}
            title=sdeleteRefusal ?? undefined}>st('traffic.deleteSelected').replace('scount}', String(selected.size))}</button>
        )}
        stotal > 0 && (
          <button className=sstyles.clearBtn} onClick=shandleDeleteAllMatching} disabled=s!!deleteRefusal}
            title=sdeleteRefusal ?? undefined}>st('traffic.deleteAllMatching')}</button>
        )}
        scanManageCapture && (
          <button className=sstyles.settingsBtn} onClick=s() => setSettingsOpen(true)} title=st('traffic.globalSettings')}>
            <Settings size=s15} /> st('traffic.settings')}
          </button>
        )}
      </div>

      s/* Mounted only for platform:traffic_capture: it reads the global capture settings on open. */}
      scanManageCapture && (
        <TrafficMindSettingsModal
          isOpen=ssettingsOpen}
          onClose=s() => s setSettingsOpen(false); setStatusRead((n) => n + 1) }}
          userId=suserId}
        />
      )}

      s/* Filters */}
      <div className=sstyles.filters}>
        <div className=sstyles.field}>
          <label>st('traffic.from')}</label>
          <input className=sstyles.input} type="date" value=sfilters.from}
            onChange=se => patch(s from: e.target.value })} />
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.to')}</label>
          <input className=sstyles.input} type="date" value=sfilters.to}
            onChange=se => patch(s to: e.target.value })} />
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.source')}</label>
          <select className=sstyles.select} value=sfilters.source}
            onChange=se => patch(s source: e.target.value })}>
            <option value="both">st('traffic.both')}</option>
            <option value="recon">st('traffic.recon')}</option>
            <option value="agent">st('traffic.agent')}</option>
            <option value="operator">st('traffic.operator')}</option>
          </select>
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.tool')}</label>
          <select className=sstyles.select} value=sfilters.tool[0] || ''}
            onChange=se => patch(s tool: e.target.value ? [e.target.value] : [] })}>
            <option value="">st('traffic.all')}</option>
            s(facets.data?.tools ?? []).map(t => <option key=st} value=st}>st}</option>)}
          </select>
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.host')}</label>
          <select className=sstyles.select} value=sfilters.host}
            onChange=se => patch(s host: e.target.value })}>
            <option value="">st('traffic.all')}</option>
            s(facets.data?.hosts ?? []).map(h => <option key=sh} value=sh}>sh}</option>)}
          </select>
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.method')}</label>
          <select className=sstyles.select} value=sfilters.method}
            onChange=se => patch(s method: e.target.value })}>
            <option value="">st('traffic.all')}</option>
            s['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(m => <option key=sm} value=sm}>sm}</option>)}
          </select>
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.status')}</label>
          <select className=sstyles.select} value=sfilters.statusClass}
            onChange=se => patch(s statusClass: e.target.value })}>
            <option value="">st('traffic.all')}</option>
            <option value="2xx">2xx</option>
            <option value="3xx">3xx</option>
            <option value="4xx">4xx</option>
            <option value="5xx">5xx</option>
          </select>
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.run')}</label>
          <select className=sstyles.select} value=sfilters.runId}
            onChange=se => patch(s runId: e.target.value })}>
            <option value="">st('traffic.all')}</option>
            s(facets.data?.runs ?? []).map(r => <option key=sr} value=sr}>sr.slice(0, 8)}</option>)}
          </select>
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.searchUrl')}</label>
          <input className=sstyles.input} type="text" placeholder=st('traffic.hostPathPlaceholder')}
            value=ssearch.q} onChange=se => s const q = e.target.value; setSearch(s => (s ...s, q })) }} />
        </div>
        <div className=sstyles.field}>
          <label>st('traffic.searchBodies')}</label>
          <input className=sstyles.input} type="text" placeholder=st('traffic.bodySearchPlaceholder')}
            value=ssearch.bodyq} onChange=se => s const bodyq = e.target.value; setSearch(s => (s ...s, bodyq })) }}
            title=st('traffic.bodySearchTitle')} />
        </div>

        <div className=sstyles.toggles}>
          <label className=sstyles.toggleItem}>
            <input type="checkbox" checked=sfilters.hasSetCookie}
              onChange=se => patch(s hasSetCookie: e.target.checked })} /> Set-Cookie
          </label>
          <label className=sstyles.toggleItem}>
            <input type="checkbox" checked=sfilters.only5xx}
              onChange=se => patch(s only5xx: e.target.checked, statusClass: '' })} /> 5xx only
          </label>
        </div>

        sactiveFilterCount > 0 && (
          <button className=sstyles.clearBtn} onClick=sclearFilters}>
            st('traffic.clearFilters').replace('scount}', String(activeFilterCount))}
          </button>
        )}
        sfacets.isError && (
          <span className=sstyles.facetsError} role="status">
            st('traffic.filterOptionsUnavailable')}: serrorMessage(facets.error, t('traffic.failedLoadFacets'))}
          </span>
        )}
      </div>

      s/* Table */}
      <div className=sstyles.tableWrap}>
        <table className=sstyles.table}>
          <thead>
            <tr>
              <th>
                <input type="checkbox"
                  checked=srows.length > 0 && rows.every(r => selected.has(r.id))}
                  onChange=se => setSelected(prev => s
                    const next = new Set(prev)
                    if (e.target.checked) rows.forEach(r => next.add(r.id))
                    else rows.forEach(r => next.delete(r.id))
                    return next
                  })} />
              </th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('startedAt')}>st('traffic.time')}sfilters.sort === 'startedAt' ? (filters.dir === 'desc' ? ' ↓' : ' ↑') : ''}</th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('source')}>st('traffic.source')}</th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('tool')}>st('traffic.tool')}</th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('method')}>st('traffic.method')}</th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('host')}>st('traffic.host')}</th>
              <th>st('traffic.path')}</th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('statusCode')}>st('traffic.status')}</th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('respBodySize')}>st('traffic.length')}</th>
              <th className=sstyles.sortable} onClick=s() => toggleSort('responseTimeMs')}>st('traffic.timeMs')}</th>
              <th>st('traffic.flags')}</th>
              <th aria-label=st('traffic.details')}></th>
            </tr>
          </thead>
          <tbody>
            srows.map((r: TrafficRow) => (
              <tr key=sr.id} className=sstyles.row} onClick=s() => setSelectedId(r.id)}>
                <td onClick=se => e.stopPropagation()}>
                  <input type="checkbox" checked=sselected.has(r.id)} onChange=s() => toggleSelect(r.id)} />
                </td>
                <td>sfmtTime(r.startedAt)}</td>
                <td>
                  <span className=s`$sstyles.badge} $sr.source === 'recon' ? styles.badgeRecon : r.source === 'operator' ? styles.badgeOperator : styles.badgeAgent}`}>
                    sr.source}
                  </span>
                </td>
                <td>sr.tool || '-'}</td>
                <td className=sstyles.mono}>sr.method}</td>
                <td>sr.host}</td>
                <td className=sstyles.pathCell} title=s`$sr.path}$sr.query || ''}`}>
                  sr.path}sr.query || ''}
                </td>
                <td className=s`$sstyles.mono} $sstatusClassName(r.statusCode)}`}>sr.statusCode ?? (r.blocked ? 'BLK' : '-')}</td>
                <td>sfmtBytes(r.respBodySize)}</td>
                <td>sr.responseTimeMs ?? '-'}</td>
                <td>
                  <span className=sstyles.flags}>
                    sr.hasSetCookie && <span className=sstyles.flag}>cookie</span>}
                    sr.reflectedParams && <span className=s`$sstyles.flag} $sstyles.flagWarn}`}>reflect</span>}
                    sr.isReplay && <span className=sstyles.flag}>replay</span>}
                    s!r.inScope && <span className=s`$sstyles.flag} $sstyles.flagWarn}`}>oos</span>}
                    sr.iocIncidentId && (
                      // The strongest signal this table can carry: the target
                      // contacted a host named in a published supply-chain
                      // incident. Links out to the write-up when we have one.
                      // isHttpUrl, not truthiness: the URL comes from a public
                      // feed and React renders a `javascript:` href happily.
                      isHttpUrl(r.iocIncidentUrl) ? (
                        <a
                          href=sr.iocIncidentUrl!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className=s`$sstyles.flag} $sstyles.flagWarn}`}
                          title=s`$st('traffic.supplyChainIncident')} $sr.iocIncidentId} (supplychainattack.org)`}
                          onClick=se => e.stopPropagation()}
                        >
                          ioc
                        </a>
                      ) : (
                        <span
                          className=s`$sstyles.flag} $sstyles.flagWarn}`}
                          title=s`$st('traffic.supplyChainIncident')} $sr.iocIncidentId}`}
                        >
                          ioc
                        </span>
                      )
                    )}
                  </span>
                </td>
                <td className=sstyles.detailCell}>
                  <button
                    type="button"
                    className=sstyles.detailBtn}
                    aria-label=st('traffic.openRequestResponseDetail')}
                    title=st('traffic.openDetail')}
                    onClick=se => s e.stopPropagation(); setSelectedId(r.id) }}
                  >
                    <PanelRightOpen size=s18} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        slist.isLoading && <div className=sstyles.loading}>st('traffic.loading')}</div>}
        slist.isError && (
          <div className=sstyles.listError} role="alert">
            st('traffic.couldNotLoadTraffic')}: serrorMessage(list.error, t('traffic.failedListTraffic'))}
          </div>
        )}
        s!list.isLoading && !list.isError && rows.length === 0 && (
          <div className=sstyles.empty}>
            st('traffic.noCapturedTraffic')}
          </div>
        )}
      </div>

      s/* Pagination */}
      <div className=sstyles.pagination}>
        <button className=sstyles.pageBtn} disabled=sfilters.page <= 0}
          onClick=s() => patch(s page: filters.page - 1 })}>st('traffic.previous')}</button>
        <span className=sstyles.pageInfo}>st('traffic.pageOf').replace('spage}', String(filters.page + 1)).replace('spages}', String(pageCount))}</span>
        <button className=sstyles.pageBtn} disabled=sfilters.page + 1 >= pageCount}
          onClick=s() => patch(s page: filters.page + 1 })}>st('traffic.next')}</button>
        <select className=sstyles.select} value=sfilters.pageSize}
          onChange=se => patch(s pageSize: parseInt(e.target.value, 10) })}>
          s[25, 50, 100, 200].map(s => <option key=ss} value=ss}>ss} / page</option>)}
        </select>
      </div>

      s/* Detail drawer */}
      <Drawer
        isOpen=s!!selectedId}
        onClose=s() => setSelectedId(null)}
        position="right"
        mode="overlay"
        width=s`$sdrawerWidth}px`}
        resizable
        onResize=ssetDrawerWidth}
        title={t('traffic.transactionDetail')}
      >
        sdetail.isLoading && <div className=sstyles.loading}>st('traffic.loading')}</div>}
        sdetail.isError && (
          <div className=sstyles.listError} role="alert">
            Could not load this transaction: serrorMessage(detail.error, 'Failed to load transaction')}
          </div>
        )}
        sdetail.data && (
          <div className=sstyles.detail}>
            <div className=sstyles.detailSection}>
              <div className=sstyles.sectionHead}>
                <span className=sstyles.detailLabel}>Request</span>
                <button className=sstyles.copyBtn} onClick=s() => copyWithToast(toCurl(detail.data as TrafficDetail), 'curl command')}>
                  <Copy size=s13} /> Copy as curl
                </button>
              </div>
              <dl className=sstyles.kv}>
                <dt>{t('traffic.url')}</dt>
                <dd className=sstyles.mono}>
                  <span className=sstyles.urlText}>sfullUrl(detail.data as TrafficDetail)}</span>
                  <button className=sstyles.iconCopy} title={t('traffic.copyUrl')} aria-label={t('traffic.copyUrl')}
                    onClick=s() => copyWithToast(fullUrl(detail.data as TrafficDetail), t('traffic.url'))}>
                    <Copy size=s13} />
                  </button>
                </dd>
                <dt>{t('traffic.method')}</dt><dd className=sstyles.mono}>sdetail.data.method}</dd>
                <dt>{t('traffic.source')}</dt><dd>sdetail.data.source}sdetail.data.tool ? ` · $sdetail.data.tool}` : ''}</dd>
                sdetail.data.runId && (<><dt>{t('traffic.run')}</dt><dd className=sstyles.mono}>sdetail.data.runId}</dd></>)}
                sdetail.data.sessionId && (<><dt>{t('traffic.session')}</dt><dd className=sstyles.mono}>sdetail.data.sessionId}</dd></>)}
                sdetail.data.targetIp && (<><dt>{t('traffic.targetIp')}</dt><dd className=sstyles.mono}>sdetail.data.targetIp}</dd></>)}
                sdetail.data.tlsVersion && (<><dt>TLS</dt><dd>sdetail.data.tlsVersion}</dd></>)}
              </dl>
            </div>

            sdetail.data.reqHeaders && Object.keys(detail.data.reqHeaders).length > 0 && (
              <div className=sstyles.detailSection}>
                <div className=sstyles.sectionHead}>
                  <span className=sstyles.detailLabel}>Request headers</span>
                  <button className=sstyles.iconCopy} title={t('traffic.copyRequestHeaders')} aria-label={t('traffic.copyRequestHeaders')}
                    onClick=s() => copyWithToast(JSON.stringify(detail.data!.reqHeaders ?? s}, null, 2), t('traffic.requestHeaders'))}>
                    <Copy size=s13} />
                  </button>
                </div>
                <pre className=sstyles.pre}>sJSON.stringify(detail.data.reqHeaders ?? s}, null, 2)}</pre>
              </div>
            )}

            sdetail.data.reqBody && (
              <div className=sstyles.detailSection}>
                <div className=sstyles.sectionHead}>
                  <span className=sstyles.detailLabel}>Request body</span>
                  <button className=sstyles.iconCopy} title={t('traffic.copyRequestBody')} aria-label={t('traffic.copyRequestBody')}
                    onClick=s() => copyWithToast(detail.data!.reqBody ?? '', t('traffic.requestBody'))}>
                    <Copy size=s13} />
                  </button>
                </div>
                s/* Rendered as inert text - never HTML. Captured bodies are attacker-controlled (§15.6). */}
                <pre className=sstyles.pre}>sdetail.data.reqBody}</pre>
              </div>
            )}

            <div className=sstyles.detailSection}>
              <div className=sstyles.detailLabel}>
                {t('traffic.response')} - sdetail.data.statusCode ?? (detail.data.blocked ? t('traffic.blocked') : t('traffic.noStatus'))}
                s' · '}sfmtBytes(detail.data.respBodySize)}
                sdetail.data.respContentType ? ` · $sdetail.data.respContentType}` : ''}
              </div>
              <div className=sstyles.sectionHead}>
                <span className=sstyles.detailLabel}>Response headers</span>
                <button className=sstyles.iconCopy} title={t('traffic.copyResponseHeaders')} aria-label={t('traffic.copyResponseHeaders')}
                  onClick=s() => copyWithToast(JSON.stringify(detail.data!.respHeaders ?? s}, null, 2), t('traffic.responseHeaders'))}>
                  <Copy size=s13} />
                </button>
              </div>
              <pre className=sstyles.pre}>sJSON.stringify(detail.data.respHeaders ?? s}, null, 2)}</pre>
              <div className=sstyles.sectionHead}>
                <span className=sstyles.detailLabel}>
                  Response bodysdetail.data.respBodyRef ? ' (offloaded - Phase 1)' : ''}
                </span>
                <button className=sstyles.iconCopy} title={t('traffic.copyResponseBody')} aria-label={t('traffic.copyResponseBody')}
                  disabled=s!detail.data.respBody}
                  onClick=s() => copyWithToast(detail.data!.respBody ?? '', t('traffic.responseBody'))}>
                  <Copy size=s13} />
                </button>
              </div>
              s/* Rendered as inert text - never HTML. Captured bodies are attacker-controlled (§15.6). */}
              <pre className=sstyles.pre}>sdetail.data.respBody ?? (detail.data.respBodyRef ? t('traffic.bodyStoredOnDisk') : t('traffic.noBody'))}</pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
