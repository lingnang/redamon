'use client'

import type { ReactNode } from 'react'
import { ExternalLink, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { PROVIDER_TYPES, JEV_MODEL } from '@/lib/llmProviderPresets'
import { LlmProviderForm } from './LlmProviderForm'
import type { ProviderData } from './LlmProviderForm'
import settingsStyles from './Settings.module.css'
import styles from './JevProviderSection.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const TYPESAFE = PROVIDER_TYPES.find(p => p.id === 'jev')!
const OPENROUTER = PROVIDER_TYPES.find(p => p.id === 'jev_openrouter')!

interface JevProviderSectionProps {
  userId: string
  /** The user's Jev rows (masked), TypeSafe and OpenRouter alike. */
  providers: ProviderData[]
  loading: boolean
  /** The provider list could not be loaded: "no providers" would be a guess. */
  error: boolean
  /** The load failure with its cause, e.g. "Couldn't load your providers (P1001 · HTTP 500)". */
  errorText?: string
  onRetry: () => void
  formOpen: boolean
  /** The row being edited, or null when the form adds a new one. */
  editingProvider: ProviderData | null
  onOpenForm: (provider: ProviderData | null) => void
  onFormDone: (saved: boolean) => void
  onDelete: (providerId: string) => void
  onDirtyChange?: (dirty: boolean) => void
  /** The Check API usage chip for one saved row. */
  usageChip?: (provider: ProviderData) => ReactNode
}

/**
 * The Jev configurations, kept apart from the chat providers: Jev answers typed
 * questions for recon hooks and never appears in a model picker. A user may hold
 * several named rows on either backend; each project selects one explicitly.
 */
export function JevProviderSection({
  userId, providers, loading, error, errorText, onRetry, formOpen, editingProvider,
  onOpenForm, onFormDone, onDelete, onDirtyChange, usageChip,
}: JevProviderSectionProps) {
  const { t } = useI18n()
  let body: ReactNode
  if (loading) {
    body = (
      <div className={settingsStyles.emptyState}>
        <Loader2 size={16} className={settingsStyles.spin} /> {t('settings.checking')}…
      </div>
    )
  } else if (error) {
    body = (
      <div className={styles.error} role="alert">
        <span>{errorText ?? t('settings.providersLoadFailed')}.</span>
        <button type="button" className="secondaryButton" onClick={onRetry}>
          <RefreshCw size={12} /> {t('settings.retry')}
        </button>
      </div>
    )
  } else if (formOpen) {
    body = (
      <LlmProviderForm
        key={editingProvider?.id ?? 'new-jev'}
        userId={userId}
        provider={editingProvider}
        lockedType="jev"
        onDirtyChange={onDirtyChange}
        onSave={() => onFormDone(true)}
        onCancel={() => onFormDone(false)}
      />
    )
  } else {
    body = (
      <div className={styles.list}>
        <div className={styles.actions}>
          <button type="button" className="primaryButton" onClick={() => onOpenForm(null)}>
            <Plus size={14} /> {t('settings.addJevProvider')}
          </button>
          <a className={settingsStyles.apiKeyLink} href={TYPESAFE.apiKeyUrl} target="_blank" rel="noopener noreferrer">
            {t('settings.getTypesafeApiKey')} <ExternalLink size={12} />
          </a>
          <a className={settingsStyles.apiKeyLink} href={OPENROUTER.apiKeyUrl} target="_blank" rel="noopener noreferrer">
            {t('settings.getOpenRouterApiKey')} <ExternalLink size={12} />
          </a>
        </div>
        {providers.length === 0 && (
          <span>{t('settings.noJevProviders')}</span>
        )}
        {providers.map(provider => {
          const type = PROVIDER_TYPES.find(p => p.id === provider.providerType)!
          const Icon = type.Icon
          return (
            <div className={settingsStyles.providerCard} key={provider.id}>
              <span className={settingsStyles.providerIcon} aria-label={type.name}><Icon size={28} /></span>
              <div className={settingsStyles.providerInfo}>
                <div className={settingsStyles.providerName}>{provider.name || type.name}</div>
                <div className={settingsStyles.providerMeta}>
                  {type.name} — <span data-testid="jev-masked-key">{provider.apiKey}</span>
                  {' '}— {provider.modelIdentifier || JEV_MODEL}
                </div>
                {usageChip?.(provider)}
              </div>
              <div className={settingsStyles.providerActions}>
                <button
                  className="iconButton"
                  title={t('settings.edit')}
                  aria-label={t('settings.editJevProvider').replace('{name}', provider.name)}
                  onClick={() => onOpenForm(provider)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="iconButton"
                  title={t('settings.delete')}
                  aria-label={t('settings.deleteJevProvider').replace('{name}', provider.name)}
                  onClick={() => provider.id && onDelete(provider.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <section className={styles.section} aria-labelledby="jev-provider-title">
      <h3 id="jev-provider-title" className={styles.title}>{t('settings.jevProvidersTitle')}</h3>
      <p className={styles.intro}>
        {t('settings.jevProvidersIntro')}
      </p>
      {body}
    </section>
  )
}
