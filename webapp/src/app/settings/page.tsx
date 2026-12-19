'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Loader2, Eye, EyeOff, Upload, Download, Swords, RotateCw, Copy, Check, ExternalLink, ChevronDown, ChevronRight, Info, BookOpen, Server, KeyRound } from 'lucide-react'
import { useProject } from '@/providers/ProjectProvider'
import { useI18n } from '@/i18n/I18nProvider'
import { useVersionCheck } from '@/hooks/useVersionCheck'
// Shared with the inline shortcuts the scan sections render, so a key cannot be
// described one way here and another way on the card that asks for it.
import { credentialField, githubKeyGroups, trufflehogKeyGroups, TRUFFLEHOG_KEY_FIELDS } from '@/lib/credentialFields'
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard'
import { LlmProviderForm } from '@/components/settings/LlmProviderForm'
import type { ProviderData } from '@/components/settings/LlmProviderForm'
import { ChunkFailed, loadChunk, type ChunkFallback } from '@/components/ui/LazyChunk/LazyChunk'
import { PROVIDER_TYPES, isChatProvider, isJevProvider } from '@/lib/llmProviderPresets'
import { Modal } from '@/components/ui/Modal/Modal'
import { useAlertModal, useToast, WikiInfoButton, Toggle } from '@/components/ui'
import styles from '@/components/settings/Settings.module.css'
import { buildTemplate, templateToJson, validateAndParse, isValidationError } from '@/lib/apiKeysTemplate'
import type { ParsedImport } from '@/lib/apiKeysTemplate'
import { ROTATION_TOOL_BY_FIELD, ROTATION_TOOL_NAMES } from '@/lib/rotationTools'
import { copyText } from '@/lib/copyText'
import { useApiUsageReport, type ApiUsageController } from '@/components/settings/api-usage/useApiUsageReport'
import { ApiUsageControls } from '@/components/settings/api-usage/ApiUsageControls'
import { ApiUsageLlmChip } from '@/components/settings/api-usage/ApiUsageLlmChip'
import { llmInventoryHint } from '@/lib/apiUsage/inventory'
import { FeatureModelsSection } from '@/components/settings/FeatureModelsSection'
import { InstanceLlmProviders } from '@/components/settings/InstanceLlmProviders'
import { notifyJevProviderChanged } from '@/hooks/useHasJevProvider'
import { invalidateProviderReads, useLlmProviders } from '@/hooks/useLlmProviders'
import { useUserSettings, type UserSettingsAnswer } from '@/hooks/useUserSettings'
import { userKeys } from '@/lib/queryKeys'
import { JevProviderSection } from '@/components/settings/JevProviderSection'
import { actionFailedText, failureText, saveWarningLines } from '@/components/settings/failureText'
import { readApiError } from '@/lib/apiError'
import { markProjectsStale } from '@/lib/projectStale'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { TunnelStatusReadOnly } from '@/components/settings/TunnelStatusReadOnly'

// Each tab's code, and the report dialog, is a chunk loaded when it shows (SET-2): the default tab
// (LLM Providers) draws without them. LlmProviderForm stays static, JevProviderSection draws it too.
function ChunkLoading() {
  const { t } = useI18n()
  return <div className={styles.emptyState}><Loader2 size={16} className={styles.spin} /> {t('settings.loading')}</div>
}
const AgentSkillsTab = dynamic(
  () => loadChunk(() => import('@/components/settings/AgentSkillsTab').then((m) => m.AgentSkillsTab), { label: 'Agent Skills' }),
  { ssr: false, loading: ChunkLoading },
)
const TradecraftTab = dynamic(
  () => loadChunk(() => import('@/components/settings/tradecraft/TradecraftTab').then((m) => m.TradecraftTab), { label: 'Tradecraft' }),
  { ssr: false, loading: ChunkLoading },
)
const CredentialDrawer = dynamic(
  () => loadChunk(() => import('@/components/settings/CredentialDrawer').then((m) => m.CredentialDrawer), { label: 'these keys' }),
  { ssr: false, loading: ChunkLoading },
)
const McpServersTab = dynamic(
  () => loadChunk(() => import('@/components/settings/mcp/McpServersTab').then((m) => m.default), { label: 'MCP Servers' }),
  { ssr: false, loading: ChunkLoading },
)
const McpTokensTab = dynamic(
  () => loadChunk(() => import('@/components/settings/mcp-tokens/McpTokensTab').then((m) => m.default), { label: 'MCP Tokens' }),
  { ssr: false, loading: ChunkLoading },
)
// Mounted only while open; a report that cannot load says so in the dialog the person opened.
const ReportFailed: ChunkFallback<{ controller: ApiUsageController }> = ({ props, ...failed }) => {
  const { t } = useI18n()
  return <Modal isOpen onClose={props.controller.close} title={t('settings.apiUsageReport')} size="small"><ChunkFailed {...failed} /></Modal>
}
const ApiUsageReportModal = dynamic(
  () => loadChunk(() => import('@/components/settings/api-usage/ApiUsageReportModal').then((m) => m.ApiUsageReportModal), {
    label: 'the API usage report', fallback: ReportFailed,
  }),
  { ssr: false },
)

/** A Secret Multiscanner credential column (TRUFFLEHOG_KEY_FIELDS). */
type TrufflehogField = `trufflehog${string}`

interface UserSettings {
  // Secret Multiscanner credentials, masked like every key.
  [key: TrufflehogField]: string
  githubAccessToken: string
  supplyChainGithubToken: string
  githubEnterpriseHost: string
  githubEnterpriseToken: string
  tavilyApiKey: string
  shodanApiKey: string
  serpApiKey: string
  nvdApiKey: string
  vulnersApiKey: string
  urlscanApiKey: string
  censysApiToken: string
  censysOrgId: string
  fofaApiKey: string
  otxApiKey: string
  netlasApiKey: string
  virusTotalApiKey: string
  zoomEyeApiKey: string
  criminalIpApiKey: string
  securitytrailsApiKey: string
  viewdnsApiKey: string
  quakeApiKey: string
  hunterApiKey: string
  publicWwwApiKey: string
  hunterHowApiKey: string
  googleApiKey: string
  googleApiCx: string
  onypheApiKey: string
  driftnetApiKey: string
  wpscanApiToken: string
  pdcpApiKey: string
  tunnelsEnabled: boolean
  ngrokAuthtoken: string
  chiselServerUrl: string
  chiselAuth: string
  captureProxyEnabled: boolean
  captureProxyPort: number
  captureProxyScope: string
  captureProxyStoreBodies: boolean
  captureProxyMaxBodyKb: number
  captureProxyRetentionDays: number
  captureProxyRedactSecrets: boolean
  captureProxyPassiveDetect: boolean
  captureProxyStoreReqBodies: boolean
  captureProxyStoreRespBodies: boolean
  captureProxyMaxStoreMb: number
  captureProxyBodyRules: Record<string, string>
  captureEgressBlockEmptyHost: boolean
  captureEgressBlockHardGuardrail: boolean
  captureEgressFailClosed: boolean
  captureEgressBlockUnresolvable: boolean
  captureEgressBlockPrivate: boolean
  captureEgressBlockLoopback: boolean
  captureEgressBlockLinkLocal: boolean
  captureEgressBlockCgnat: boolean
  captureEgressBlockReserved: boolean
  captureEgressBlockMulticast: boolean
  captureEgressBlockUnspecified: boolean
}

/**
 * The Secret Multiscanner credentials as the settings GET returns them (masked).
 * Loaded into state so the drawer shows which ones are saved, and so a save
 * sends the masked values back (the PUT keeps a masked value as stored).
 */
function trufflehogValues(data: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(TRUFFLEHOG_KEY_FIELDS.map(f => [f.name, typeof data[f.name] === 'string' ? data[f.name] as string : '']))
}

const EMPTY_SETTINGS: UserSettings = {
  ...trufflehogValues({}),
  githubAccessToken: '',
  supplyChainGithubToken: '',
  githubEnterpriseHost: '',
  githubEnterpriseToken: '',
  tavilyApiKey: '',
  shodanApiKey: '',
  serpApiKey: '',
  nvdApiKey: '',
  vulnersApiKey: '',
  urlscanApiKey: '',
  censysApiToken: '',
  censysOrgId: '',
  fofaApiKey: '',
  otxApiKey: '',
  netlasApiKey: '',
  virusTotalApiKey: '',
  zoomEyeApiKey: '',
  criminalIpApiKey: '',
  securitytrailsApiKey: '',
  viewdnsApiKey: '',
  quakeApiKey: '',
  hunterApiKey: '',
  publicWwwApiKey: '',
  hunterHowApiKey: '',
  googleApiKey: '',
  googleApiCx: '',
  onypheApiKey: '',
  driftnetApiKey: '',
  wpscanApiToken: '',
  pdcpApiKey: '',
  tunnelsEnabled: false,
  ngrokAuthtoken: '',
  chiselServerUrl: '',
  chiselAuth: '',
  captureProxyEnabled: true,
  captureProxyPort: 8888,
  captureProxyScope: 'both',
  captureProxyStoreBodies: true,
  captureProxyMaxBodyKb: 64,
  captureProxyRetentionDays: 14,
  captureProxyRedactSecrets: true,
  captureProxyPassiveDetect: true,
  captureProxyStoreReqBodies: true,
  captureProxyStoreRespBodies: true,
  captureProxyMaxStoreMb: 5,
  captureProxyBodyRules: {},
  captureEgressBlockEmptyHost: true,
  captureEgressBlockHardGuardrail: true,
  captureEgressFailClosed: true,
  captureEgressBlockUnresolvable: true,
  captureEgressBlockPrivate: true,
  captureEgressBlockLoopback: true,
  captureEgressBlockLinkLocal: true,
  captureEgressBlockCgnat: true,
  captureEgressBlockReserved: true,
  captureEgressBlockMulticast: true,
  captureEgressBlockUnspecified: true,
}


interface RotationInfo {
  extraKeyCount: number
  rotateEveryN: number
}

function getProviderIconComponent(providerType: string) {
  return PROVIDER_TYPES.find(p => p.id === providerType)?.Icon ?? null
}

function getProviderLabel(providerType: string): string {
  return PROVIDER_TYPES.find(p => p.id === providerType)?.name || providerType
}


const NO_PROVIDERS: ProviderData[] = []
const providerRowsOf = (rows: unknown): ProviderData[] => (Array.isArray(rows) ? rows as ProviderData[] : NO_PROVIDERS)




// MAX_SKILLS_PER_USER in the chat-skills routes; agent skills have their own, larger cap.
const CHAT_SKILLS_PER_USER = 50

type ChatSkipReason = 'duplicate' | 'limit' | 'fetchFailed' | 'tooLarge' | 'invalid' | 'saveFailed'

/** The chat-skill community import's answer, with each reason a skill was skipped said apart. */
function chatImportSummary(data: { imported?: number; message?: string; skippedBy?: Partial<Record<ChatSkipReason, number>> }, t: ReturnType<typeof useI18n>['t']): string {
  if (data.message) return data.message
  const by = data.skippedBy ?? {}
  const parts = [
    by.duplicate ? t('settings.chatImport.duplicate').replace('{count}', String(by.duplicate)) : '',
    by.limit ? t('settings.chatImport.limit').replace('{count}', String(by.limit)).replace('{limit}', String(CHAT_SKILLS_PER_USER)) : '',
    by.tooLarge ? t('settings.chatImport.tooLarge').replace('{count}', String(by.tooLarge)) : '',
    by.fetchFailed ? t('settings.chatImport.fetchFailed').replace('{count}', String(by.fetchFailed)) : '',
    by.invalid ? t('settings.chatImport.invalid').replace('{count}', String(by.invalid)) : '',
    by.saveFailed ? t('settings.chatImport.saveFailed').replace('{count}', String(by.saveFailed)) : '',
  ].filter(Boolean)
  return t('settings.chatImport.summary').replace('{count}', String(data.imported ?? 0)).replace('{details}', parts.length ? t('settings.chatImport.details').replace('{items}', parts.join(t('settings.chatImport.separator'))) : '')
}

/** The form's fields from the settings answer (masked keys, tunnel and capture flags). */
function settingsFromAnswer(answer: UserSettingsAnswer): UserSettings {
  // The settings route answers these fields with these types; the answer is typed loosely because
  // other readers take only a few of its fields.
  const data = answer as Partial<UserSettings>
  return {
    ...trufflehogValues(answer),
    githubAccessToken: data.githubAccessToken || '',
    supplyChainGithubToken: data.supplyChainGithubToken || '',
    githubEnterpriseHost: data.githubEnterpriseHost || '',
    githubEnterpriseToken: data.githubEnterpriseToken || '',
    tavilyApiKey: data.tavilyApiKey || '',
    shodanApiKey: data.shodanApiKey || '',
    serpApiKey: data.serpApiKey || '',
    nvdApiKey: data.nvdApiKey || '',
    vulnersApiKey: data.vulnersApiKey || '',
    urlscanApiKey: data.urlscanApiKey || '',
    censysApiToken: data.censysApiToken || '',
    censysOrgId: data.censysOrgId || '',
    fofaApiKey: data.fofaApiKey || '',
    otxApiKey: data.otxApiKey || '',
    netlasApiKey: data.netlasApiKey || '',
    virusTotalApiKey: data.virusTotalApiKey || '',
    zoomEyeApiKey: data.zoomEyeApiKey || '',
    criminalIpApiKey: data.criminalIpApiKey || '',
    securitytrailsApiKey: data.securitytrailsApiKey || '',
    viewdnsApiKey: data.viewdnsApiKey || '',
    quakeApiKey: data.quakeApiKey || '',
    hunterApiKey: data.hunterApiKey || '',
    publicWwwApiKey: data.publicWwwApiKey || '',
    hunterHowApiKey: data.hunterHowApiKey || '',
    googleApiKey: data.googleApiKey || '',
    googleApiCx: data.googleApiCx || '',
    onypheApiKey: data.onypheApiKey || '',
    driftnetApiKey: data.driftnetApiKey || '',
    wpscanApiToken: data.wpscanApiToken || '',
    pdcpApiKey: data.pdcpApiKey || '',
    tunnelsEnabled: !!data.tunnelsEnabled,
    ngrokAuthtoken: data.ngrokAuthtoken || '',
    chiselServerUrl: data.chiselServerUrl || '',
    chiselAuth: data.chiselAuth || '',
    captureProxyEnabled: data.captureProxyEnabled ?? true,
    captureProxyPort: data.captureProxyPort ?? 8888,
    captureProxyScope: data.captureProxyScope || 'both',
    captureProxyStoreBodies: data.captureProxyStoreBodies ?? true,
    captureProxyMaxBodyKb: data.captureProxyMaxBodyKb ?? 64,
    captureProxyRetentionDays: data.captureProxyRetentionDays ?? 14,
    captureProxyRedactSecrets: data.captureProxyRedactSecrets ?? true,
    captureProxyPassiveDetect: data.captureProxyPassiveDetect ?? true,
    captureProxyStoreReqBodies: data.captureProxyStoreReqBodies ?? true,
    captureProxyStoreRespBodies: data.captureProxyStoreRespBodies ?? true,
    captureProxyMaxStoreMb: data.captureProxyMaxStoreMb ?? 5,
    captureProxyBodyRules: data.captureProxyBodyRules ?? {},
    captureEgressBlockEmptyHost: data.captureEgressBlockEmptyHost ?? true,
    captureEgressBlockHardGuardrail: data.captureEgressBlockHardGuardrail ?? true,
    captureEgressFailClosed: data.captureEgressFailClosed ?? true,
    captureEgressBlockUnresolvable: data.captureEgressBlockUnresolvable ?? true,
    captureEgressBlockPrivate: data.captureEgressBlockPrivate ?? true,
    captureEgressBlockLoopback: data.captureEgressBlockLoopback ?? true,
    captureEgressBlockLinkLocal: data.captureEgressBlockLinkLocal ?? true,
    captureEgressBlockCgnat: data.captureEgressBlockCgnat ?? true,
    captureEgressBlockReserved: data.captureEgressBlockReserved ?? true,
    captureEgressBlockMulticast: data.captureEgressBlockMulticast ?? true,
    captureEgressBlockUnspecified: data.captureEgressBlockUnspecified ?? true,
  }
}

/** The PUT's answer without its notes: what is left is the stored row, masked as the GET's. */
function storedRowOf(answer: Record<string, unknown>): Record<string, unknown> {
  const row = { ...answer }
  delete row.warnings
  delete row.ignoredFields
  return row
}

/**
 * Keyed by the account the page edits: an act-as switch mounts a new page, so no field, unsaved key,
 * open dialog or late answer of the previous account's reads can be saved into the next account.
 */
export default function SettingsPage() {
  const { userId } = useProject()
  return <GlobalSettings key={userId ?? ''} />
}

function GlobalSettings() {
  const { t, locale } = useI18n()
  const { userId } = useProject()
  const { alertError, alert: showAlert, confirm: showConfirm } = useAlertModal()
  const toast = useToast()

  // LLM Providers: the account's provider query, which every provider write invalidates.
  const queryClient = useQueryClient()
  const providersRead = useLlmProviders(userId, { select: providerRowsOf })
  const providers = providersRead.data ?? NO_PROVIDERS
  // A retry after a failure shows as loading, as the first read does.
  const providersLoading = providersRead.isPending || (providersRead.isError && providersRead.isFetching)
  // The instance LLM providers the account may use (step 6.11): they open "Models by feature" too.
  const [instanceProviderCount, setInstanceProviderCount] = useState(0)
  // A failed fetch must not read as "no providers" (or "no Jev providers"); holds the cause to show.
  const providersError = providersRead.isError && !providersLoading ? failureText(t('settings.providersLoadFailed'), providersRead.error) : null
  const [showProviderForm, setShowProviderForm] = useState(false)
  const [editingProvider, setEditingProvider] = useState<ProviderData | null>(null)
  const [jevFormOpen, setJevFormOpen] = useState(false)
  const [editingJevProvider, setEditingJevProvider] = useState<ProviderData | null>(null)

  // User Settings: the person's settings as read since this page mounted, with the fields typed here
  // on top. A field the person did not touch follows the stored value, also when another screen saved
  // it meanwhile.
  const settingsRead = useUserSettings(userId)
  // The cached answer can predate a key saved in another tab, by MCP or by an administrator, and the
  // PUT reads a key sent as '' as "erase it": an untouched field shown from that answer would wipe
  // the newer key at the next save. So the form shows and saves only an answer read after the mount
  // (the query reads again on every mount); until then it is loading.
  const settingsFresh = settingsRead.isFetchedAfterMount
  // Save is refused until a load succeeds: the form starts empty, and the PUT
  // keeps a stored key only when it is sent back masked, so saving a form that
  // never loaded would write '' over every saved key.
  const settingsLoaded = settingsFresh && settingsRead.isSuccess
  const settingsAnswer = settingsLoaded ? settingsRead.data : undefined
  const { refetch: refetchSettings } = settingsRead
  const [settingsEdits, setSettingsEdits] = useState<Partial<UserSettings>>({})
  const storedSettings = useMemo(() => (settingsAnswer ? settingsFromAnswer(settingsAnswer) : EMPTY_SETTINGS), [settingsAnswer])
  const settings = useMemo((): UserSettings => ({ ...storedSettings, ...settingsEdits } as UserSettings), [storedSettings, settingsEdits])
  // A retry after a failure shows as loading, as the first read does.
  const settingsLoading = (!settingsFresh && !settingsRead.isError) || (settingsRead.isError && settingsRead.isFetching)
  const settingsLoadError = settingsRead.isError && !settingsLoading ? failureText(t('settings.settingsLoadFailed'), settingsRead.error) : null
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [settingsSaving, setSettingsSaving] = useState(false)
  // A save that re-points a configured host or tunnel server waits on the password (ID-25).
  const [settingsStepUp, setSettingsStepUp] = useState<{
    retry: (password: string) => Promise<void>
    cancel: () => void
  } | null>(null)
  const [visibleFields, setVisibleFields] = useState<Record<string, boolean>>({})
  // A tunnel is an internet-facing listener (HD-06): turning one on takes platform:tunnels. Only an
  // explicit `false` from the settings GET hides its controls: the PUT is what refuses a change.
  // The tunnel is this person's own, in their own Kali sandbox (group 1), whatever the identity switch.
  const canManageTunnels = !settingsAnswer || (settingsAnswer.canManageTunnels !== false && settingsAnswer.tunnelActingAs !== true)
  // Under act-as the row is the member's: its tunnel is theirs, never offered as the viewer's own.
  const tunnelActingAs = settingsAnswer?.tunnelActingAs === true
  const [tunnelTurningOff, setTunnelTurningOff] = useState(false)
  // Remounts the tunnel status after a turn-off, so it reads the state again.
  const [tunnelStatusKey, setTunnelStatusKey] = useState(0)
  // A person's sandbox restarts often and its start turns their tunnel off (I19), so a page left
  // open must not send the toggle it loaded: only a toggle the person moved since the last load.
  const [tunnelToggled, setTunnelToggled] = useState(false)

  // Key Rotation: the stored counts, with the tools changed here on top.
  const [rotationEdits, setRotationEdits] = useState<Record<string, RotationInfo>>({})
  const rotationConfigs = useMemo(() => ({
    ...((settingsAnswer?.rotationConfigs ?? {}) as Record<string, RotationInfo>),
    ...rotationEdits,
  }), [settingsAnswer, rotationEdits])
  const [rotationModal, setRotationModal] = useState<string | null>(null) // toolName or null
  const [rotationDraft, setRotationDraft] = useState({ extraKeys: '', rotateEveryN: 10 })
  const [rotationDraftDirty, setRotationDraftDirty] = useState(false) // true = user typed new keys

  // API Keys Import
  const [pendingImport, setPendingImport] = useState<ParsedImport | null>(null)
  const importFileRef = useRef<HTMLInputElement>(null)


  // Chat Skills
  const [chatSkills, setChatSkills] = useState<{ id: string; name: string; description?: string | null; category?: string | null; createdAt: string }[]>([])
  const [chatSkillsLoading, setChatSkillsLoading] = useState(true)
  const [chatSkillsError, setChatSkillsError] = useState<string | null>(null)
  const [chatSkillNameModal, setChatSkillNameModal] = useState(false)
  const [pendingChatSkillContent, setPendingChatSkillContent] = useState('')
  const [pendingChatSkillName, setPendingChatSkillName] = useState('')
  const [pendingChatSkillDescription, setPendingChatSkillDescription] = useState('')
  const [pendingChatSkillCategory, setPendingChatSkillCategory] = useState('general')
  const [chatSkillUploading, setChatSkillUploading] = useState(false)
  // Chat skill edit description modal
  const [editChatDescModal, setEditChatDescModal] = useState(false)
  const [editingChatSkillId, setEditingChatSkillId] = useState('')
  const [editingChatSkillDescription, setEditingChatSkillDescription] = useState('')
  const [editChatDescSaving, setEditChatDescSaving] = useState(false)
  // {t('settings.importFromCommunity')} (Chat Skills)
  const [importingChatSkills, setImportingChatSkills] = useState(false)
  // Fetch chat skills
  const fetchChatSkills = useCallback(async () => {
    if (!userId) return
    try {
      const resp = await fetch(`/api/users/${userId}/chat-skills`)
      if (resp.ok) {
        setChatSkills(await resp.json())
        setChatSkillsError(null)
      } else {
        setChatSkillsError(failureText(t('settings.chatSkillsLoadFailed'), await readApiError(resp, t('settings.chatSkillsLoadFailed'))))
      }
    } catch (err) {
      console.error('Failed to fetch chat skills:', err)
      setChatSkillsError(failureText(t('settings.chatSkillsLoadFailed'), err))
    } finally {
      setChatSkillsLoading(false)
    }
  }, [userId, t])

  // Upload chat skill from .md file
  const handleChatSkillUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !userId) return
    const reader = new FileReader()
    reader.onload = () => {
      setPendingChatSkillContent(reader.result as string)
      setPendingChatSkillName(file.name.replace(/\.md$/i, ''))
      setPendingChatSkillCategory('general')
      setChatSkillNameModal(true)
    }
    reader.readAsText(file)
    e.target.value = ''
  }, [userId])

  // Confirm chat skill upload
  const confirmChatSkillUpload = useCallback(async () => {
    if (!userId || !pendingChatSkillName.trim()) return
    setChatSkillUploading(true)
    try {
      const resp = await fetch(`/api/users/${userId}/chat-skills`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pendingChatSkillName.trim(),
          description: pendingChatSkillDescription.trim() || null,
          category: pendingChatSkillCategory,
          content: pendingChatSkillContent,
        }),
      })
      if (resp.ok) {
        fetchChatSkills()
        setChatSkillNameModal(false)
        setPendingChatSkillContent('')
        setPendingChatSkillName('')
        setPendingChatSkillDescription('')
        setPendingChatSkillCategory('general')
        toast.success(t('settings.chatSkillUploaded'))
      } else {
        alertError((await readApiError(resp, t('settings.chatSkillUploadFailed'))).message)
      }
    } catch (err) {
      console.error('Failed to upload chat skill:', err)
      toast.error(failureText(t('settings.chatSkillUploadFailed'), err))
    } finally {
      setChatSkillUploading(false)
    }
  }, [userId, pendingChatSkillName, pendingChatSkillDescription, pendingChatSkillCategory, pendingChatSkillContent, fetchChatSkills, t])

  // Download chat skill as .md
  const downloadChatSkill = useCallback(async (skillId: string, skillName: string) => {
    if (!userId) return
    try {
      const resp = await fetch(`/api/users/${userId}/chat-skills/${skillId}`)
      if (resp.ok) {
        const skill = await resp.json()
        const blob = new Blob([skill.content], { type: 'text/markdown' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${skillName}.md`
        a.click()
        URL.revokeObjectURL(url)
      } else {
        toast.error((await readApiError(resp, t('settings.chatSkillDownloadFailed'))).message)
      }
    } catch (err) {
      console.error('Failed to download chat skill:', err)
      toast.error(failureText(t('settings.chatSkillDownloadFailed'), err))
    }
  }, [userId, t])

  // Delete chat skill
  const deleteChatSkill = useCallback(async (skillId: string) => {
    if (!userId || !(await showConfirm(t('settings.deleteChatSkillConfirm')))) return
    try {
      const resp = await fetch(`/api/users/${userId}/chat-skills/${skillId}`, { method: 'DELETE' })
      fetchChatSkills()
      if (!resp.ok) {
        toast.error((await readApiError(resp, t('settings.chatSkillDeleteFailed'))).message)
        return
      }
      toast.success(t('settings.chatSkillDeleted'))
    } catch (err) {
      console.error('Failed to delete chat skill:', err)
      toast.error(failureText(t('settings.chatSkillDeleteFailed'), err))
    }
  }, [userId, fetchChatSkills, t])

  // Open chat skill edit description modal
  const openEditChatDescription = useCallback(async (skillId: string) => {
    if (!userId) return
    try {
      const resp = await fetch(`/api/users/${userId}/chat-skills/${skillId}`)
      if (resp.ok) {
        const skill = await resp.json()
        setEditingChatSkillId(skillId)
        setEditingChatSkillDescription(skill.description || '')
        setEditChatDescModal(true)
      } else {
        toast.error((await readApiError(resp, t('settings.openChatSkillFailed'))).message)
      }
    } catch (err) {
      console.error('Failed to fetch chat skill:', err)
      toast.error(failureText(t('settings.openChatSkillFailed'), err))
    }
  }, [userId, t])

  // Save edited chat skill description
  const saveEditChatDescription = useCallback(async () => {
    if (!userId || !editingChatSkillId) return
    setEditChatDescSaving(true)
    try {
      const resp = await fetch(`/api/users/${userId}/chat-skills/${editingChatSkillId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: editingChatSkillDescription.trim() || null }),
      })
      if (resp.ok) {
        fetchChatSkills()
        setEditChatDescModal(false)
        setEditingChatSkillId('')
        setEditingChatSkillDescription('')
        toast.success(t('settings.chatSkillDescriptionUpdated'))
      } else {
        alertError((await readApiError(resp, t('settings.updateChatSkillDescriptionFailed'))).message)
      }
    } catch (err) {
      console.error('Failed to update chat skill description:', err)
      toast.error(failureText(t('settings.updateChatSkillDescriptionFailed'), err))
    } finally {
      setEditChatDescSaving(false)
    }
  }, [userId, editingChatSkillId, editingChatSkillDescription, fetchChatSkills, t])

  // Import community chat skills
  const importCommunityChatSkills = useCallback(async () => {
    if (!userId) return
    setImportingChatSkills(true)
    try {
      const resp = await fetch(`/api/users/${userId}/chat-skills/import-community`, { method: 'POST' })
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}))
        fetchChatSkills()
        showAlert(chatImportSummary(data, t))
      } else {
        alertError((await readApiError(resp, t('settings.chatSkillsImportFailed'))).message)
      }
    } catch (err) {
      console.error('Failed to import community chat skills:', err)
      alertError(failureText(t('settings.chatSkillsImportFailed'), err))
    } finally {
      setImportingChatSkills(false)
    }
  }, [userId, fetchChatSkills, t])

  const { refetch: refetchProviders } = providersRead
  const retryProviders = useCallback(() => { void refetchProviders() }, [refetchProviders])
  // After a provider write: its rows and the model lists built from them (server side too).
  const providersChanged = useCallback(() => invalidateProviderReads(queryClient, userId), [queryClient, userId])

  // Jev is not a chat provider: it has its own section and never counts as an LLM.
  const chatProviders = useMemo(() => providers.filter(isChatProvider), [providers])
  const jevProviders = useMemo(() => providers.filter(isJevProvider), [providers])
  const providerFormOpen = showProviderForm || !!editingProvider || jevFormOpen

  const retrySettings = useCallback(() => { void refetchSettings() }, [refetchSettings])

  useEffect(() => {
    fetchChatSkills()
  }, [fetchChatSkills])

  // Delete provider
  const deleteProvider = useCallback(async (
    providerId: string,
    message = t('settings.deleteProviderConfirm'),
  ) => {
    if (!userId || !(await showConfirm(message))) return
    try {
      const resp = await fetch(`/api/users/${userId}/llm-providers/${providerId}`, { method: 'DELETE' })
      void providersChanged()
      if (!resp.ok) {
        toast.error((await readApiError(resp, t('settings.deleteProviderFailed'))).message)
        return
      }
      const result = await resp.json() as { affectedProjects?: number; warning?: string | null }
      // The projects that picked it as their Jev provider were cleared on the server.
      markProjectsStale()
      notifyJevProviderChanged()
      toast.success(t('settings.providerDeleted'))
      if (result.warning) await showAlert(result.warning)
    } catch (err) {
      console.error('Failed to delete provider:', err)
      toast.error(failureText(t('settings.deleteProviderFailed'), err))
    }
  }, [userId, providersChanged, t])

  // Save user settings. Resolves true once the PUT succeeded, so a caller (the
  // API usage check's "Save and check") only proceeds on saved keys.
  const saveSettings = useCallback(async (): Promise<boolean> => {
    if (!userId) return false
    if (!settingsLoaded) {
      toast.error(settingsLoadError
        ? t('settings.saveBlockedAfterLoadFailure').replace('{error}', settingsLoadError)
        : t('settings.savedKeysStillLoading'))
      return false
    }
    setSettingsSaving(true)
    try {
      // Build rotation configs payload from pending state
      const rotPayload: Record<string, { extraKeys: string; rotateEveryN: number }> = {}
      for (const toolName of ROTATION_TOOL_NAMES) {
        const info = rotationConfigs[toolName]
        if (info && (info as RotationInfo & { _extraKeys?: string })._extraKeys !== undefined) {
          // New keys were set via the modal - send them
          rotPayload[toolName] = {
            extraKeys: (info as RotationInfo & { _extraKeys?: string })._extraKeys!,
            rotateEveryN: info.rotateEveryN,
          }
        } else if (info && info.extraKeyCount > 0) {
          // Existing keys not modified - send masked marker to preserve
          rotPayload[toolName] = {
            extraKeys: '••••',
            rotateEveryN: info.rotateEveryN,
          }
        }
      }

      // TrafficMind capture settings are edited from the /traffic page modal, not
      // here - strip them so a stale save on this page can't clobber those edits.
      // featureModels likewise: the Models by feature tiles save their own keys,
      // and a stale copy riding this save would put back models changed since.
      // The tunnel fields only from an account that may change the tunnel: anyone
      // else's save of their own keys must not depend on a tunnel they cannot touch.
      const settingsPayload = Object.fromEntries(
        Object.entries(settings).filter(([k]) =>
          !k.startsWith('captureProxy') && !k.startsWith('captureEgress') && k !== 'featureModels'
          && (canManageTunnels || !(TUNNEL_SETTING_KEYS as readonly string[]).includes(k))
          && !(k === 'tunnelsEnabled' && !tunnelToggled))
      )
      const send = (stepUpPassword?: string) => fetch(`/api/users/${userId}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settingsPayload, rotationConfigs: rotPayload, ...(stepUpPassword ? { stepUpPassword } : {}) }),
      })
      const applySaved = (data: Awaited<ReturnType<Response['json']>>) => {
        // The answer is the stored row: it replaces the cached one (the GET's tunnel hints stay),
        // and the fields typed here are saved now.
        queryClient.setQueryData<UserSettingsAnswer>(userKeys.settings(userId), old => ({ ...old, ...storedRowOf(data) }))
        setSettingsEdits({})
        setRotationEdits({})
        setSettingsDirty(false)
        setTunnelToggled(false)
        toast.success(t('settings.settingsSaved'))
        const warnings = saveWarningLines(data)
        if (warnings.length) toast.warning(warnings.join('\n'), t('settings.savedNotApplied'))
      }
      const resp = await send()
      if (resp.ok) {
        applySaved(await resp.json())
        return true
      }
      const err = await readApiError(resp, t('settings.saveSettingsFailed'))
      // The dialog sends the password with the same save; this save resolves with its outcome.
      if (err.code === 'step_up_required') {
        return await new Promise<boolean>(resolve => setSettingsStepUp({
          retry: async (password) => {
            const again = await send(password)
            // Thrown, the dialog stays open and shows why (a wrong password, a lockout).
            if (!again.ok) throw await readApiError(again, t('settings.saveSettingsFailed'))
            applySaved(await again.json())
            resolve(true)
          },
          cancel: () => resolve(false),
        }))
      }
      toast.error(err.message)
      // A new GitHub Enterprise host or chisel URL needs its secret typed again
      // (HD-24): take the person to the field the answer names.
      if (err.code === 'secret_reentry_required' && typeof err.body?.field === 'string') {
        focusSecretField(err.body.field)
      }
      return false
    } catch (err) {
      console.error('Failed to save settings:', err)
      toast.error(failureText(t('settings.saveSettingsFailed'), err))
      return false
    } finally {
      setSettingsSaving(false)
    }
  }, [userId, settings, rotationConfigs, settingsLoaded, settingsLoadError, canManageTunnels, tunnelToggled, queryClient, t])

  // Turning one's own tunnel off needs no permission (per-user sandboxes): a person who lost the
  // Tunnels permission still stops the tunnel their sandbox runs.
  const turnOwnTunnelOff = useCallback(async () => {
    if (!userId) return
    setTunnelTurningOff(true)
    try {
      const resp = await fetch(`/api/users/${userId}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tunnelsEnabled: false }),
      })
      if (!resp.ok) {
        toast.error((await readApiError(resp, t('settings.tunnelOffFailed'))).message)
        return
      }
      const data = await resp.json()
      queryClient.setQueryData<UserSettingsAnswer>(userKeys.settings(userId), old => old && { ...old, tunnelsEnabled: data.tunnelsEnabled === true })
      setSettingsEdits(prev => {
        const next = { ...prev }
        delete next.tunnelsEnabled
        return next
      })
      setTunnelStatusKey(k => k + 1)
      toast.success(t('settings.tunnelOff'))
      const warnings = saveWarningLines(data)
      if (warnings.length) toast.warning(warnings.join('\n'), t('settings.savedNotApplied'))
    } catch (err) {
      toast.error(failureText(t('settings.tunnelOffFailed'), err))
    } finally {
      setTunnelTurningOff(false)
    }
  }, [userId, toast, queryClient, t])

  // The person's own tunnel state, with its off control.
  const ownTunnelStatus = (
    <TunnelStatusReadOnly
      key={tunnelStatusKey}
      perPerson
      canManage={canManageTunnels}
      flagOn={settings.tunnelsEnabled}
      onTurnOff={turnOwnTunnelOff}
      turningOff={tunnelTurningOff}
      actingAs={tunnelActingAs}
    />
  )

  const updateSetting = useCallback(<K extends keyof UserSettings>(field: K, value: UserSettings[K]) => {
    setSettingsEdits(prev => ({ ...prev, [field]: value }))
    setSettingsDirty(true)
  }, [])

  const toggleFieldVisibility = useCallback((field: string) => {
    setVisibleFields(prev => ({ ...prev, [field]: !prev[field] }))
  }, [])

  const openRotationModal = useCallback((settingsField: string) => {
    const toolName = ROTATION_TOOL_BY_FIELD[settingsField]
    if (!toolName) return
    const existing = rotationConfigs[toolName]
    setRotationModal(toolName)
    setRotationDraft({
      extraKeys: '',
      rotateEveryN: existing?.rotateEveryN ?? 10,
    })
    setRotationDraftDirty(false)
  }, [rotationConfigs])

  const closeRotationModal = useCallback(() => {
    setRotationModal(null)
    setRotationDraft({ extraKeys: '', rotateEveryN: 10 })
    setRotationDraftDirty(false)
  }, [])

  const saveRotationDraft = useCallback(() => {
    if (!rotationModal) return
    const existing = rotationConfigs[rotationModal]
    if (rotationDraftDirty) {
      // User typed new keys - send them (may be empty to clear)
      const keys = rotationDraft.extraKeys.split('\n').filter(k => k.trim())
      setRotationEdits(prev => ({
        ...prev,
        [rotationModal]: {
          extraKeyCount: keys.length,
          rotateEveryN: Math.max(1, rotationDraft.rotateEveryN),
          _extraKeys: rotationDraft.extraKeys,
        } as RotationInfo & { _extraKeys: string },
      }))
    } else {
      // Only rotateEveryN changed - preserve existing keys
      setRotationEdits(prev => ({
        ...prev,
        [rotationModal]: {
          extraKeyCount: existing?.extraKeyCount ?? 0,
          rotateEveryN: Math.max(1, rotationDraft.rotateEveryN),
        },
      }))
    }
    setSettingsDirty(true)
    closeRotationModal()
  }, [rotationModal, rotationDraft, rotationDraftDirty, rotationConfigs, closeRotationModal])

  const clearRotationConfig = useCallback(() => {
    if (!rotationModal) return
    setRotationEdits(prev => ({
      ...prev,
      [rotationModal]: {
        extraKeyCount: 0,
        rotateEveryN: 10,
        _extraKeys: '',
      } as RotationInfo & { _extraKeys: string },
    }))
    setSettingsDirty(true)
    closeRotationModal()
  }, [rotationModal, closeRotationModal])

  // --- API Keys Import / Export ---------------------------------------------------

  const downloadKeysTemplate = useCallback(() => {
    const keyFields: Record<string, string> = {}
    const tunnelFields: Record<string, string> = {}
    for (const [k, v] of Object.entries(settings)) {
      if (['ngrokAuthtoken', 'chiselServerUrl', 'chiselAuth'].includes(k)) {
        tunnelFields[k] = v
      } else {
        keyFields[k] = v
      }
    }
    const template = buildTemplate(keyFields, tunnelFields)
    const json = templateToJson(template)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'redamon-api-keys-template.json'
    a.click()
    URL.revokeObjectURL(url)
    toast.success(t('settings.templateDownloaded'))
  }, [settings, toast, t])

  const handleKeysFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (importFileRef.current) importFileRef.current.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const raw = reader.result as string
      const result = validateAndParse(raw, file.size)
      if (isValidationError(result)) {
        toast.error(result.message)
        return
      }
      if (result.keyCount === 0 && result.rotationCount === 0 && result.tunnelingCount === 0) {
        toast.error(t('settings.noKeysToImport'))
        return
      }
      setPendingImport(result)
    }
    reader.onerror = () => toast.error(t('settings.readFileFailed'))
    reader.readAsText(file)
  }, [t])

  const confirmImport = useCallback(() => {
    if (!pendingImport) return
    setSettingsEdits(prev => ({ ...prev, ...pendingImport.keys, ...(canManageTunnels ? pendingImport.tunneling : {}) }))
    for (const [tool, cfg] of Object.entries(pendingImport.rotation)) {
      setRotationEdits(prev => ({
        ...prev,
        [tool]: {
          extraKeyCount: cfg.extraKeys.length,
          rotateEveryN: cfg.rotateEveryN,
          _extraKeys: cfg.extraKeys.join('\n'),
        } as RotationInfo & { _extraKeys: string },
      }))
    }
    setSettingsDirty(true)
    setPendingImport(null)
    toast.success(t('settings.keysImported'))
  }, [pendingImport, canManageTunnels, t])

  const searchParams = useSearchParams()
  const validTabs = ['providers', 'skills', 'chat-skills', 'tradecraft', 'keys', 'mcp', 'mcp-tokens', 'system']
  const initialTab = searchParams.get('tab') || 'providers'
  const [activeTab, setActiveTab] = useState(validTabs.includes(initialTab) ? initialTab : 'providers')

  // Unsaved-changes guard. Each tab hosts a distinct form: the API Keys tab uses
  // the page-level `settingsDirty`; the providers/mcp/tradecraft tabs have child
  // forms with local state that unmounts on tab switch, so they report dirtiness
  // up via `childDirty`. Switching tabs, sidebar nav, and browser refresh all
  // prompt when the tab being left has unsaved edits.
  const [childDirty, setChildDirty] = useState(false)
  const pageDirty = settingsDirty || childDirty
  const { confirmDiscard } = useUnsavedChangesGuard(pageDirty)

  const switchTab = useCallback(async (next: string) => {
    if (next === activeTab) return
    const leavingDirty = (activeTab === 'keys' && settingsDirty) || childDirty
    if (leavingDirty && !(await confirmDiscard())) return
    setChildDirty(false)
    setActiveTab(next)
  }, [activeTab, settingsDirty, childDirty, confirmDiscard])

  // API usage report: one report for every saved key, reachable from the API
  // Keys tab and the LLM Providers tab.
  const extraKeyCounts = useMemo(
    () => Object.fromEntries(Object.entries(rotationConfigs).map(([tool, r]) => [tool, r.extraKeyCount])),
    [rotationConfigs],
  )
  const llmUsageRows = useMemo(
    () => providers.filter(p => p.id).map(p => ({
      id: p.id!, providerType: p.providerType, name: p.name, apiKey: p.apiKey, baseUrl: p.baseUrl,
      awsRegion: p.awsRegion, awsAccessKeyId: p.awsAccessKeyId, awsBearerToken: p.awsBearerToken,
    })),
    [providers],
  )
  const llmUsageHints = useMemo(
    () => Object.fromEntries(llmUsageRows.map(r => [r.id, llmInventoryHint(r)])),
    [llmUsageRows],
  )
  const apiUsage = useApiUsageReport({
    userId,
    active: activeTab === 'keys' || activeTab === 'providers',
    settingsDirty,
    saveSettings,
    values: settings as unknown as Record<string, unknown>,
    extraKeyCounts,
    llmRows: llmUsageRows,
    llmLabel: getProviderLabel,
  })

  if (!userId) {
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: '12px' }}>
          <span>{t('settings.globalTitle')} <span style={{ fontSize: '0.55em', fontWeight: 400, opacity: 0.5 }}>({t('settings.userScopedShort')})</span></span>
          <WikiInfoButton target="settings" title={t('settings.openGlobalWiki')} />
        </h1>
        <div className={styles.emptyState}>{t('settings.selectUser')}</div>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>{t('settings.globalTitle')} <span style={{ fontSize: '0.55em', fontWeight: 400, opacity: 0.5 }}>({t('settings.userScopedShort')})</span></h1>
      <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '0 0 var(--space-4)' }}>
        {t('settings.personalDescription')}
      </p>

      <div className={styles.tabBar}>
        <button className={`${styles.tab} ${activeTab === 'providers' ? styles.tabActive : ''}`} onClick={() => switchTab('providers')}>
          {t('settings.llmProviders')}
        </button>
        <button className={`${styles.tab} ${activeTab === 'skills' ? styles.tabActive : ''}`} onClick={() => switchTab('skills')}>
          <Swords size={14} /> {t('settings.agentSkills')}
        </button>
        <button className={`${styles.tab} ${activeTab === 'chat-skills' ? styles.tabActive : ''}`} onClick={() => switchTab('chat-skills')}>
          <BookOpen size={14} /> {t('settings.chatSkills')}
        </button>
        <button className={`${styles.tab} ${activeTab === 'tradecraft' ? styles.tabActive : ''}`} onClick={() => switchTab('tradecraft')}>
          <BookOpen size={14} /> {t('settings.tradecraft')}
        </button>
        <button className={`${styles.tab} ${activeTab === 'keys' ? styles.tabActive : ''}`} onClick={() => switchTab('keys')}>
          {t('settings.apiKeysTunneling')}
        </button>
        <button className={`${styles.tab} ${activeTab === 'mcp' ? styles.tabActive : ''}`} onClick={() => switchTab('mcp')}>
          <Server size={14} /> {t('settings.mcpToolPlugins')}
        </button>
        <button className={`${styles.tab} ${activeTab === 'mcp-tokens' ? styles.tabActive : ''}`} onClick={() => switchTab('mcp-tokens')}>
          <KeyRound size={14} /> {t('settings.mcpTokens')}
        </button>
        <button className={`${styles.tab} ${activeTab === 'system' ? styles.tabActive : ''}`} onClick={() => switchTab('system')}>
          <Info size={14} /> {t('settings.system')}
        </button>
      </div>

      {/* Tab: LLM Providers */}
      {activeTab === 'providers' && <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span>{t('settings.llmProviders')}</span>
            <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/AI-Model-Providers" title={t('settings.openModelProvidersWiki')} />
          </h2>
          <div className={styles.sectionHeaderActions}>
            <ApiUsageControls controller={apiUsage} buttonClassName={styles.sectionHeaderBtn} />
            {!providerFormOpen && (
              <button className="primaryButton" onClick={() => setShowProviderForm(true)}>
                <Plus size={14} /> {t('settings.addProvider')}
              </button>
            )}
          </div>
        </div>
        <p className={styles.sectionHint}>
          {t('settings.providersDescription')}
        </p>

        {/* Provider form */}
        {(showProviderForm || editingProvider) && (
          <LlmProviderForm
            userId={userId}
            provider={editingProvider}
            existingProviderTypes={providers.map(p => p.providerType)}
            onDirtyChange={setChildDirty}
            onSave={() => {
              setShowProviderForm(false)
              setEditingProvider(null)
            }}
            onCancel={() => {
              setShowProviderForm(false)
              setEditingProvider(null)
            }}
          />
        )}

        {/* Provider list */}
        {!providerFormOpen && (
          providersLoading ? (
            <div className={styles.emptyState}><Loader2 size={16} className={styles.spin} /> {t('settings.loadingProviders')}</div>
          ) : providersError ? (
            <div className={styles.emptyState} role="alert">
              {providersError}.{' '}
              <button type="button" className="textButton" onClick={retryProviders}>{t('settings.retry')}</button>
            </div>
          ) : chatProviders.length === 0 ? (
            <div className={styles.emptyState}>{t('settings.noProvidersConfigured')}</div>
          ) : (
            <div className={styles.providerList}>
              {chatProviders.map((p: ProviderData) => {
                const Icon = getProviderIconComponent(p.providerType)
                return (
                <div key={p.id} className={styles.providerCard}>
                  <span className={styles.providerIcon} aria-label={getProviderLabel(p.providerType)}>
                    {Icon ? <Icon size={28} /> : null}
                  </span>
                  <div className={styles.providerInfo}>
                    <div className={styles.providerName}>{p.name}</div>
                    <div className={styles.providerMeta}>
                      {getProviderLabel(p.providerType)}
                      {p.providerType === 'openai_compatible' && p.modelIdentifier && ` - ${p.modelIdentifier}`}
                    </div>
                    {p.id && <ApiUsageLlmChip report={apiUsage.meta?.report} providerId={p.id} hint={llmUsageHints[p.id]} />}
                  </div>
                  <div className={styles.providerActions}>
                    <button className="iconButton" title={t('settings.edit')} onClick={() => setEditingProvider(p)}>
                      <Pencil size={14} />
                    </button>
                    <button className="iconButton" title={t('settings.delete')} onClick={() => deleteProvider(p.id!)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                )
              })}
            </div>
          )
        )}

        {!showProviderForm && !editingProvider && (
          <JevProviderSection
            userId={userId}
            providers={jevProviders}
            editingProvider={editingJevProvider}
            loading={providersLoading}
            error={!!providersError}
            errorText={providersError ?? undefined}
            onRetry={retryProviders}
            formOpen={jevFormOpen}
            onOpenForm={provider => { setEditingJevProvider(provider); setJevFormOpen(true) }}
            onFormDone={saved => {
              setJevFormOpen(false)
              setEditingJevProvider(null)
              if (saved) notifyJevProviderChanged()
            }}
            onDelete={id => deleteProvider(
              id, t('settings.deleteJevProviderConfirm'))}
            onDirtyChange={setChildDirty}
            usageChip={provider => provider.id
              ? <ApiUsageLlmChip report={apiUsage.meta?.report} providerId={provider.id} hint={llmUsageHints[provider.id]} />
              : null}
          />
        )}

        {!providerFormOpen && <InstanceLlmProviders onCount={setInstanceProviderCount} />}

        {!providerFormOpen && (
          <FeatureModelsSection
            userId={userId}
            providersCount={chatProviders.length + instanceProviderCount}
            providersLoading={providersLoading}
          />
        )}
      </div>}

      {/* Tab: Agent Skills */}
      {activeTab === 'skills' && <AgentSkillsTab userId={userId} />}

      {/* Tab: Chat Skills */}
      {activeTab === 'chat-skills' && <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <BookOpen size={16} /> {t('settings.chatSkills')}
            <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Chat-Skills" title={t('settings.openChatSkillsWiki')} />
          </h2>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              className="secondaryButton"
              onClick={importCommunityChatSkills}
              disabled={importingChatSkills}
            >
              {importingChatSkills ? <Loader2 size={14} className={styles.spin} /> : <Download size={14} />}
              {t('settings.importFromCommunity')}
            </button>
            <label className="primaryButton" style={{ cursor: 'pointer' }}>
              <Upload size={14} /> {t('settings.uploadSkillMarkdown')}
              <input
                type="file"
                accept=".md"
                style={{ display: 'none' }}
                onChange={handleChatSkillUpload}
              />
            </label>
          </div>
        </div>
        <p className={styles.sectionHint}>
          {t('settings.chatSkillsDescription')} <code>/skill &lt;name&gt;</code>。
        </p>

        {chatSkillsLoading ? (
          <div className={styles.emptyState}><Loader2 size={16} className={styles.spin} /> {t('settings.loading')}</div>
        ) : chatSkillsError ? (
          <div className={styles.emptyState} role="alert">
            {chatSkillsError}.{' '}
            <button type="button" className="textButton" onClick={fetchChatSkills}>{t('settings.retry')}</button>
          </div>
        ) : chatSkills.length === 0 ? (
          <div className={styles.emptyState}>{t('settings.noChatSkills')}</div>
        ) : (
          <div className={styles.providerList}>
            {chatSkills.map(skill => (
              <div key={skill.id} className={styles.providerCard}>
                <span className={styles.providerIcon}><BookOpen size={16} /></span>
                <div className={styles.providerInfo}>
                  <div className={styles.providerName}>
                    {skill.name}
                    {skill.category && (
                      <span style={{
                        marginLeft: '8px',
                        fontSize: '10px',
                        fontWeight: 500,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: 'var(--bg-tertiary)',
                        color: 'var(--text-secondary)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                      }}>
                        {({ general: t('settings.categoryGeneral'), vulnerabilities: t('settings.categoryVulnerabilities'), tooling: t('settings.categoryTooling'), scan_modes: t('settings.categoryScanModes'), frameworks: t('settings.categoryFrameworks'), technologies: t('settings.categoryTechnologies'), protocols: t('settings.categoryProtocols'), coordination: t('settings.categoryCoordination'), cloud: t('settings.categoryCloud'), mobile: t('settings.categoryMobile'), api_security: t('settings.categoryApiSecurity'), wireless: t('settings.categoryWireless'), network: t('settings.categoryNetwork'), active_directory: t('settings.categoryActiveDirectory'), social_engineering: t('settings.categorySocialEngineering'), reporting: t('settings.categoryReporting') } as Record<string, string>)[skill.category] ?? skill.category}
                      </span>
                    )}
                  </div>
                  <div className={styles.providerMeta}>
                    {skill.description || <span style={{ opacity: 0.5, fontStyle: 'italic' }}>{t('settings.noDescription')}</span>}
                  </div>
                  <div className={styles.providerMeta}>
                    {t('settings.uploadedDate').replace('{date}', new Date(skill.createdAt).toLocaleDateString(locale === 'zh-CN' ? 'zh-CN' : 'en-US'))}
                  </div>
                </div>
                <div className={styles.providerActions}>
                  <button className="iconButton" title={t('settings.editDescription')} onClick={() => openEditChatDescription(skill.id)}>
                    <Pencil size={14} />
                  </button>
                  <button className="iconButton" title={t('settings.download')} onClick={() => downloadChatSkill(skill.id, skill.name)}>
                    <Download size={14} />
                  </button>
                  <button className="iconButton" title={t('settings.deleteChatSkill')} onClick={() => deleteChatSkill(skill.id)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>}

      {/* Tab: Tradecraft Resources */}
      {activeTab === 'tradecraft' && <TradecraftTab userId={userId!} onDirtyChange={setChildDirty} />}

      {/* Tab: API Keys & Tunneling */}
      {activeTab === 'keys' && <>
        {/* Outside the card: a sticky element only sticks inside its parent,
            and this Save also covers the Reverse Shells section below. */}
        <div className={`${styles.sectionHeader} ${styles.stickyHeader} ${styles.cardHeader}`}>
          <h2 className={styles.sectionTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span>{t('settings.apiKeys')}</span>
            <WikiInfoButton target="settings" title={t('settings.openGlobalWiki')} />
          </h2>
          <div className={styles.sectionHeaderActions}>
            <ApiUsageControls controller={apiUsage} buttonClassName={styles.sectionHeaderBtn} />
            <button className={styles.sectionHeaderBtn} onClick={downloadKeysTemplate} title={t('settings.downloadTemplateHint')}>
              <Download size={13} /> {t('settings.downloadTemplate')}
            </button>
            <button className={styles.sectionHeaderBtn} onClick={() => importFileRef.current?.click()} title={t('settings.importKeysHint')}>
              <Upload size={13} /> {t('settings.importKeys')}
            </button>
            <input
              ref={importFileRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleKeysFileSelect}
            />
            {settingsLoaded && (
              <>
                {settingsDirty && <span className={styles.unsavedHint} role="status">{t('settings.unsavedChanges')}</span>}
                <button className="primaryButton" onClick={saveSettings} disabled={!settingsDirty || settingsSaving}>
                  {settingsSaving && <Loader2 size={14} className={styles.spin} />}
                  {t('settings.saveSettings')}
                </button>
              </>
            )}
          </div>
        </div>
        <div className={`${styles.section} ${styles.cardBody}`}>
        {settingsLoading ? (
          <div className={styles.emptyState}><Loader2 size={16} className={styles.spin} /> {t('settings.loading')}</div>
        ) : settingsLoadError ? (
          <div className={styles.emptyState} role="alert">
            {t('settings.loadErrorNote').replace('{error}', settingsLoadError)}{' '}
            <button type="button" className="textButton" onClick={retrySettings}>{t('settings.retry')}</button>
          </div>
        ) : (
          <div className={styles.settingsGrid}>
            {/* Each drawer carries its own anchor and title, so neither needs
                a KeyGroup header above it. */}
            <CredentialDrawer
              id="github-keys"
              title={t('settings.githubSupplyChainTitle')}
              intro={t('settings.githubSupplyChainIntro')}
              groups={githubKeyGroups()}
              value={name => (settings as unknown as Record<string, string>)[name] ?? ''}
              isSet={name => !!(settings as unknown as Record<string, string>)[name]}
              visible={name => !!visibleFields[name]}
              onToggleVisibility={toggleFieldVisibility}
              onChange={(name, v) => updateSetting(name as keyof typeof settings, v)}
            />

            <CredentialDrawer
              id="trufflehog-keys"
              title={t('settings.secretMultiscannerTitle')}
              intro={t('settings.secretMultiscannerIntro')}
              groups={trufflehogKeyGroups()}
              value={name => (settings as unknown as Record<string, string>)[name] ?? ''}
              isSet={name => !!(settings as unknown as Record<string, string>)[name]}
              visible={name => !!visibleFields[name]}
              onToggleVisibility={toggleFieldVisibility}
              onChange={(name, v) => updateSetting(name as keyof typeof settings, v)}
            />

            <SecretField
              {...keyText('tavilyApiKey', t)}
              badges={['AI Agent']}
              value={settings.tavilyApiKey}
              visible={!!visibleFields.tavilyApiKey}
              onToggle={() => toggleFieldVisibility('tavilyApiKey')}
              onChange={v => updateSetting('tavilyApiKey', v)}
              onConfigureRotation={() => openRotationModal('tavilyApiKey')}
              rotationInfo={rotationConfigs.tavily || null}
            />
            <SecretField
              {...keyText('shodanApiKey', t)}
              badges={['AI Agent', 'Recon Pipeline', 'Standalone + Uncover']}
              value={settings.shodanApiKey}
              visible={!!visibleFields.shodanApiKey}
              onToggle={() => toggleFieldVisibility('shodanApiKey')}
              onChange={v => updateSetting('shodanApiKey', v)}
              onConfigureRotation={() => openRotationModal('shodanApiKey')}
              rotationInfo={rotationConfigs.shodan || null}
            />
            <SecretField
              {...keyText('serpApiKey', t)}
              badges={['AI Agent']}
              value={settings.serpApiKey}
              visible={!!visibleFields.serpApiKey}
              onToggle={() => toggleFieldVisibility('serpApiKey')}
              onChange={v => updateSetting('serpApiKey', v)}
              onConfigureRotation={() => openRotationModal('serpApiKey')}
              rotationInfo={rotationConfigs.serp || null}
            />
            <SecretField
              {...keyText('wpscanApiToken', t)}
              badges={['AI Agent']}
              value={settings.wpscanApiToken}
              visible={!!visibleFields.wpscanApiToken}
              onToggle={() => toggleFieldVisibility('wpscanApiToken')}
              onChange={v => updateSetting('wpscanApiToken', v)}
              onConfigureRotation={() => openRotationModal('wpscanApiToken')}
              rotationInfo={rotationConfigs.wpscan || null}
            />
            <SecretField
              {...keyText('pdcpApiKey', t)}
              badges={['AI Agent']}
              value={settings.pdcpApiKey}
              visible={!!visibleFields.pdcpApiKey}
              onToggle={() => toggleFieldVisibility('pdcpApiKey')}
              onChange={v => updateSetting('pdcpApiKey', v)}
              onConfigureRotation={() => openRotationModal('pdcpApiKey')}
              rotationInfo={rotationConfigs.pdcp || null}
            />
            <SecretField
              {...keyText('nvdApiKey', t)}
              badges={['Recon Pipeline']}
              value={settings.nvdApiKey}
              visible={!!visibleFields.nvdApiKey}
              onToggle={() => toggleFieldVisibility('nvdApiKey')}
              onChange={v => updateSetting('nvdApiKey', v)}
              onConfigureRotation={() => openRotationModal('nvdApiKey')}
              rotationInfo={rotationConfigs.nvd || null}
            />
            <SecretField
              {...keyText('vulnersApiKey', t)}
              badges={['Recon Pipeline']}
              value={settings.vulnersApiKey}
              visible={!!visibleFields.vulnersApiKey}
              onToggle={() => toggleFieldVisibility('vulnersApiKey')}
              onChange={v => updateSetting('vulnersApiKey', v)}
              onConfigureRotation={() => openRotationModal('vulnersApiKey')}
              rotationInfo={rotationConfigs.vulners || null}
            />
            <SecretField
              {...keyText('urlscanApiKey', t)}
              badges={['AI Agent', 'Recon Pipeline']}
              value={settings.urlscanApiKey}
              visible={!!visibleFields.urlscanApiKey}
              onToggle={() => toggleFieldVisibility('urlscanApiKey')}
              onChange={v => updateSetting('urlscanApiKey', v)}
              onConfigureRotation={() => openRotationModal('urlscanApiKey')}
              rotationInfo={rotationConfigs.urlscan || null}
            />

            <SecretField
              {...keyText('censysApiToken', t)}
              badges={['Recon Pipeline', 'Standalone + Uncover']}
              value={settings.censysApiToken}
              visible={!!visibleFields.censysApiToken}
              onToggle={() => toggleFieldVisibility('censysApiToken')}
              onChange={v => updateSetting('censysApiToken', v)}
            />
            <SecretField
              {...keyText('censysOrgId', t)}
              badges={['Recon Pipeline', 'Standalone + Uncover']}
              value={settings.censysOrgId}
              visible={!!visibleFields.censysOrgId}
              onToggle={() => toggleFieldVisibility('censysOrgId')}
              onChange={v => updateSetting('censysOrgId', v)}
            />
            <SecretField
              {...keyText('fofaApiKey', t)}
              badges={['Recon Pipeline', 'Standalone + Uncover']}
              value={settings.fofaApiKey}
              visible={!!visibleFields.fofaApiKey}
              onToggle={() => toggleFieldVisibility('fofaApiKey')}
              onChange={v => updateSetting('fofaApiKey', v)}
              onConfigureRotation={() => openRotationModal('fofaApiKey')}
              rotationInfo={rotationConfigs.fofa || null}
            />
            <SecretField
              {...keyText('otxApiKey', t)}
              badges={['Recon Pipeline']}
              value={settings.otxApiKey}
              visible={!!visibleFields.otxApiKey}
              onToggle={() => toggleFieldVisibility('otxApiKey')}
              onChange={v => updateSetting('otxApiKey', v)}
              onConfigureRotation={() => openRotationModal('otxApiKey')}
              rotationInfo={rotationConfigs.otx || null}
            />
            <SecretField
              {...keyText('netlasApiKey', t)}
              badges={['Recon Pipeline', 'Standalone + Uncover']}
              value={settings.netlasApiKey}
              visible={!!visibleFields.netlasApiKey}
              onToggle={() => toggleFieldVisibility('netlasApiKey')}
              onChange={v => updateSetting('netlasApiKey', v)}
              onConfigureRotation={() => openRotationModal('netlasApiKey')}
              rotationInfo={rotationConfigs.netlas || null}
            />
            <SecretField
              {...keyText('virusTotalApiKey', t)}
              badges={['Recon Pipeline']}
              value={settings.virusTotalApiKey}
              visible={!!visibleFields.virusTotalApiKey}
              onToggle={() => toggleFieldVisibility('virusTotalApiKey')}
              onChange={v => updateSetting('virusTotalApiKey', v)}
              onConfigureRotation={() => openRotationModal('virusTotalApiKey')}
              rotationInfo={rotationConfigs.virustotal || null}
            />
            <SecretField
              {...keyText('zoomEyeApiKey', t)}
              badges={['Recon Pipeline', 'Standalone + Uncover']}
              value={settings.zoomEyeApiKey}
              visible={!!visibleFields.zoomEyeApiKey}
              onToggle={() => toggleFieldVisibility('zoomEyeApiKey')}
              onChange={v => updateSetting('zoomEyeApiKey', v)}
              onConfigureRotation={() => openRotationModal('zoomEyeApiKey')}
              rotationInfo={rotationConfigs.zoomeye || null}
            />
            <SecretField
              {...keyText('criminalIpApiKey', t)}
              badges={['Recon Pipeline', 'Standalone + Uncover']}
              value={settings.criminalIpApiKey}
              visible={!!visibleFields.criminalIpApiKey}
              onToggle={() => toggleFieldVisibility('criminalIpApiKey')}
              onChange={v => updateSetting('criminalIpApiKey', v)}
              onConfigureRotation={() => openRotationModal('criminalIpApiKey')}
              rotationInfo={rotationConfigs.criminalip || null}
            />
            <SecretField
              {...keyText('securitytrailsApiKey', t)}
              badges={['Recon Pipeline']}
              value={settings.securitytrailsApiKey}
              visible={!!visibleFields.securitytrailsApiKey}
              onToggle={() => toggleFieldVisibility('securitytrailsApiKey')}
              onChange={v => updateSetting('securitytrailsApiKey', v)}
              onConfigureRotation={() => openRotationModal('securitytrailsApiKey')}
              rotationInfo={rotationConfigs.securitytrails || null}
            />
            <SecretField
              {...keyText('viewdnsApiKey', t)}
              badges={['Recon Pipeline']}
              value={settings.viewdnsApiKey}
              visible={!!visibleFields.viewdnsApiKey}
              onToggle={() => toggleFieldVisibility('viewdnsApiKey')}
              onChange={v => updateSetting('viewdnsApiKey', v)}
              onConfigureRotation={() => openRotationModal('viewdnsApiKey')}
              rotationInfo={rotationConfigs.viewdns || null}
            />

            {/* Uncover group */}
            <div style={{ borderTop: '1px solid var(--border-secondary)', marginTop: '0.75rem', paddingTop: '0.75rem' }}>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                {t('settings.uncoverMultiEngineSearch')}
              </p>
            </div>
            <SecretField
              {...keyText('quakeApiKey', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.quakeApiKey}
              visible={!!visibleFields.quakeApiKey}
              onToggle={() => toggleFieldVisibility('quakeApiKey')}
              onChange={v => updateSetting('quakeApiKey', v)}
              onConfigureRotation={() => openRotationModal('quakeApiKey')}
              rotationInfo={rotationConfigs.quake || null}
            />
            <SecretField
              {...keyText('hunterApiKey', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.hunterApiKey}
              visible={!!visibleFields.hunterApiKey}
              onToggle={() => toggleFieldVisibility('hunterApiKey')}
              onChange={v => updateSetting('hunterApiKey', v)}
              onConfigureRotation={() => openRotationModal('hunterApiKey')}
              rotationInfo={rotationConfigs.hunter || null}
            />
            <SecretField
              {...keyText('publicWwwApiKey', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.publicWwwApiKey}
              visible={!!visibleFields.publicWwwApiKey}
              onToggle={() => toggleFieldVisibility('publicWwwApiKey')}
              onChange={v => updateSetting('publicWwwApiKey', v)}
              onConfigureRotation={() => openRotationModal('publicWwwApiKey')}
              rotationInfo={rotationConfigs.publicwww || null}
            />
            <SecretField
              {...keyText('hunterHowApiKey', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.hunterHowApiKey}
              visible={!!visibleFields.hunterHowApiKey}
              onToggle={() => toggleFieldVisibility('hunterHowApiKey')}
              onChange={v => updateSetting('hunterHowApiKey', v)}
              onConfigureRotation={() => openRotationModal('hunterHowApiKey')}
              rotationInfo={rotationConfigs.hunterhow || null}
            />
            <SecretField
              {...keyText('googleApiKey', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.googleApiKey}
              visible={!!visibleFields.googleApiKey}
              onToggle={() => toggleFieldVisibility('googleApiKey')}
              onChange={v => updateSetting('googleApiKey', v)}
            />
            <SecretField
              {...keyText('googleApiCx', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.googleApiCx}
              visible={!!visibleFields.googleApiCx}
              onToggle={() => toggleFieldVisibility('googleApiCx')}
              onChange={v => updateSetting('googleApiCx', v)}
            />
            <SecretField
              {...keyText('onypheApiKey', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.onypheApiKey}
              visible={!!visibleFields.onypheApiKey}
              onToggle={() => toggleFieldVisibility('onypheApiKey')}
              onChange={v => updateSetting('onypheApiKey', v)}
              onConfigureRotation={() => openRotationModal('onypheApiKey')}
              rotationInfo={rotationConfigs.onyphe || null}
            />
            <SecretField
              {...keyText('driftnetApiKey', t)}
              badges={['Uncover', 'Recon Pipeline']}
              value={settings.driftnetApiKey}
              visible={!!visibleFields.driftnetApiKey}
              onToggle={() => toggleFieldVisibility('driftnetApiKey')}
              onChange={v => updateSetting('driftnetApiKey', v)}
              onConfigureRotation={() => openRotationModal('driftnetApiKey')}
              rotationInfo={rotationConfigs.driftnet || null}
            />
          </div>
        )}
      </div>

      {/* Tunneling sub-section */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span>{t('settings.tunneling')}</span>
            <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Reverse-Shells" title={t('settings.openReverseShellsWiki')} />
          </h2>
        </div>
        <p className={styles.sectionHint}>
          {tunnelActingAs ? t('settings.tunnelActingAsHint') : canManageTunnels ? t('settings.tunnelManageHint') : t('settings.tunnelReadHint')}
        </p>
        {settingsLoading ? (
          <div className={styles.emptyState}><Loader2 size={16} className={styles.spin} /> {t('settings.loading')}</div>
        ) : settingsLoadError ? (
          <div className={styles.emptyState} role="alert">
            {settingsLoadError}. {t('settings.tunnelSaveBlockedUntilLoaded')}{' '}
            <button type="button" className="textButton" onClick={retrySettings}>{t('settings.retry')}</button>
          </div>
        ) : !canManageTunnels ? (
          ownTunnelStatus
        ) : (
          <>
          {ownTunnelStatus}
          <div className={styles.settingsGrid}>
            <div className="formGroup">
              <label className="formLabel" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={settings.tunnelsEnabled}
                  onChange={e => { setTunnelToggled(true); updateSetting('tunnelsEnabled', e.target.checked) }}
                />
                <span>{t('settings.enableTunnels')}</span>
              </label>
              <span className="formHint">{t('settings.tunnelEnableHint')}</span>
            </div>
            <SecretField
              label={t('settings.ngrokAuthTokenLabel')}
              hint={t('settings.ngrokTokenHint')}
              signupUrl="https://dashboard.ngrok.com/get-started/your-authtoken"
              value={settings.ngrokAuthtoken}
              visible={!!visibleFields.ngrokAuthtoken}
              onToggle={() => toggleFieldVisibility('ngrokAuthtoken')}
              onChange={v => updateSetting('ngrokAuthtoken', v)}
            />
            <div className="formGroup">
              <label className="formLabel">{t('settings.chiselServerUrl')}</label>
              <input
                className="textInput"
                type="text"
                value={settings.chiselServerUrl}
                onChange={e => updateSetting('chiselServerUrl', e.target.value)}
                placeholder={t('settings.chiselServerPlaceholder')}
              />
              <span className="formHint">
                {t('settings.chiselServerHint')} <code>chisel server -p 9090 --reverse</code>. {t('settings.chiselForwardsHint')}
              </span>
            </div>
            <SecretField
              label={t('settings.chiselAuthLabel')}
              inputId={secretFieldId('chiselAuth')}
              hint={t('settings.chiselAuthHint')}
              value={settings.chiselAuth}
              visible={!!visibleFields.chiselAuth}
              onToggle={() => toggleFieldVisibility('chiselAuth')}
              onChange={v => updateSetting('chiselAuth', v)}
            />
          </div>
          </>
        )}
      </div></>}

      {/* Tab: System */}
      {activeTab === 'mcp' && userId && <McpServersTab userId={userId} onDirtyChange={setChildDirty} />}
      {activeTab === 'mcp-tokens' && userId && <McpTokensTab userId={userId} onDirtyChange={setChildDirty} />}

      {activeTab === 'system' && (
        <>
          <SystemSection />
        </>
      )}

      {/* Chat Skill upload modal */}
      <Modal
        isOpen={chatSkillNameModal}
        onClose={() => { setChatSkillNameModal(false); setPendingChatSkillContent(''); setPendingChatSkillName(''); setPendingChatSkillDescription(''); setPendingChatSkillCategory('general') }}
        title={t('settings.uploadChatSkill')}
        size="small"
        footer={
          <>
            <button
              className="secondaryButton"
              onClick={() => { setChatSkillNameModal(false); setPendingChatSkillContent(''); setPendingChatSkillName(''); setPendingChatSkillDescription(''); setPendingChatSkillCategory('general') }}
            >
              {t('settings.cancel')}
            </button>
            <button
              className="primaryButton"
              disabled={!pendingChatSkillName.trim() || chatSkillUploading}
              onClick={confirmChatSkillUpload}
            >
              {chatSkillUploading ? <Loader2 size={14} className={styles.spin} /> : <Upload size={14} />}
              {t('settings.upload')}
            </button>
          </>
        }
      >
        <div className="formGroup">
          <label className="formLabel">{t('settings.skillName')}</label>
          <input
            className="textInput"
            type="text"
            value={pendingChatSkillName}
            onChange={(e) => setPendingChatSkillName(e.target.value)}
            placeholder={t('settings.skillNamePlaceholder')}
            autoFocus
          />
        </div>
        <div className="formGroup" style={{ marginTop: '12px' }}>
          <label className="formLabel">{t('settings.description')}</label>
          <textarea
            className="textInput"
            rows={3}
            value={pendingChatSkillDescription}
            onChange={(e) => setPendingChatSkillDescription(e.target.value)}
            placeholder={t('settings.skillDescriptionPlaceholder')}
            maxLength={500}
          />
          <span className="formHint">
            {t('settings.optionalSkillDescription')}
          </span>
        </div>
        <div className="formGroup" style={{ marginTop: '12px' }}>
          <label className="formLabel">{t('settings.category')}</label>
          <select
            className="textInput"
            value={pendingChatSkillCategory}
            onChange={(e) => setPendingChatSkillCategory(e.target.value)}
          >
            <option value="general">{t('settings.categoryGeneral')}</option>
            <option value="vulnerabilities">{t('settings.categoryVulnerabilities')}</option>
            <option value="tooling">{t('settings.categoryTooling')}</option>
            <option value="scan_modes">{t('settings.categoryScanModes')}</option>
            <option value="frameworks">{t('settings.categoryFrameworks')}</option>
            <option value="technologies">{t('settings.categoryTechnologies')}</option>
            <option value="protocols">{t('settings.categoryProtocols')}</option>
            <option value="coordination">{t('settings.categoryCoordination')}</option>
            <option value="cloud">{t('settings.categoryCloud')}</option>
            <option value="mobile">{t('settings.categoryMobile')}</option>
            <option value="api_security">{t('settings.categoryApiSecurity')}</option>
            <option value="wireless">{t('settings.categoryWireless')}</option>
            <option value="network">{t('settings.categoryNetwork')}</option>
            <option value="active_directory">{t('settings.categoryActiveDirectory')}</option>
            <option value="social_engineering">{t('settings.categorySocialEngineering')}</option>
            <option value="reporting">{t('settings.categoryReporting')}</option>
          </select>
          <span className="formHint">
            {t('settings.categorizeSkillHint')}
          </span>
        </div>
      </Modal>

      {/* Chat Skill edit description modal */}
      <Modal
        isOpen={editChatDescModal}
        onClose={() => { setEditChatDescModal(false); setEditingChatSkillId(''); setEditingChatSkillDescription('') }}
        title={t('settings.editChatSkillDescription')}
        size="small"
        footer={
          <>
            <button
              className="secondaryButton"
              onClick={() => { setEditChatDescModal(false); setEditingChatSkillId(''); setEditingChatSkillDescription('') }}
            >
              {t('settings.cancel')}
            </button>
            <button
              className="primaryButton"
              disabled={editChatDescSaving}
              onClick={saveEditChatDescription}
            >
              {editChatDescSaving ? <Loader2 size={14} className={styles.spin} /> : <Pencil size={14} />}
              {t('settings.save')}
            </button>
          </>
        }
      >
        <div className="formGroup">
          <label className="formLabel">{t('settings.description')}</label>
          <textarea
            className="textInput"
            rows={3}
            value={editingChatSkillDescription}
            onChange={(e) => setEditingChatSkillDescription(e.target.value)}
            placeholder={t('settings.skillDescriptionPlaceholder')}
            maxLength={500}
            autoFocus
          />
          <span className="formHint">
            {t('settings.optionalSkillDescription')}
          </span>
        </div>
      </Modal>

      {apiUsage.view !== 'closed' && <ApiUsageReportModal controller={apiUsage} />}

      {settingsStepUp && (
        <StepUpModal
          isOpen
          title={t('settings.confirmNewEndpoint')}
          message={t('settings.confirmNewEndpointMessage')}
          confirmLabel={t('settings.save')}
          onConfirm={settingsStepUp.retry}
          onClose={() => { settingsStepUp.cancel(); setSettingsStepUp(null) }}
        />
      )}

      {/* Key Rotation Modal */}
      <Modal
        isOpen={!!rotationModal}
        onClose={closeRotationModal}
        title={`${t('settings.keyRotation')} - ${rotationModal || ''}`}
        size="small"
        footer={
          <>
            {rotationConfigs[rotationModal || '']?.extraKeyCount > 0 && !rotationDraftDirty && (
              <button className="secondaryButton" onClick={clearRotationConfig} style={{ marginRight: 'auto' }}>
                {t('settings.clearAllExtraKeys')}
              </button>
            )}
            <button className="secondaryButton" onClick={closeRotationModal}>{t('settings.cancel')}</button>
            <button
              className="primaryButton"
              onClick={saveRotationDraft}
              disabled={!rotationDraftDirty && rotationDraft.rotateEveryN === (rotationConfigs[rotationModal || '']?.rotateEveryN ?? 10)}
            >
              {t('settings.save')}
            </button>
          </>
        }
      >
        <div className="formGroup">
          <label className="formLabel">{t('settings.extraApiKeys')}</label>
          {rotationConfigs[rotationModal || '']?.extraKeyCount > 0 && !rotationDraftDirty ? (
            <>
              <div style={{
                padding: '10px 12px',
                background: 'var(--accent-secondary-subtle)',
                borderRadius: '6px',
                fontSize: '12px',
                color: 'var(--accent-secondary)',
                marginBottom: '8px',
              }}>
                {t('settings.extraKeysConfigured').replace('{count}', String(rotationConfigs[rotationModal || '']?.extraKeyCount ?? 0))}
              </div>
              <textarea
                className="textInput"
                rows={5}
                value={rotationDraft.extraKeys}
                onChange={e => {
                  setRotationDraft(prev => ({ ...prev, extraKeys: e.target.value }))
                  setRotationDraftDirty(true)
                }}
                placeholder={t('settings.pasteApiKeys')}
                style={{ fontFamily: 'monospace', fontSize: '12px' }}
              />
            </>
          ) : (
            <textarea
              className="textInput"
              rows={5}
              value={rotationDraft.extraKeys}
              onChange={e => {
                setRotationDraft(prev => ({ ...prev, extraKeys: e.target.value }))
                setRotationDraftDirty(true)
              }}
              placeholder={t('settings.pasteApiKeys')}
              style={{ fontFamily: 'monospace', fontSize: '12px' }}
              autoFocus
            />
          )}
          <span className="formHint">
            {t('settings.rotationPoolHint')}
          </span>
        </div>
        <div className="formGroup" style={{ marginTop: '12px' }}>
          <label className="formLabel">{t('settings.rotateEveryCalls')}</label>
          <input
            className="textInput"
            type="number"
            min={1}
            value={rotationDraft.rotateEveryN}
            onChange={e => setRotationDraft(prev => ({ ...prev, rotateEveryN: parseInt(e.target.value, 10) || 10 }))}
            style={{ width: '120px' }}
          />
          <span className="formHint">
            {t('settings.rotationIntervalHint')}
          </span>
        </div>
      </Modal>

      {/* Import Keys Confirmation Modal */}
      <Modal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        title={t('settings.importApiKeys')}
        size="small"
        footer={
          <>
            <button className="secondaryButton" onClick={() => setPendingImport(null)}>{t('settings.cancel')}</button>
            <button className="primaryButton" onClick={confirmImport}>
              <Upload size={14} /> {t('settings.importKeys')}
            </button>
          </>
        }
      >
        {pendingImport && (
          <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            <p style={{ marginBottom: '12px' }}>{t('settings.importPreviewHeading')}</p>
            <ul style={{ margin: 0, paddingLeft: '18px' }}>
              {pendingImport.keyCount > 0 && <li><strong>{pendingImport.keyCount}</strong> {t('settings.apiKeyCount')}</li>}
              {pendingImport.rotationCount > 0 && <li><strong>{pendingImport.rotationCount}</strong> {t('settings.rotationConfigCount')}</li>}
              {pendingImport.tunnelingCount > 0 && <li><strong>{pendingImport.tunnelingCount}</strong> {t('settings.tunnelingFieldCount')}{!canManageTunnels && ` ${t('settings.notImportedTunnelFields')}`}</li>}
            </ul>
            <p style={{ marginTop: '12px', fontSize: '12px', color: 'var(--text-tertiary)' }}>
              {t('settings.importPreviewNotice')}
            </p>
          </div>
        )}
      </Modal>

    </div>
  )
}

// ---------------------------------------------------------------------------
// System Section (version info + update check)
// ---------------------------------------------------------------------------

function SystemSection() {
  const { t } = useI18n()
  const { currentVersion, latestVersion, changelog, updateAvailable, loading } = useVersionCheck()

  const [copied, setCopied] = useState(false)
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(new Set())

  const handleCopy = useCallback(() => {
    copyText('./redamon.sh update').then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [])

  const toggleVersion = (version: string) => {
    setExpandedVersions(prev => {
      const next = new Set(prev)
      if (next.has(version)) next.delete(version)
      else next.add(version)
      return next
    })
  }

  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <Info size={16} /> {t('settings.system')}
          <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Troubleshooting" title={t('settings.openTroubleshootingWiki')} />
        </h2>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {/* Version info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            {t('settings.currentVersion')} <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>v{currentVersion}</strong>
          </span>

          {latestVersion && !updateAvailable && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '4px',
              fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px',
              background: 'var(--status-success-bg)', color: 'var(--status-success-text)',
            }}>
              {t('settings.upToDate')}
            </span>
          )}

          {updateAvailable && latestVersion && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '4px',
              fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px',
              background: 'var(--status-warning-bg)', color: 'var(--status-warning-text)',
            }}>
              {t('settings.versionAvailable').replace('{version}', `v${latestVersion}`)}
            </span>
          )}

          {loading && (
            <Loader2 size={12} className={styles.spin} style={{ marginLeft: 'auto' }} />
          )}
        </div>

        {/* Update available: show command + changelog */}
        {updateAvailable && (
          <>
            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '8px 12px', background: 'var(--bg-primary)',
              border: '1px solid var(--border-default)', borderRadius: '6px',
              fontFamily: 'var(--font-mono)',
            }}>
              <code style={{ flex: 1, fontSize: '13px', color: 'var(--color-success)' }}>
                ./redamon.sh update
              </code>
              <button
                onClick={handleCopy}
                title={t('settings.copyCommand')}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  padding: '4px', background: 'none', border: '1px solid var(--border-default)',
                  borderRadius: '4px', color: 'var(--text-tertiary)', cursor: 'pointer',
                }}
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </div>

            {/* Changelog */}
            {changelog && changelog.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {t('settings.changesSince').replace('{version}', `v${currentVersion}`)}
                </span>
                <div style={{
                  maxHeight: '250px', overflowY: 'auto',
                  border: '1px solid var(--border-default)', borderRadius: '6px',
                  background: 'var(--bg-primary)',
                }}>
                  {changelog.map((entry: { version: string; date: string; sections: { title: string; items: string[] }[] }) => {
                    const isExpanded = expandedVersions.has(entry.version)
                    return (
                      <div key={entry.version} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <button
                          type="button"
                          onClick={() => toggleVersion(entry.version)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '6px',
                            width: '100%', padding: '6px 10px', background: 'none',
                            border: 'none', cursor: 'pointer', fontSize: '12px',
                            color: 'var(--text-primary)', textAlign: 'left',
                          }}
                        >
                          {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                          <strong style={{ fontFamily: 'var(--font-mono)' }}>v{entry.version}</strong>
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '11px', marginLeft: 'auto' }}>{entry.date}</span>
                        </button>
                        {isExpanded && (
                          <div style={{ padding: '0 10px 8px 28px' }}>
                            {entry.sections.map((section: { title: string; items: string[] }) => (
                              <div key={section.title} style={{ marginTop: '4px' }}>
                                <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                  {section.title}
                                </div>
                                <ul style={{ margin: '2px 0 0', paddingLeft: '16px', listStyle: 'disc' }}>
                                  {section.items.map((item: string, i: number) => (
                                    <li key={i} style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* Links */}
        <div style={{ display: 'flex', gap: '12px', fontSize: '11px' }}>
          <a
            href="https://github.com/samugit83/redamon/blob/master/CHANGELOG.md"
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-tertiary)', textDecoration: 'none' }}
          >
            <ExternalLink size={11} /> {t('settings.changelog')}
          </a>
        </div>
      </div>
    </div>
  )
}

const BADGE_STYLES: Record<string, React.CSSProperties> = {
  'AI Agent': {
    display: 'inline-block',
    fontSize: '10px',
    fontWeight: 600,
    padding: '1px 6px',
    borderRadius: '4px',
    background: 'var(--status-info-bg)',
    color: 'var(--status-info-text)',
    marginLeft: '6px',
    verticalAlign: 'middle',
    letterSpacing: '0.02em',
  },
  'Recon Pipeline': {
    display: 'inline-block',
    fontSize: '10px',
    fontWeight: 600,
    padding: '1px 6px',
    borderRadius: '4px',
    background: 'var(--status-success-bg)',
    color: 'var(--status-success-text)',
    marginLeft: '6px',
    verticalAlign: 'middle',
    letterSpacing: '0.02em',
  },
    // A badge with no entry here renders in the AI-Agent blue fallback. Define
  // every badge you add.
  }

/** The settings that change the instance tunnel, which the PUT refuses without the right. */
const TUNNEL_SETTING_KEYS = ['tunnelsEnabled', 'ngrokAuthtoken', 'chiselServerUrl', 'chiselAuth'] as const

/** The id of a SecretField input; CredentialDrawer rows use `credential-key-<name>`. */
const secretFieldId = (name: string) => `settings-secret-${name}`

/** A tool key's label, hint and signup link: the catalogue's, which every inline editor reads too. */
function keyText(name: string, t: ReturnType<typeof useI18n>['t']): { label: string; hint: string; signupUrl?: string } {
  const f = credentialField(name)
  return f ? {
    label: t(`settings.credentialField.${name}.label` as Parameters<typeof t>[0]) || f.label,
    hint: t(`settings.credentialField.${name}.hint` as Parameters<typeof t>[0]) || f.hint,
    signupUrl: f.signupUrl,
  } : { label: name, hint: '' }
}

/** Scroll to the input of a stored secret and focus it, wherever the page renders it. */
function focusSecretField(name: string) {
  const input = document.getElementById(`credential-key-${name}`) ?? document.getElementById(secretFieldId(name))
  if (!(input instanceof HTMLInputElement)) return
  input.scrollIntoView?.({ block: 'center' })
  input.focus()
}

// Reusable secret field component
function SecretField({
  label,
  inputId,
  hint,
  signupUrl,
  badges,
  value,
  visible,
  onToggle,
  onChange,
  onConfigureRotation,
  rotationInfo,
}: {
  label: string
  inputId?: string
  hint: string
  signupUrl?: string
  badges?: string[]
  value: string
  visible: boolean
  onToggle: () => void
  onChange: (v: string) => void
  onConfigureRotation?: () => void
  rotationInfo?: RotationInfo | null
}) {
  const { t } = useI18n()
  const mainKeyCount = value && !value.startsWith('••••') ? 1 : value ? 1 : 0
  const totalKeys = mainKeyCount + (rotationInfo?.extraKeyCount || 0)

  return (
    <div className="formGroup">
      <label className="formLabel">
        {label}
        {badges?.map(badge => (
          <span key={badge} style={BADGE_STYLES[badge] || BADGE_STYLES['AI Agent']}>
            {badge === 'AI Agent' ? t('settings.badge.aiAgent')
              : badge === 'Recon Pipeline' ? t('settings.badge.reconPipeline')
                : badge === 'Standalone + Uncover' ? t('settings.badge.standaloneUncover')
                  : badge}
          </span>
        ))}
      </label>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <div className={styles.secretInputWrapper} style={{ flex: 1 }}>
          <input
            id={inputId}
            className="textInput"
            type={visible ? 'text' : 'password'}
            value={value ?? ''}
            onChange={e => onChange(e.target.value)}
            placeholder={t('settings.enterField').replace('{field}', label.toLowerCase())}
          />
          <button className={styles.secretToggle} onClick={onToggle} type="button">
            {visible ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
        {onConfigureRotation && (
          <button
            onClick={onConfigureRotation}
            type="button"
            title={t('settings.configureKeyRotation')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 10px',
              fontSize: '11px',
              fontWeight: 500,
              color: rotationInfo && rotationInfo.extraKeyCount > 0 ? 'var(--accent-secondary)' : 'var(--text-secondary)',
              background: rotationInfo && rotationInfo.extraKeyCount > 0 ? 'var(--accent-secondary-subtle)' : 'var(--bg-tertiary)',
              border: '1px solid var(--border-default)',
              borderRadius: '6px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <RotateCw size={12} />
            {t('settings.keyRotation')}
          </button>
        )}
      </div>
      <span className="formHint">
        {hint}
        {signupUrl && (
          <>
            {' - '}
            <a href={signupUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-primary)' }}>
              {t('settings.getApiKey')}
            </a>
          </>
        )}
      </span>
      {rotationInfo && rotationInfo.extraKeyCount > 0 && (
        <span style={{
          display: 'inline-block',
          fontSize: '10px',
          fontWeight: 600,
          padding: '2px 8px',
          borderRadius: '4px',
          background: 'var(--accent-secondary-subtle)',
          color: 'var(--accent-secondary)',
          marginTop: '4px',
          letterSpacing: '0.02em',
        }}>
          {t('settings.rotationSummary').replace('{count}', String(totalKeys)).replace('{interval}', String(rotationInfo.rotateEveryN))}
        </span>
      )}
    </div>
  )
}
