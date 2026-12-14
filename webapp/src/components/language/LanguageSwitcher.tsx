'use client'

import { Languages } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './LanguageSwitcher.module.css'

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n()

  return (
    <label className={styles.switcher} title={t('language.label')}>
      <Languages size={15} aria-hidden="true" />
      <span className={styles.srOnly}>{t('language.label')}</span>
      <select
        className={styles.select}
        aria-label={t('language.label')}
        value={locale}
        onChange={(event) => setLocale(event.target.value as 'en' | 'zh-CN')}
      >
        <option value="en">{t('language.english')}</option>
        <option value="zh-CN">{t('language.chinese')}</option>
      </select>
    </label>
  )
}
