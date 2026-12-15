'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAlertModal, useToast } from '@/components/ui'
import { invalidateInstanceProviderReads } from '@/hooks/useLlmProviders'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { readApiError, type ApiError } from '@/lib/apiError'
import { failureText } from '@/components/settings/failureText'
import { CheckField, FieldRow, Panel, Rows } from './Panel'
import styles from './instance.module.css'
import { useI18n } from '@/i18n/I18nProvider'

export const LLM_PROVIDERS_URL = '/api/admin/llm-providers'

const KIND_LABELS: Record<string, string> = {
  openai: 'OpenAI', anthropic: 'Anthropic', openrouter: 'OpenRouter', deepseek: 'DeepSeek', gemini: 'Google Gemini',
  glm: 'GLM (Zhipu AI)', kimi: 'Kimi (Moonshot)', qwen: 'Qwen (Alibaba)', xai: 'xAI (Grok)', mistral: 'Mistral AI',
  bedrock: 'AWS Bedrock', openai_compatible: 'OpenAI-compatible endpoint',
}

interface ProviderRow {
  id: string
  providerType: string
  name: string
  apiKey: string
  baseUrl: string
  modelIdentifier: string
  awsRegion: string
  awsAccessKeyId: string
  awsSecretKey: string
  awsBearerToken: string
  setIds: string[]
}
interface SetOption { id: string; name: string; kind: 'member' | 'admin'; builtin: boolean }
interface View { providers: ProviderRow[]; sets: SetOption[]; byoLlmForbidden: boolean; kinds: string[] }

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'denied'; message: string }
  | { kind: 'ready'; view: View }

interface Draft {
  id: string | null
  providerType: string
  name: string
  apiKey: string
  baseUrl: string
  modelIdentifier: string
  awsRegion: string
  awsAccessKeyId: string
  awsSecretKey: string
  awsBearerToken: string
  setIds: string[]
}

const emptyDraft = (kind: string): Draft => ({
  id: null, providerType: kind, name: '', apiKey: '', baseUrl: '', modelIdentifier: '', awsRegion: 'us-east-1',
  awsAccessKeyId: '', awsSecretKey: '', awsBearerToken: '', setIds: [],
})
const draftOf = (p: ProviderRow): Draft => ({
  id: p.id, providerType: p.providerType, name: p.name, apiKey: p.apiKey, baseUrl: p.baseUrl, modelIdentifier: p.modelIdentifier,
  awsRegion: p.awsRegion, awsAccessKeyId: p.awsAccessKeyId, awsSecretKey: p.awsSecretKey, awsBearerToken: p.awsBearerToken,
  setIds: [...p.setIds],
})

/** The body a save sends: the fields of the kind only; masked secrets go back as they came (the route keeps them). */
export function providerBody(d: Draft): Record<string, unknown> {
  const body: Record<string, unknown> = { providerType: d.providerType, name: d.name.trim(), setIds: d.setIds }
  if (d.providerType === 'bedrock') {
    Object.assign(body, { awsRegion: d.awsRegion, awsAccessKeyId: d.awsAccessKeyId, awsSecretKey: d.awsSecretKey, awsBearerToken: d.awsBearerToken })
  } else {
    body.apiKey = d.apiKey
  }
  if (d.providerType === 'openai_compatible') Object.assign(body, { baseUrl: d.baseUrl.trim(), modelIdentifier: d.modelIdentifier.trim() })
  return body
}

type PendingWrite = { title: string; message: string; confirmLabel: string; run: (password: string) => Promise<void> }

/**
 * Instance LLM providers on the Instance page (step 6.11, GV-15): the providers Root adds for the
 * whole instance, each assigned to permission sets whose holders may then pick its models, and the
 * bring-your-own policy. GET /api/admin/llm-providers answers the confirmed Root only; every write
 * asks Root's password (StepUpModal) and a delete is confirmed first (useAlertModal). Secrets come
 * masked and go back masked, which keeps the stored value; a new endpoint needs the key typed again.
 */
export function LlmProvidersPanel() {
  const { t } = useI18n()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { dangerConfirm } = useAlertModal()
  const kindName = (kind: string) => kind === 'openai_compatible' ? t('admin.openaiCompatibleEndpoint') : KIND_LABELS[kind] ?? kind
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [pending, setPending] = useState<PendingWrite | null>(null)
  const [byoDraft, setByoDraft] = useState(false)

  const load = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const res = await fetch(LLM_PROVIDERS_URL, { cache: 'no-store' })
      if (!res.ok) {
        const err = await readApiError(res, t('admin.llmProvidersLoadFailed'))
        setState(res.status === 403 ? { kind: 'denied', message: err.reason } : { kind: 'error', message: err.message })
        return
      }
      const view = await res.json() as View
      setState({ kind: 'ready', view })
      setByoDraft(view.byoLlmForbidden)
    } catch (err) {
      setState({ kind: 'error', message: failureText(t('admin.llmProvidersLoadFailed'), err) })
    }
  }, [t])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch in an effect: load() also serves Retry, so it starts from the loading state
  useEffect(() => { load() }, [load])

  const title = t('admin.instanceLlmProviders')
  const lead = t('admin.instanceLlmProvidersLead')
  if (state.kind === 'loading') {
    return <Panel id="llm-providers" title={title} lead={lead}><p className={styles.state} role="status">{t('admin.loadingInstanceLlmProviders')}</p></Panel>
  }
  if (state.kind === 'denied') {
    return <Panel id="llm-providers" title={title} lead={lead}><p className={styles.note} role="note">{state.message}</p></Panel>
  }
  if (state.kind === 'error') {
    return (
      <Panel id="llm-providers" title={title} lead={lead}>
        <div className={styles.error} role="alert">
          {state.message}.{' '}
          <button type="button" className="textButton" onClick={load}>{t('admin.retry')}</button>
        </div>
      </Panel>
    )
  }

  const { view } = state
  const setName = (id: string) => { const s = view.sets.find((x) => x.id === id); return s ? `${s.name}${s.kind === 'admin' ? ` (${t('admin.adminProfile')})` : ''}` : id }
  const send = async (url: string, method: string, body: Record<string, unknown>, failed: string) => {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) throw await readApiError(res, failed) as ApiError
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!draft || !draft.name.trim()) return
    const d = draft
    setPending({
      title: d.id ? t('admin.saveInstanceLlmProvider') : t('admin.addInstanceLlmProvider'),
      message: t('admin.instanceLlmProviderSaveConfirm').replace('{name}', d.name.trim()).replace('{count}', String(d.setIds.length)),
      confirmLabel: d.id ? t('admin.save') : t('admin.add'),
      run: async (password) => {
        await send(d.id ? `${LLM_PROVIDERS_URL}/${encodeURIComponent(d.id)}` : LLM_PROVIDERS_URL, d.id ? 'PUT' : 'POST',
          { ...providerBody(d), stepUpPassword: password }, t('admin.instanceLlmProviderSaveFailed'))
        void invalidateInstanceProviderReads(queryClient)
        toast.success(d.id ? t('admin.instanceLlmProviderSaved') : t('admin.instanceLlmProviderAdded'))
        setDraft(null)
        await load()
      },
    })
  }

  const remove = async (p: ProviderRow) => {
    const ok = await dangerConfirm(
      t('admin.deleteInstanceLlmProviderConfirm').replace('{name}', p.name),
      t('admin.deleteInstanceLlmProvider'), { confirmLabel: t('admin.delete') })
    if (!ok) return
    setPending({
      title: t('admin.deleteInstanceLlmProvider'),
      message: t('admin.enterPasswordDeleteProvider').replace('{name}', p.name),
      confirmLabel: t('admin.delete'),
      run: async (password) => {
        await send(`${LLM_PROVIDERS_URL}/${encodeURIComponent(p.id)}`, 'DELETE', { stepUpPassword: password }, t('admin.instanceLlmProviderDeleteFailed'))
        void invalidateInstanceProviderReads(queryClient)
        toast.success(t('admin.instanceLlmProviderDeleted'))
        await load()
      },
    })
  }

  const savePolicy = () => setPending({
    title: t('admin.changeBringYourOwnPolicy'),
    message: byoDraft
      ? t('admin.byoPolicyDisableConfirm') : t('admin.byoPolicyEnableConfirm'),
    confirmLabel: t('admin.savePolicy'),
    run: async (password) => {
      await send(`${LLM_PROVIDERS_URL}/policy`, 'PUT', { byoLlmForbidden: byoDraft, stepUpPassword: password }, t('admin.byoPolicySaveFailed'))
      toast.success(t('admin.policySaved'))
      await load()
    },
  })

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d))
  // A saved provider moved to another kind keeps no secret of the old one: the new kind's are typed
  // (the route clears the old kind's and asks the new one's again). Back to its kind, they come back masked.
  const setKind = (kind: string) => setDraft((d) => {
    if (!d) return d
    const saved = d.id ? view.providers.find((p) => p.id === d.id) : undefined
    if (!saved) return { ...d, providerType: kind }
    const secrets = kind === saved.providerType
      ? { apiKey: saved.apiKey, awsAccessKeyId: saved.awsAccessKeyId, awsSecretKey: saved.awsSecretKey, awsBearerToken: saved.awsBearerToken }
      : { apiKey: '', awsAccessKeyId: '', awsSecretKey: '', awsBearerToken: '' }
    return { ...d, providerType: kind, ...secrets }
  })
  const toggleSet = (id: string, on: boolean) =>
    setDraft((d) => (d ? { ...d, setIds: on ? [...d.setIds, id].sort() : d.setIds.filter((s) => s !== id) } : d))

  return (
    <Panel id="llm-providers" title={title} lead={lead}>
      {view.providers.length === 0 ? (
        <p className={styles.state}>{t('admin.noInstanceLlmProviders')}</p>
      ) : (
        <ul className={`${styles.rows} ${styles.itemList}`} aria-label={t('admin.instanceLlmProviders')}>
          {view.providers.map((p) => (
            <li key={p.id} className={styles.item}>
              <div className={styles.itemText}>
                <span className={styles.rowLabel}>{p.name}</span>
                <span className={styles.rowHint}>
                  {kindName(p.providerType)}
                  {p.providerType === 'bedrock' ? '' : ` · key ${p.apiKey || t('admin.none')}`}
                  {' · '}
                  {p.setIds.length ? t('admin.offeredToSets').replace('{sets}', p.setIds.map(setName).join(', ')) : t('admin.notAssignedToAnySet')}
                </span>
              </div>
              <div className={styles.itemActions}>
                <button type="button" className="secondaryButton" onClick={() => setDraft(draftOf(p))} aria-label={`${t('admin.edit')} ${p.name}`}>{t('admin.edit')}</button>
                <button type="button" className="secondaryButton" onClick={() => remove(p)} aria-label={`${t('admin.delete')} ${p.name}`}>{t('admin.delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {draft ? (
        <form onSubmit={submit} className={styles.page} aria-label={draft.id ? `${t('admin.edit')} ${draft.name}` : t('admin.newInstanceLlmProvider')}>
          <Rows>
            <FieldRow id="llm-kind" label={t('admin.kind')} hint={t('admin.llmProviderKindHint')}>
              <select id="llm-kind" className="select" value={draft.providerType} aria-describedby="llm-kind-hint" onChange={(e) => setKind(e.target.value)}>
                {view.kinds.map((k) => <option key={k} value={k}>{kindName(k)}</option>)}
              </select>
            </FieldRow>
            <FieldRow id="llm-name" label={t('admin.name')} hint={t('admin.llmProviderNameHint')}>
              <input id="llm-name" className="textInput" value={draft.name} aria-describedby="llm-name-hint" onChange={(e) => set('name', e.target.value)} />
            </FieldRow>
            {draft.providerType === 'openai_compatible' && (
              <>
                <FieldRow id="llm-base-url" label={t('admin.baseUrl')} hint={t('admin.llmBaseUrlHint')}>
                  <input id="llm-base-url" className="textInput" value={draft.baseUrl} aria-describedby="llm-base-url-hint" onChange={(e) => set('baseUrl', e.target.value)} />
                </FieldRow>
                <FieldRow id="llm-model" label={t('admin.modelIdentifier')} hint={t('admin.llmModelIdentifierHint')}>
                  <input id="llm-model" className="textInput" value={draft.modelIdentifier} aria-describedby="llm-model-hint" onChange={(e) => set('modelIdentifier', e.target.value)} />
                </FieldRow>
              </>
            )}
            {draft.providerType === 'bedrock' ? (
              <>
                <FieldRow id="llm-aws-region" label={t('admin.awsRegion')} hint={t('admin.awsRegionHint')}>
                  <input id="llm-aws-region" className="textInput" value={draft.awsRegion} aria-describedby="llm-aws-region-hint" onChange={(e) => set('awsRegion', e.target.value)} />
                </FieldRow>
                <FieldRow id="llm-aws-bearer" label={t('admin.bedrockApiKey')} hint={t('admin.bedrockApiKeyHint')}>
                  <input id="llm-aws-bearer" type="password" autoComplete="off" className="textInput" value={draft.awsBearerToken} aria-describedby="llm-aws-bearer-hint" onChange={(e) => set('awsBearerToken', e.target.value)} />
                </FieldRow>
                <FieldRow id="llm-aws-id" label={t('admin.accessKeyId')} hint={t('admin.accessKeyIdHint')}>
                  <input id="llm-aws-id" type="password" autoComplete="off" className="textInput" value={draft.awsAccessKeyId} aria-describedby="llm-aws-id-hint" onChange={(e) => set('awsAccessKeyId', e.target.value)} />
                </FieldRow>
                <FieldRow id="llm-aws-secret" label={t('admin.secretAccessKey')} hint={t('admin.keepMaskedSecretHint')}>
                  <input id="llm-aws-secret" type="password" autoComplete="off" className="textInput" value={draft.awsSecretKey} aria-describedby="llm-aws-secret-hint" onChange={(e) => set('awsSecretKey', e.target.value)} />
                </FieldRow>
              </>
            ) : (
              <FieldRow id="llm-key" label={t('admin.apiKey')} hint={t('admin.keepMaskedSecretHint')}>
                <input id="llm-key" type="password" autoComplete="off" className="textInput" value={draft.apiKey} aria-describedby="llm-key-hint" onChange={(e) => set('apiKey', e.target.value)} />
              </FieldRow>
            )}
          </Rows>
          <fieldset className={styles.group}>
            <legend className={styles.groupTitle}>{t('admin.offeredToHoldersOf')}</legend>
            <Rows>
              {view.sets.map((s) => (
                <CheckField key={s.id} id={`llm-set-${s.id}`} label={`${s.name}${s.kind === 'admin' ? ` (${t('admin.adminProfile')})` : ''}`}
                  hint={s.builtin ? t('admin.builtInSet') : t('admin.customSet')} checked={draft.setIds.includes(s.id)} onChange={(on) => toggleSet(s.id, on)} />
              ))}
            </Rows>
          </fieldset>
          <div className={styles.actions}>
            <button type="submit" className="primaryButton" disabled={!draft.name.trim()}>{draft.id ? t('admin.saveProvider') : t('admin.addProvider')}</button>
            <button type="button" className="secondaryButton" onClick={() => setDraft(null)}>{t('admin.cancel')}</button>
            <span className={styles.hint}>{t('admin.savingNeedsPassword')}</span>
          </div>
        </form>
      ) : (
        <div className={styles.actions}>
          <button type="button" className="secondaryButton" onClick={() => setDraft(emptyDraft(view.kinds[0] ?? 'openai'))}>{t('admin.addInstanceLlmProvider')}</button>
        </div>
      )}

      <Rows>
        <CheckField id="llm-byo-forbidden" label={t('admin.onlyAllowedAccountsKeepProviders')}
          hint={t('admin.byoPolicyHint')}
          checked={byoDraft} onChange={setByoDraft} />
      </Rows>
      <div className={styles.actions}>
        <button type="button" className="secondaryButton" disabled={byoDraft === view.byoLlmForbidden} onClick={savePolicy}>{t('admin.savePolicy')}</button>
      </div>

      <StepUpModal
        isOpen={pending !== null}
        title={pending?.title ?? ''}
        message={pending?.message ?? ''}
        confirmLabel={pending?.confirmLabel ?? t('admin.confirm')}
        onConfirm={async (password) => { await pending?.run(password) }}
        onClose={() => setPending(null)}
      />
    </Panel>
  )
}
