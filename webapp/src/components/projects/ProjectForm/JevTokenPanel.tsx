'use client'

import { useId, useState } from 'react'
import { AlertTriangle, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { LlmProviderForm } from '@/components/settings/LlmProviderForm'
import { SiTypeSafe } from '@/components/icons/ProviderBrandIcons'
import { JEV_MODEL, JEV_OPENROUTER_MODEL } from '@/lib/llmProviderKinds'
import { notifyJevProviderChanged, useJevProvider, type JevProviderRow } from '@/hooks/useHasJevProvider'
import styles from './AiPipelinePanel.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const SETTINGS_URL = '/settings?tab=providers'

function label(provider: JevProviderRow): string {
  const backend = provider.providerType === 'jev_openrouter' ? 'OpenRouter' : 'TypeSafe'
  const model = provider.providerType === 'jev_openrouter' ? JEV_OPENROUTER_MODEL : JEV_MODEL
  return `${provider.name || backend} · ${backend} · ${model}`
}

function problemText(missing: boolean, selectedProviderId: string | null, t: ReturnType<typeof useI18n>['t']): string {
  if (missing) return t('projects.jev.configurationUnavailable')
  if (selectedProviderId) return t('projects.jev.configurationNoCredential')
  return t('projects.jev.noProviderSelected')
}

/**
 * The project's Jev provider, next to the AI Model picker in the Target AI panel.
 *
 * The selection belongs to the project; the configurations belong to the project
 * OWNER's account, because the agent resolves the key from the owner. Adding one
 * here is the same as adding it in Global Settings. Nothing is ever selected
 * implicitly: a project with no selection runs every Jev hook on its fallback.
 */
export function JevTokenPanel({ userId, onSelect }: {
  userId: string | null
  onSelect: (providerId: string | null) => void
}) {
  const { t } = useI18n()
  const {
    status, lookupStatus, provider, providers, selectedProviderId, ownerUserId, error, refresh, selectionRefusal,
  } = useJevProvider()
  const [adding, setAdding] = useState(false)
  const selectId = useId()
  const canManage = !!ownerUserId && ownerUserId === userId && lookupStatus === 'ready'
  const missing = !!selectedProviderId && !providers.some(row => row.id === selectedProviderId)

  return (
    <div className={styles.tokenPanel} data-testid="jev-token-panel">
      <div className={styles.tokenHead}>
        <span className={styles.tokenIcon} aria-hidden="true"><SiTypeSafe size={16} /></span>
        <label className={styles.tokenTitle} htmlFor={selectId}>{t('projects.jev.provider')}</label>
        {status === 'yes' && <span className={`${styles.chip} ${styles.chipOk}`}>{t('projects.jev.selected')}</span>}
        {status === 'no' && <span className={styles.chip}>{missing ? t('projects.jev.unavailable') : t('projects.jev.notSelected')}</span>}
      </div>

      {lookupStatus === 'loading' && (
        <div className={styles.tokenNote}>
          <Loader2 size={12} className={styles.spin} /> {t('projects.jev.loadingOwnerConfigurations')}
        </div>
      )}
      {lookupStatus === 'limited' && (
        <div className={styles.tokenNote} role="alert">
          <AlertTriangle size={12} /> {t('projects.jev.ownerConfigurationsUnavailable')}
        </div>
      )}
      {lookupStatus === 'error' && (
        <div className={styles.tokenNote} role="alert">
          <AlertTriangle size={12} /> {t('projects.jev.ownerConfigurationsLoadFailed')} {error}
          <button type="button" className={styles.linkButton} onClick={refresh}>
            <RefreshCw size={11} /> Retry
          </button>
        </div>
      )}

      {lookupStatus === 'ready' && (
        <>
          <select
            id={selectId}
            className="select"
            value={selectedProviderId ?? ''}
            onChange={event => onSelect(event.target.value || null)}
            disabled={selectionRefusal !== null}
            title={selectionRefusal ?? undefined}
          >
            <option value="">{t('projects.jev.notConfiguredFallback')}</option>
            {missing && (
              <option value={selectedProviderId!} disabled>{t('projects.jev.selectedConfigurationUnavailable')}</option>
            )}
            {providers.map(row => (
              <option key={row.id} value={row.id} disabled={!row.apiKey?.trim()}>{label(row)}</option>
            ))}
          </select>
          {status === 'no' && (
            <p className={styles.tokenIntro} role="alert">
              {problemText(missing, selectedProviderId, t)}
              {' '}{t('projects.jev.fallbackHint')}
            </p>
          )}
          {provider && (
            <p className={styles.tokenIntro} data-testid="jev-provider-selected">
              {label(provider)}{`. ${t('projects.jev.sharedProviderHint')}`}
            </p>
          )}
          {providers.length === 0 && (
            <p className={styles.tokenIntro}>{t('projects.jev.ownerHasNoConfigurations')}</p>
          )}
        </>
      )}

      {selectedProviderId && lookupStatus !== 'ready' && selectionRefusal === null && (
        <button type="button" className={styles.linkButton} onClick={() => onSelect(null)}>
          Clear Jev selection
        </button>
      )}

      {canManage && (
        <>
          <div className={styles.tokenNote}>
            <button type="button" className={styles.linkButton} onClick={() => setAdding(value => !value)}>
              {adding ? t('projects.jev.closeAddForm') : t('projects.jev.addConfiguration')}
            </button>
            <a className={styles.manageLink} href={SETTINGS_URL} target="_blank" rel="noopener noreferrer">
              {t('projects.manage')} <ExternalLink size={11} />
            </a>
          </div>
          {adding && (
            <LlmProviderForm
              userId={ownerUserId!}
              lockedType="jev"
              embedded
              onSave={() => { setAdding(false); notifyJevProviderChanged() }}
              onCancel={() => setAdding(false)}
            />
          )}
        </>
      )}
    </div>
  )
}
