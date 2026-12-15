'use client'

import { useId, useState } from 'react'
import { Eye, EyeOff, ExternalLink } from 'lucide-react'
import { credentialField, isSecretField } from '@/lib/credentialFields'
import { useOptionalAlertModal } from '@/components/ui/AlertModal'
import { StepUpModal } from '@/components/auth/StepUpModal'
import { useI18n } from '@/i18n/I18nProvider'
import type { CredentialKeysApi, SecretReentryPrompt } from '@/hooks/useCredentialKeys'
import styles from './CredentialShortcut.module.css'

/** The secrets a re-pointed endpoint needs again, typed in the confirm dialog. */
function ReentryFields({ prompt, onChange }: { prompt: SecretReentryPrompt; onChange: (field: string, value: string) => void }) {
  const baseId = useId()
  const { t } = useI18n()
  return (
    <div className={styles.reentry}>
      <p>{prompt.message}</p>
      {prompt.fields.map((f, i) => (
        <div key={f} className={styles.reentryField}>
          <label htmlFor={`${baseId}-${i}`}>{credentialField(f)?.label ?? f}</label>
          <input
            id={`${baseId}-${i}`}
            className="textInput"
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            onChange={e => onChange(f, e.target.value)}
          />
        </div>
      ))}
      <p className={styles.hint}>{t('settings.credentialShortcut.leaveEmptyHint')}</p>
    </div>
  )
}

interface CredentialShortcutProps {
  /** The UserSettings column, e.g. 'trufflehogGithubToken'. */
  settingsKey: string
  /** Shared reader/writer, so one page does not fetch settings once per field. */
  keys: CredentialKeysApi
  /** Mandatory keys block a scan; optional ones only widen its reach. */
  optional?: boolean
  /** Drops the hint text, for dense surfaces like the Other Scans rows. */
  compact?: boolean
}

/**
 * An inline editor for a single Global Settings credential.
 *
 * Every surface that needs a key renders this where the key is missing, never a
 * link out to /settings: leaving a half-filled form to set a token loses the
 * form. This writes the same user-level setting in place.
 *
 * It can say whether a key is set and never what it is: the API masks secrets on
 * read, so the box always starts empty and a save REPLACES rather than edits.
 * The reveal toggle therefore only shows what the user is currently typing,
 * which is what it is for - checking a pasted token.
 *
 * Keys that are not the person's own (a collaborator's project form, step 5.7:
 * `keys.readOnly`) show whether the project owner has set the key, and nothing
 * to type into.
 */
export function CredentialShortcut({
  settingsKey,
  keys,
  optional = false,
  compact = false,
}: CredentialShortcutProps) {
  const field = credentialField(settingsKey)
  const { t } = useI18n()
  const fieldLabel = field ? t(`settings.credentialField.${settingsKey}.label` as Parameters<typeof t>[0]) || field.label : settingsKey
  const fieldHint = field ? t(`settings.credentialField.${settingsKey}.hint` as Parameters<typeof t>[0]) || field.hint : ''
  const inputId = useId()
  const alerts = useOptionalAlertModal()
  const [draft, setDraft] = useState('')
  const [visible, setVisible] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  // Re-pointing a configured endpoint takes the password (ID-25): the dialog answers the save.
  const [stepUpAsk, setStepUpAsk] = useState<{ resolve: (password: string | null) => void } | null>(null)

  // An unknown key would render an unlabelled box telling the user to set
  // something it cannot name. credentialFields.test.ts makes this unreachable.
  if (!field) return null

  const secret = isSecretField(settingsKey)
  const isSet = keys.isSet(settingsKey)
  const busy = keys.saving === settingsKey
  const blocking = !isSet && !optional

  if (keys.readOnly) {
    return (
      <div className={`${styles.wrap} ${blocking ? styles.missing : ''}`} data-testid={`owner-key-${settingsKey}`}>
        <div className={styles.head}>
          <span>{fieldLabel}</span>
          <span className={`${styles.badge} ${styles.badgeGlobal}`}>{t('settings.credentialShortcut.ownerSetting')}</span>
          {isSet ? (
            <span className={`${styles.badge} ${styles.badgeSet}`}>{t('settings.credentialShortcut.set')}</span>
          ) : optional ? (
            <span className={`${styles.badge} ${styles.badgeOptional}`}>{t('settings.credentialShortcut.optional')}</span>
          ) : (
            <span className={`${styles.badge} ${styles.badgeMissing}`}>{t('settings.credentialShortcut.required')}</span>
          )}
        </div>
        {keys.loadError && (
          <p className={styles.error} role="alert">{t('settings.credentialShortcut.loadErrorHint').replace('{error}', keys.loadError)}</p>
        )}
        <p className={styles.hint}>
          {t('settings.credentialShortcut.ownerKeysHint').replace('{action}', isSet ? t('settings.credentialShortcut.replaceAction') : t('settings.credentialShortcut.setAction'))}
        </p>
      </div>
    )
  }

  // A new endpoint (the GitHub Enterprise host) whose stored secret the server will not
  // carry over (HD-24): ask for it, or to clear it, so both go in the same save.
  const askForSecrets = async (prompt: SecretReentryPrompt): Promise<Record<string, string> | null> => {
    if (!alerts) return null
    const typed: Record<string, string> = Object.fromEntries(prompt.fields.map(f => [f, '']))
    const confirmed = await alerts.confirm(
      <ReentryFields prompt={prompt} onChange={(f, v) => { typed[f] = v }} />,
      t('settings.credentialShortcut.saveNewTitle').replace('{field}', fieldLabel),
      { confirmLabel: t('settings.credentialShortcut.confirmSave') },
    )
    return confirmed ? Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, v.trim()])) : null
  }

  const askForPassword = () => new Promise<string | null>(resolve => setStepUpAsk({ resolve }))

  const commit = async () => {
    const value = draft.trim()
    if (!value || busy) return
    const ok = await keys.save(settingsKey, value, { onSecretReentry: askForSecrets, onStepUp: askForPassword })
    if (ok) {
      setDraft('')
      setVisible(false)
      setJustSaved(true)
    }
  }

  return (
    <div className={`${styles.wrap} ${blocking ? styles.missing : ''}`}>
      <div className={styles.head}>
        <label htmlFor={inputId}>{fieldLabel}</label>
        <span className={`${styles.badge} ${styles.badgeGlobal}`}>{t('settings.credentialShortcut.globalSetting')}</span>
        {isSet ? (
          <span className={`${styles.badge} ${styles.badgeSet}`}>{t('settings.credentialShortcut.set')}</span>
        ) : optional ? (
          <span className={`${styles.badge} ${styles.badgeOptional}`}>{t('settings.credentialShortcut.optional')}</span>
        ) : (
          <span className={`${styles.badge} ${styles.badgeMissing}`}>{t('settings.credentialShortcut.required')}</span>
        )}
      </div>

      <div className={styles.row}>
        <input
          id={inputId}
          className="textInput"
          type={secret && !visible ? 'password' : 'text'}
          value={draft}
          // The stored secret never reaches the browser, so the masked value can
          // only be shown as a placeholder - it is not editable text.
          placeholder={isSet ? keys.masked(settingsKey) || t('settings.credentialShortcut.stored') : t('settings.credentialShortcut.pasteYour').replace('{field}', fieldLabel)}
          autoComplete={secret ? 'new-password' : 'off'}
          spellCheck={false}
          disabled={busy}
          onChange={e => { setDraft(e.target.value); setJustSaved(false) }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); void commit() }
          }}
        />
        {secret && (
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setVisible(v => !v)}
            aria-label={visible ? t('settings.credentialShortcut.hideValue') : t('settings.credentialShortcut.showValue')}
          >
            {visible ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        )}
        <button
          type="button"
          className={styles.saveButton}
          disabled={!draft.trim() || busy}
          onClick={() => void commit()}
        >
          {busy ? t('settings.credentialShortcut.saving') : isSet ? t('settings.credentialShortcut.replace') : t('settings.credentialShortcut.save')}
        </button>
      </div>

      {justSaved && <p className={styles.saved}>{t('settings.credentialShortcut.savedGlobal')}</p>}
      {keys.loadError && !isSet && (
        <p className={styles.error} role="alert">{t('settings.credentialShortcut.loadErrorHint').replace('{error}', keys.loadError)}</p>
      )}
      {keys.error && keys.saving === null && draft && (
        <p className={styles.error}>{keys.error}</p>
      )}

      {!compact && <p className={styles.hint}>{fieldHint}</p>}

      {stepUpAsk && (
        <StepUpModal
          isOpen
          title={t('settings.credentialShortcut.saveNewTitle').replace('{field}', fieldLabel)}
          message={t('settings.credentialShortcut.newAddressMessage')}
          confirmLabel={t('settings.credentialShortcut.confirmSave')}
          onConfirm={async password => { stepUpAsk.resolve(password) }}
          onClose={() => { stepUpAsk.resolve(null); setStepUpAsk(null) }}
        />
      )}

      {field.signupUrl && (
        <div className={styles.links}>
          <a href={field.signupUrl} target="_blank" rel="noopener noreferrer">
            {t('settings.credentialShortcut.getToken')} <ExternalLink size={10} />
          </a>
        </div>
      )}
    </div>
  )
}
