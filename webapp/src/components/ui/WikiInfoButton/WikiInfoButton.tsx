'use client'

import type { MouseEvent } from 'react'
import { BookOpen, type LucideIcon } from 'lucide-react'
import { getWikiUrl } from './wiki-links'
import styles from './WikiInfoButton.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface WikiInfoButtonProps {
  /** Wiki key (PAGE_WIKI / TOOL_WIKI / SECTION_WIKI) or a fully-qualified https URL. */
  target: string
  /** Optional label rendered next to the icon. */
  label?: string
  /** Override the tooltip; defaults to "View wiki documentation". */
  title?: string
  /** Icon size (px). */
  size?: number
  /** Extra class names. */
  className?: string
  /** Stop click propagation so collapsible section headers don't toggle. */
  stopPropagation?: boolean
  /** Swap the book icon when a section links more than one kind of page (e.g. an API reference). */
  icon?: LucideIcon
}

export function WikiInfoButton({
  target,
  label,
  title,
  size = 13,
  className,
  stopPropagation = true,
  icon: Icon = BookOpen,
}: WikiInfoButtonProps) {
  const { t } = useI18n()
  const buttonTitle = title ?? t('ui.viewWikiDocumentation')
  const href = target.startsWith('http') ? target : getWikiUrl(target)
  if (!href) return null

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (stopPropagation) e.stopPropagation()
  }

  const cls = [styles.button, !label ? styles.iconOnly : '', className]
    .filter(Boolean)
    .join(' ')

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cls}
      title={buttonTitle}
      aria-label={buttonTitle}
      onClick={handleClick}
    >
      <Icon size={size} />
      {label && <span className={styles.label}>{label}</span>}
    </a>
  )
}
