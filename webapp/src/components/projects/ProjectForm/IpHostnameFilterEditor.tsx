'use client'

/**
 * Include / Exclude filters of "Record + scan matching" (04_ui_spec.md §1-§2).
 *
 * Each textarea keeps the operator's raw text while they type, as the Domain
 * batch list does: re-rendering the parsed list would strip a separator the
 * instant it is typed. The parsed entries go up through the callbacks, and
 * TargetSection writes them (it owns every updateField call of the section).
 * The entries are read with the same parser the save and recon use
 * (ipHostnameFilter.parseEntries), so what this editor refuses the save refuses.
 */
import { useId, useMemo, useState } from 'react'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { firstHardBlocked } from '@/lib/hard-guardrail'
import type { InvalidEntry, InvalidReason } from '@/lib/domainBatch'
import { parseEntries } from '@/lib/ipHostnameFilter'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { IP_HOSTNAME_MAX_ENTRIES } from '@/lib/scopeGroups'
import { FileImportButton } from './FileImportButton'
import formStyles from './ProjectForm.module.css'
import styles from './IpHostnameFilterEditor.module.css'

/** Operators paste from scope documents and spreadsheets: one per line, or
 *  separated by commas, semicolons or spaces. */
export function parseFilterText(text: string): string[] {
  return text.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean)
}

/** An address in a filter is the one refusal whose batch wording ("use IP mode")
 *  would mislead here: the project already is in IP mode. */
const INVALID_REASON_KEYS: Readonly<Record<InvalidReason, MessageKey>> = {
  not_hostname: 'projects.ipHostname.filter.reason.notHostname',
  too_long: 'projects.ipHostname.filter.reason.tooLong',
  ip_literal: 'projects.ipHostname.filter.reason.ipLiteral',
  public_suffix: 'projects.ipHostname.filter.reason.publicSuffix',
  wildcard_on_suffix: 'projects.ipHostname.filter.reason.wildcardOnSuffix',
  malformed_wildcard: 'projects.ipHostname.filter.reason.malformedWildcard',
  nested_wildcard_disabled: 'projects.ipHostname.filter.reason.nestedWildcardDisabled',
  invalid_prefix: 'projects.ipHostname.filter.reason.invalidPrefix',
}

function reasonText(i: InvalidEntry, t: (key: MessageKey) => string): string {
  return t(INVALID_REASON_KEYS[i.reason])
}

export interface IpHostnameFilterEditorProps {
  include: readonly string[]
  exclude: readonly string[]
  passiveExpand: boolean
  onIncludeChange: (entries: string[]) => void
  onExcludeChange: (entries: string[]) => void
  onPassiveExpandChange: (on: boolean) => void
  disabled?: boolean
}

interface ListProps {
  label: string
  entries: readonly string[]
  placeholder: string
  onChange: (entries: string[]) => void
  disabled: boolean
  invalid: InvalidEntry[]
  tooMany: boolean
}

function FilterList({ label, entries, placeholder, onChange, disabled, invalid, tooMany }: ListProps) {
  const { t } = useI18n()
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const errorId = `${id}-errors`
  const hasError = invalid.length > 0 || tooMany
  return (
    <div className={styles.list}>
      <label className={formStyles.fieldLabel} htmlFor={id}>{label} {t('projects.ipHostname.filter.onePerLine')}</label>
      <div className={styles.inputRow}>
        <textarea
          id={id}
          className="textarea"
          rows={4}
          value={draft ?? entries.join('\n')}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
          onChange={e => {
            setDraft(e.target.value)
            onChange(parseFilterText(e.target.value))
          }}
          onBlur={() => setDraft(null)}
        />
        {!disabled && (
          <span className={styles.importWrap}>
            <FileImportButton
              variant="textarea"
              fieldName={label === t('projects.ipHostname.filter.include') ? t('projects.ipHostname.filter.includeField') : t('projects.ipHostname.filter.excludeField')}
              onImport={values => { setDraft(null); onChange(values) }}
            />
          </span>
        )}
      </div>
      {hasError && (
        <div id={errorId} className={`${formStyles.callout} ${formStyles.calloutDanger}`} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            {tooMany && <>{t('projects.ipHostname.filter.tooMany').replace('{count}', String(IP_HOSTNAME_MAX_ENTRIES))}</>}
            {invalid.length > 0 && (
              <>
                <strong>{t('projects.ipHostname.filter.notAccepted')}</strong>
                <ul className={styles.invalidList}>
                  {invalid.map(i => <li key={i.entry}><code>{i.entry}</code>: {reasonText(i, t)}</li>)}
                </ul>
                {t(invalid.length === 1 ? 'projects.ipHostname.filter.removeOne' : 'projects.ipHostname.filter.removeMany')}
              </>
            )}
          </span>
        </div>
      )}
    </div>
  )
}

export function IpHostnameFilterEditor({
  include, exclude, passiveExpand, onIncludeChange, onExcludeChange, onPassiveExpandChange, disabled = false,
}: IpHostnameFilterEditorProps) {
  const { t } = useI18n()
  const inc = useMemo(() => parseEntries(include), [include])
  const exc = useMemo(() => parseEntries(exclude), [exclude])
  // The guardrail is judged on each include entry's base name, as the save does.
  const blocked = useMemo(() => firstHardBlocked(inc.patterns.map(p => p.host)), [inc])
  const noInclude = inc.patterns.length === 0 && inc.invalid.length === 0
  const wildcardCount = inc.patterns.filter(p => p.wildcard).length

  return (
    <div className={styles.editor}>
      <div className={styles.lists}>
        <FilterList
          label={t('projects.ipHostname.filter.include')}
          entries={include}
          placeholder={'*.example.com\n*.example.de\nshop.example.fr'}
          onChange={onIncludeChange}
          disabled={disabled}
          invalid={inc.invalid}
          tooMany={include.length > IP_HOSTNAME_MAX_ENTRIES}
        />
        <FilterList
          label={t('projects.ipHostname.filter.exclude')}
          entries={exclude}
          placeholder="old.example.com"
          onChange={onExcludeChange}
          disabled={disabled}
          invalid={exc.invalid}
          tooMany={exclude.length > IP_HOSTNAME_MAX_ENTRIES}
        />
      </div>
      <p className={formStyles.fieldHint}>{t('projects.ipHostname.filter.patternHint')}</p>

      {noInclude && (
        <div className={`${formStyles.callout} ${formStyles.calloutWarning}`} role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            <strong>{t('projects.ipHostname.filter.addInclude')}</strong> {t('projects.ipHostname.filter.addIncludeExample')}
          </span>
        </div>
      )}

      {blocked && (
        <div className={`${formStyles.callout} ${formStyles.calloutDanger}`} role="alert">
          <ShieldAlert size={16} aria-hidden="true" />
          <span>
            <strong>{t('projects.ipHostname.filter.targetBlocked').replace('{name}', blocked.name)}</strong> {t('projects.ipHostname.filter.blockedExplanation')}
          </span>
        </div>
      )}

      <label className={`checkboxLabel ${styles.expand}`}>
        <input
          type="checkbox"
          className="checkbox"
          checked={passiveExpand}
          disabled={disabled}
          onChange={e => onPassiveExpandChange(e.target.checked)}
        />
        <span>
          {t('projects.ipHostname.filter.searchSubdomains')} {t('projects.ipHostname.filter.passiveOnly')}
          <span className={styles.expandHint}>
            {wildcardCount > 0
              ? t(wildcardCount === 1 ? 'projects.ipHostname.filter.wildcardCountOne' : 'projects.ipHostname.filter.wildcardCountMany').replace('{count}', String(wildcardCount))
              : t('projects.ipHostname.filter.onlyWildcardEntries')}
          </span>
        </span>
      </label>
    </div>
  )
}
