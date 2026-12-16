'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { useToast } from '@/components/ui'
import { GuardedLink } from '@/components/GuardedLink'
import { ForbiddenNotice } from '@/components/auth/ForbiddenNotice'
import { errorMessage, readApiError } from '@/lib/apiError'
import type { InstanceSettingsView } from './instanceView'
import { putInstanceSettings } from './instanceSettingsClient'
import {
  QUOTA_FIELD_SPECS, draftErrors, draftOf, emptyEntryCells, quotaPatch, rebaseDraft,
  type Cell, type CellMode, type Cells, type QuotaDraft, type QuotaFieldSpec, type QuotaStoreView,
} from './quotaModel'
import { Panel } from './Panel'
import styles from './instance.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface SetOption { id: string; name: string; kind: string }
interface UserOption { id: string; email: string; name: string }


/**
 * The quotas (step 6.8; GV-09..GV-13): the defaults, an entry per permission set and per account,
 * saved through the `quotas` group of /api/admin/instance-settings (instance:quotas). The Save sends
 * only what changed, so two administrators changing two entries never undo each other.
 */
export function QuotasPanel({ settings, onSaved }: { settings: InstanceSettingsView; onSaved: (next: InstanceSettingsView) => void }) {
  const { t } = useI18n()
  const toast = useToast()
  const store = settings.quotas as QuotaStoreView | undefined
  const sets = useMemo(() => (Array.isArray(settings.quotaSets) ? settings.quotaSets as SetOption[] : []), [settings.quotaSets])
  const users = Array.isArray(settings.quotaUsers) ? settings.quotaUsers as UserOption[] : null
  const [saved, setSaved] = useState<QuotaDraft>(() => draftOf(store))
  const [draft, setDraft] = useState<QuotaDraft>(saved)
  const [addSet, setAddSet] = useState('')
  const [known, setKnown] = useState<UserOption[]>([])
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  // Every panel's Save hands the page the whole settings view, so `quotas` is a new object after
  // any of them, usually with the same values. The panel follows quotas that changed by value,
  // and carries an unsaved edit onto them (rebaseDraft).
  const storeKey = JSON.stringify(store ?? null)
  const [seenKey, setSeenKey] = useState(storeKey)
  if (seenKey !== storeKey) {
    setSeenKey(storeKey)
    const next = draftOf(store)
    setDraft(rebaseDraft(saved, draft, next))
    setSaved(next)
  }

  if (!store || settings.canManageQuotas !== true) {
    return <Panel id="quotas" title={t('admin.quotas')} lead={t('admin.quotasLead')}><ForbiddenNotice permission="instance:quotas" /></Panel>
  }

  const errors = draftErrors(draft)
  const patch = quotaPatch(saved, draft)
  const setName = (id: string) => {
    const s = sets.find((o) => o.id === id)
    return s ? `${s.name}${s.kind === 'admin' ? ` (${t('admin.adminProfile')})` : ''}` : id
  }
  const userOf = (id: string) => users?.find((u) => u.id === id) ?? known.find((u) => u.id === id)
  const userName = (id: string) => {
    const u = userOf(id)
    return u ? `${u.name} (${u.email})` : id
  }
  const freeSets = sets.filter((s) => !draft.perSet[s.id])

  const change = (key: 'defaults' | 'perSet' | 'perUser', id: string | null, field: QuotaFieldSpec['field'], cell: Cell) => {
    setDraft((d) => {
      if (key === 'defaults') return { ...d, defaults: { ...d.defaults, [field]: cell } }
      return { ...d, [key]: { ...d[key], [id!]: { ...d[key][id!], [field]: cell } } }
    })
  }
  const remove = (key: 'perSet' | 'perUser', id: string) => {
    setDraft((d) => {
      const next = { ...d[key] }
      delete next[id]
      return { ...d, [key]: next }
    })
  }
  const add = (key: 'perSet' | 'perUser', id: string) => {
    setDraft((d) => (d[key][id] ? d : { ...d, [key]: { ...d[key], [id]: emptyEntryCells() } }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!patch || Object.keys(errors).length) return
    setSaving(true)
    setFailure(null)
    try {
      const next = await putInstanceSettings({ quotas: patch }, t('admin.quotasSaveFailed'))
      toast.success(t('admin.quotasSaved'))
      const answer = next.quotas as QuotaStoreView | undefined
      setSaved(draftOf(answer))
      setDraft(draftOf(answer))
      setSeenKey(JSON.stringify(answer ?? null))
      onSaved(next)
    } catch (err) {
      setFailure(errorMessage(err, t('admin.quotasSaveFailed')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel id="quotas" title={t('admin.quotas')} lead={t('admin.quotasLead')}>
      <form onSubmit={submit} className={styles.page} noValidate>
        <EntryFields
          legend={t('admin.quotaDefaultForEveryone')}
          prefix="quota-default"
          errorPrefix="defaults"
          cells={draft.defaults}
          allowInherit={false}
          errors={errors}
          onChange={(field, cell) => change('defaults', null, field, cell)}
        />

        <h3 className={styles.groupTitle}>{t('admin.quotaPerPermissionSet')}</h3>
        {Object.keys(draft.perSet).length === 0 && <p className={styles.note}>{t('admin.noSetOwnQuota')}</p>}
        {Object.keys(draft.perSet).map((id, i) => (
          <EntryFields
            key={id}
            legend={setName(id)}
            prefix={`quota-set-${i}`}
            errorPrefix={`perSet.${id}`}
            cells={draft.perSet[id]}
            allowInherit
            errors={errors}
            onChange={(field, cell) => change('perSet', id, field, cell)}
            onRemove={() => remove('perSet', id)}
          />
        ))}
        {freeSets.length > 0 && (
          <div className={styles.inline}>
            <label htmlFor="quota-add-set">{t('admin.giveSetOwnQuota')}</label>
            <select id="quota-add-set" className="select" value={addSet} onChange={(e) => setAddSet(e.target.value)}>
              <option value="">{t('admin.chooseSet')}</option>
              {freeSets.map((s) => <option key={s.id} value={s.id}>{setName(s.id)}</option>)}
            </select>
            <button type="button" className="secondaryButton" disabled={!addSet} onClick={() => { add('perSet', addSet); setAddSet('') }}>
              {t('admin.addSet')}
            </button>
          </div>
        )}

        <h3 className={styles.groupTitle}>{t('admin.quotaPerAccount')}</h3>
        {Object.keys(draft.perUser).length === 0 && <p className={styles.note}>{t('admin.noAccountOwnQuota')}</p>}
        {Object.keys(draft.perUser).map((id, i) => (
          <EntryFields
            key={id}
            legend={userName(id)}
            link={users ? `/admin/users/${encodeURIComponent(id)}` : undefined}
            prefix={`quota-user-${i}`}
            errorPrefix={`perUser.${id}`}
            cells={draft.perUser[id]}
            allowInherit
            errors={errors}
            onChange={(field, cell) => change('perUser', id, field, cell)}
            onRemove={() => remove('perUser', id)}
          />
        ))}
        {users ? (
          <AccountSearch
            exclude={Object.keys(draft.perUser)}
            onPick={(u) => { setKnown((k) => [...k.filter((x) => x.id !== u.id), u]); add('perUser', u.id) }}
          />
        ) : (
          <p className={styles.note}>{t('admin.quotaUserDirectoryHint')}</p>
        )}

        {failure && <div className={styles.error} role="alert">{failure}</div>}
        <div className={styles.actions}>
          <button type="submit" className="primaryButton" disabled={!patch || saving || Object.keys(errors).length > 0}>
            {saving ? t('admin.saving') : t('admin.saveQuotas')}
          </button>
          {patch && <button type="button" className="secondaryButton" onClick={() => setDraft(saved)}>{t('admin.discardChanges')}</button>}
        </div>
      </form>
    </Panel>
  )
}

function EntryFields({ legend, link, prefix, errorPrefix, cells, allowInherit, errors, onChange, onRemove }: {
  legend: string
  link?: string
  prefix: string
  errorPrefix: string
  cells: Cells
  allowInherit: boolean
  errors: Record<string, string>
  onChange: (field: QuotaFieldSpec['field'], cell: Cell) => void
  onRemove?: () => void
}) {
  const { t } = useI18n()
  const modes: CellMode[] = allowInherit ? ['inherit', 'unlimited', 'limit'] : ['unlimited', 'limit']
  const legendId = `${prefix}-legend`
  return (
    // Named by its header rather than a <legend>, so the Remove button can sit in the same bar.
    <fieldset className={styles.entry} aria-labelledby={legendId}>
      <div className={styles.entryHead}>
        <span id={legendId} className={styles.entryLegend}>
          {link ? <GuardedLink href={link}>{legend}</GuardedLink> : legend}
        </span>
        {onRemove && (
          <button type="button" className="textButton" onClick={onRemove} aria-label={`${t('admin.removeQuotaOf')} ${legend}`}>{t('admin.remove')}</button>
        )}
      </div>
      <div className={styles.entryGrid}>
        {QUOTA_FIELD_SPECS.map((spec) => {
          const id = `${prefix}-${spec.field}`
          const cell = cells[spec.field]
          const error = errors[`${errorPrefix}.${spec.field}`]
          return (
            <div key={spec.field} className={styles.entryField}>
              <label htmlFor={id}>{({ maxProjects: t('admin.quotaProjectsOwned'), maxConcurrentScans: t('admin.quotaScansAtOnce'), maxConcurrentAgentRuns: t('admin.quotaAgentRunsAtOnce'), maxMcpTokens: t('admin.quotaMcpTokens'), maxMcpTokenExpiryDays: t('admin.quotaMcpTokenLifetime'), llmDailyCalls: t('admin.quotaModelCallsPerDay') } as Record<QuotaFieldSpec['field'], string>)[spec.field]}</label>
              <select
                id={id}
                className="select"
                value={cell.mode}
                aria-describedby={`${id}-hint`}
                onChange={(e) => onChange(spec.field, { mode: e.target.value as CellMode, value: cell.value })}
              >
                {modes.map((m) => <option key={m} value={m}>{({ inherit: t('admin.notSetHere'), unlimited: t('admin.unlimited'), limit: t('admin.limit') } as Record<CellMode, string>)[m]}</option>)}
              </select>
              {cell.mode === 'limit' && (
                <input
                  id={`${id}-value`}
                  className="textInput"
                  inputMode="numeric"
                  aria-label={`${({ maxProjects: t('admin.quotaProjectsOwned'), maxConcurrentScans: t('admin.quotaScansAtOnce'), maxConcurrentAgentRuns: t('admin.quotaAgentRunsAtOnce'), maxMcpTokens: t('admin.quotaMcpTokens'), maxMcpTokenExpiryDays: t('admin.quotaMcpTokenLifetime'), llmDailyCalls: t('admin.quotaModelCallsPerDay') } as Record<QuotaFieldSpec['field'], string>)[spec.field]}：${t('admin.limit')} ${legend}`}
                  aria-invalid={!!error}
                  value={cell.value}
                  onChange={(e) => onChange(spec.field, { mode: 'limit', value: e.target.value })}
                />
              )}
              <span id={`${id}-hint`} className={error ? styles.rowError : styles.rowHint}>
                {error ? t('admin.quotaNumberError').replace('{min}', String(spec.min)).replace('{max}', String(spec.max)).replace('{unit}', t(`admin.unit.${spec.unit}` as never)) : cell.mode === 'inherit' ? t('admin.nextLevelDecides') : `${spec.min}–${spec.max} ${t(`admin.unit.${spec.unit}` as never)}.`}
              </span>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function AccountSearch({ exclude, onPick }: { exclude: string[]; onPick: (u: UserOption) => void }) {
  const { t } = useI18n()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<UserOption[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const search = async () => {
    if (!q.trim()) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q.trim())}&limit=8`, { cache: 'no-store' })
      if (!res.ok) throw await readApiError(res, t('admin.quotaSearchFailed'))
      const body = await res.json() as { users?: UserOption[] }
      setResults((body.users ?? []).map((u) => ({ id: u.id, email: u.email, name: u.name })))
    } catch (err) {
      setError(errorMessage(err, t('admin.quotaSearchFailed')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.page} style={{ gap: 'var(--space-2)' }}>
      <div className={styles.inline}>
        <label htmlFor="quota-user-search">{t('admin.giveAccountOwnQuota')}</label>
        <input
          id="quota-user-search"
          className="textInput"
          placeholder={t('admin.nameOrEmail')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }}
        />
        <button type="button" className="secondaryButton" disabled={!q.trim() || busy} onClick={search}>
          {busy ? t('admin.searching') : t('admin.search')}
        </button>
      </div>
      {error && <div className={styles.error} role="alert">{error}</div>}
      {results && results.length === 0 && <p className={styles.note}>{t('admin.noAccountMatches')}</p>}
      {results && results.length > 0 && (
        <ul className={`${styles.rows} ${styles.itemList}`} aria-label={t('admin.accountsFound')}>
          {results.map((u) => (
            <li key={u.id} className={styles.item}>
              <span>{u.name} ({u.email})</span>
              <button type="button" className="secondaryButton" disabled={exclude.includes(u.id)} onClick={() => onPick(u)}>
                {exclude.includes(u.id) ? t('admin.hasOwnQuota') : `${t('admin.add')} ${u.email}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
