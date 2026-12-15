'use client'

import { usePathname } from 'next/navigation'
import { Network, ShieldCheck, Target, ClipboardList, FolderOpen, ShieldAlert } from 'lucide-react'
import { GuardedLink } from '@/components/GuardedLink'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import styles from './NavigationBar.module.css'

interface NavItem {
  labelKey: MessageKey
  href: string
  icon: React.ReactNode
  enabled: boolean
}

const navItems: NavItem[] = [
  {
    labelKey: 'layout.nav.projects',
    href: '/projects',
    icon: <FolderOpen size={16} />,
    enabled: true,
  },
  {
    labelKey: 'layout.nav.graphMap',
    href: '/graph',
    icon: <Network size={16} />,
    enabled: true,
  },
  {
    labelKey: 'layout.nav.aiGauntlet',
    href: '/ai-attack-surface',
    icon: <ShieldAlert size={16} />,
    enabled: true,
  },
  {
    labelKey: 'layout.nav.vulnerabilities',
    href: '/vulnerabilities',
    icon: <ShieldCheck size={16} />,
    enabled: false,
  },
  {
    labelKey: 'layout.nav.mitreAttack',
    href: '/mitre',
    icon: <Target size={16} />,
    enabled: false,
  },
  {
    labelKey: 'layout.nav.actionsLog',
    href: '/actions',
    icon: <ClipboardList size={16} />,
    enabled: false,
  },
]

export function NavigationBar() {
  const { t } = useI18n()
  const pathname = usePathname()

  return (
    <nav className={styles.nav}>
      <ul className={styles.navList}>
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`)

          if (!item.enabled) {
            return (
              <li key={item.href}>
                <span className={`${styles.navItem} ${styles.navItemDisabled}`}>
                  <span className={styles.navIcon}>{item.icon}</span>
                  <span className={styles.navLabel}>{t(item.labelKey)}</span>
                  <span className={styles.comingSoon}>{t('layout.nav.soon')}</span>
                </span>
              </li>
            )
          }

          return (
            <li key={item.href}>
              <GuardedLink
                href={item.href}
                className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
              >
                <span className={styles.navIcon}>{item.icon}</span>
                <span className={styles.navLabel}>{t(item.labelKey)}</span>
              </GuardedLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
