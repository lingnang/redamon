'use client'

import type { Project } from '@prisma/client'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { Toggle } from '@/components/ui/Toggle/Toggle'
import { WikiInfoButton } from '@/components/ui/WikiInfoButton'
import styles from '../ProjectForm.module.css'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

interface DeserializationSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
}

// Canonical order: the agent's prompt builder reads the same ids.
const RUNTIMES: { id: string; label: MessageKey }[] = [
  { id: 'java', label: 'projects.deserialization.runtime.java' },
  { id: 'java_typed', label: 'projects.deserialization.runtime.javaTyped' },
  { id: 'python', label: 'projects.deserialization.runtime.python' },
  { id: 'php', label: 'projects.deserialization.runtime.php' },
  { id: 'node', label: 'projects.deserialization.runtime.node' },
  { id: 'ruby', label: 'projects.deserialization.runtime.ruby' },
  { id: 'dotnet', label: 'projects.deserialization.runtime.dotnet' },
]
const ALL_RUNTIMES = RUNTIMES.map(r => r.id).join(',')

function parseRuntimes(value: string | null | undefined): Set<string> {
  const known = new Set(RUNTIMES.map(r => r.id))
  const picked = (value ?? ALL_RUNTIMES).split(',').map(s => s.trim().toLowerCase()).filter(s => known.has(s))
  return new Set(picked.length ? picked : RUNTIMES.map(r => r.id))
}

export function DeserializationSection({ data, updateField }: DeserializationSectionProps) {
  const { t } = useI18n()
  const oobOn = data.deserializationOobCallbackEnabled ?? true
  const runtimes = parseRuntimes(data.deserializationRuntimes)
  const phpOn = runtimes.has('php')

  const toggleRuntime = (id: string, on: boolean) => {
    const next = new Set(runtimes)
    if (on) next.add(id)
    else next.delete(id)
    updateField('deserializationRuntimes', RUNTIMES.map(r => r.id).filter(r => next.has(r)).join(','))
  }

  return (
    <div className={styles.skillSettings}>
      <div className={styles.skillSettingsHead}>
        <p className={styles.sectionDescription}>
          {t('projects.deserialization.description')}
        </p>
        <WikiInfoButton target="https://github.com/samugit83/redamon/wiki/Agent-Skills#insecure-deserialization" title={t('projects.deserialization.wikiTitle')} />
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.deserialization.confirmationChannels')}</h3>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.deserialization.oobWorkflow')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.deserialization.oobWorkflowHint')}
            </p>
          </div>
          <Toggle
            checked={oobOn}
            onChange={(checked) => updateField('deserializationOobCallbackEnabled', checked)}
            aria-label={t('projects.deserialization.oobWorkflow')}
          />
        </div>
      </div>

      <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>{t('projects.deserialization.oobProvider')}</label>
          <input
            type="text"
            className="textInput"
            value={data.deserializationOobProvider ?? 'oast.fun'}
            onChange={(e) => updateField('deserializationOobProvider', e.target.value)}
            placeholder="oast.fun"
            disabled={!oobOn}
          />
          <span className={styles.fieldHint}>
            {t('projects.deserialization.oobProviderHint')}
          </span>
        </div>
      </div>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.deserialization.timingChannel')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.deserialization.timingChannelHint')}
            </p>
          </div>
          <Toggle
            checked={data.deserializationTimingEnabled ?? true}
            onChange={(checked) => updateField('deserializationTimingEnabled', checked)}
            aria-label={t('projects.deserialization.timingChannel')}
          />
        </div>
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.deserialization.scope')}</h3>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.deserialization.findSinks')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.deserialization.findSinksHint')}
            </p>
          </div>
          <Toggle
            checked={data.deserializationFindSinksEnabled ?? true}
            onChange={(checked) => updateField('deserializationFindSinksEnabled', checked)}
            aria-label={t('projects.deserialization.findSinks')}
          />
        </div>
      </div>

      <div className={styles.fieldGroup}>
        <span className={styles.fieldLabel}>{t('projects.deserialization.runtimes')}</span>
        <div className={styles.chipGroup} role="group" aria-label={t('projects.deserialization.runtimes')}>
          {RUNTIMES.map(r => {
            const on = runtimes.has(r.id)
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={on}
                className={`${styles.chip} ${on ? styles.chipOn : ''}`}
                disabled={on && runtimes.size === 1}
                onClick={() => toggleRuntime(r.id, !on)}
              >
                {t(r.label)}
              </button>
            )
          })}
        </div>
        <span className={styles.fieldHint}>
          {t('projects.deserialization.runtimesHint')}
        </span>
      </div>

      <h3 className={styles.subSectionTitle}>{t('projects.deserialization.impact')}</h3>

      <div>
        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.deserialization.execGadget')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.deserialization.execGadgetHint')}{!oobOn && ` ${t('projects.deserialization.oobDisabled')}`}
            </p>
          </div>
          <Toggle
            checked={data.deserializationExecGadgetsEnabled ?? false}
            onChange={(checked) => updateField('deserializationExecGadgetsEnabled', checked)}
            disabled={!oobOn}
            aria-label={t('projects.deserialization.execGadget')}
          />
        </div>

        <div className={styles.toggleRow}>
          <div>
            <span className={styles.toggleLabel}>{t('projects.deserialization.pharUpload')}</span>
            <p className={styles.toggleDescription}>
              {t('projects.deserialization.pharUploadHint')}{!phpOn && ` ${t('projects.deserialization.phpDisabled')}`}
            </p>
          </div>
          <Toggle
            checked={data.deserializationPharEnabled ?? false}
            onChange={(checked) => updateField('deserializationPharEnabled', checked)}
            disabled={!phpOn}
            aria-label={t('projects.deserialization.pharUpload')}
          />
        </div>
      </div>
    </div>
  )
}
