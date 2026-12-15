'use client'

import { useI18n } from '@/i18n/I18nProvider'
import styles from '../Navigator.module.css'

export type IntroVariant = 'default' | 'no_project' | 'owner_disallowed' | 'navigator_not_available' | 'navigator_disabled'

const VARIANTS: Record<Exclude<IntroVariant, 'default'>, import('@/i18n/messages').MessageKey> = {
  no_project: 'navigator.intro.noProject',
  owner_disallowed: 'navigator.intro.ownerDisallowed',
  navigator_not_available: 'navigator.intro.notAvailable',
  navigator_disabled: 'navigator.intro.disabled',
}

/** The placeholder (plan §9.5): what AI Navigator does, and the way to the AI Agent. */
export function IntroView({ variant = 'default', onOpenAgent, agentAllowed, onExample }: {
  variant?: IntroVariant
  onOpenAgent?: () => void
  agentAllowed: boolean
  onExample?: (text: string) => void
}) {
  const { t } = useI18n()
  const example = (text: string) => (
    onExample
      ? <button type="button" className={styles.example} onClick={() => onExample(text)}>“{text}”</button>
      : <em>“{text}”</em>
  )
  return (
    <div className={styles.intro} data-testid="navigator-intro">
      <p>{t('navigator.intro.help')}</p>
      {variant !== 'default' && <p className={styles.introNotice} role="status">{t(VARIANTS[variant])}</p>}
      <p>
        {t('navigator.intro.askRedAmon')}
        <br />{example(t('navigator.intro.exampleWeeklyScan'))}
      </p>
      <p>
        {t('navigator.intro.askProject')}
        <br />{example(t('navigator.intro.exampleSsh'))} · {example(t('navigator.intro.exampleChanges'))} · {example(t('navigator.intro.exampleCritical'))}
      </p>
      <p>{t('navigator.intro.readOnly')}</p>
      <p>
        {t('navigator.intro.notAgent')}
      </p>
      {onOpenAgent && (agentAllowed
        ? <button type="button" className={styles.agentButton} onClick={onOpenAgent}>{t('navigator.intro.openAgent')}</button>
        : <p className={styles.muted}>{t('navigator.intro.noAgentAccess')}</p>)}
      <p className={styles.muted}>
        {t('navigator.intro.projectPrivacy')}
      </p>
    </div>
  )
}
