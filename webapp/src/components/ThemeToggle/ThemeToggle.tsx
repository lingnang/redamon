'use client'

import { Sun, Moon } from 'lucide-react'
import { useTheme } from '@/hooks/useTheme'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './ThemeToggle.module.css'

export function ThemeToggle() {
  const { resolvedTheme, toggleTheme, mounted } = useTheme()
  const { t } = useI18n()

  // Avoid hydration mismatch by not rendering until mounted
  if (!mounted) {
    return (
      <div className={styles.container}>
        <span className={styles.icon}>
          <Sun size={14} />
        </span>
        <button className={styles.toggle} aria-label={t('theme.toggle')} disabled>
          <span className={styles.knob} />
        </button>
        <span className={styles.icon}>
          <Moon size={14} />
        </span>
      </div>
    )
  }

  const isDark = resolvedTheme === 'dark'

  return (
    <div className={styles.container}>
      <span className={`${styles.icon} ${!isDark ? styles.iconActive : ''}`}>
        <Sun size={14} />
      </span>
      <button
        className={styles.toggle}
        onClick={toggleTheme}
        aria-label={isDark ? t('theme.switchToLight') : t('theme.switchToDark')}
        role="switch"
        aria-checked={isDark}
      >
        <span className={`${styles.knob} ${isDark ? styles.knobRight : ''}`} />
      </button>
      <span className={`${styles.icon} ${isDark ? styles.iconActive : ''}`}>
        <Moon size={14} />
      </span>
    </div>
  )
}
