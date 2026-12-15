'use client'

import { useState, useEffect } from 'react'
import { Star, X } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import styles from './GitHubStarBanner.module.css'

const STORAGE_KEY = 'redamon-github-star-dismissed'

interface GitHubStarBannerProps {
  hasAttackChain: boolean
}

export function GitHubStarBanner({ hasAttackChain }: GitHubStarBannerProps) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!hasAttackChain) return
    const dismissed = localStorage.getItem(STORAGE_KEY)
    if (!dismissed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage exists only after mount, so the server and the first client render both show nothing
      setVisible(true)
    }
  }, [hasAttackChain])

  const handleDismiss = () => {
    localStorage.setItem(STORAGE_KEY, '1')
    setVisible(false)
  }

  if (!visible) return null

  return (
    <div className={styles.banner}>
      <Star size={16} className={styles.icon} />
      <span className={styles.text}>
        {t('graph.githubStarBanner.enjoying')} <a href="https://github.com/samugit83/redamon" target="_blank" rel="noopener noreferrer">{t('graph.githubStarBanner.starLink')}</a> {t('graph.githubStarBanner.helpsDiscover')}
      </span>
      <button className={styles.close} onClick={handleDismiss} aria-label={t('graph.githubStarBanner.dismiss')}>
        <X size={14} />
      </button>
    </div>
  )
}
