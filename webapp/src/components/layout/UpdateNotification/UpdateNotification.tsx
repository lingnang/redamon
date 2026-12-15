'use client'

import { useState, useCallback } from 'react'
import { Download, Copy, Check, ExternalLink, ChevronDown, ChevronRight } from 'lucide-react'
import { Modal } from '@/components/ui/Modal/Modal'
import { useVersionCheck } from '@/hooks/useVersionCheck'
import { copyText } from '@/lib/copyText'
import { useI18n } from '@/i18n/I18nProvider'
import type { ChangelogEntry } from '@/lib/parseChangelog'
import styles from './UpdateNotification.module.css'

function ChangelogDisplay({ changelog }: { changelog: ChangelogEntry[] }) {
  const { t } = useI18n()
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(
    new Set(changelog.length > 0 ? [changelog[0].version] : [])
  )

  const toggleVersion = (version: string) => {
    setExpandedVersions(prev => {
      const next = new Set(prev)
      if (next.has(version)) next.delete(version)
      else next.add(version)
      return next
    })
  }

  if (changelog.length === 0) return null

  return (
    <div className={styles.changelog}>
      <h3 className={styles.changelogTitle}>{t('layout.update.whatsNew')}</h3>
      <div className={styles.changelogList}>
        {changelog.map(entry => {
          const isExpanded = expandedVersions.has(entry.version)
          return (
            <div key={entry.version} className={styles.changelogEntry}>
              <button
                type="button"
                className={styles.changelogVersionHeader}
                onClick={() => toggleVersion(entry.version)}
              >
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span className={styles.changelogVersion}>v{entry.version}</span>
                <span className={styles.changelogDate}>{entry.date}</span>
              </button>
              {isExpanded && (
                <div className={styles.changelogSections}>
                  {entry.sections.map(section => (
                    <div key={section.title} className={styles.changelogSection}>
                      <h4 className={styles.sectionTitle}>{section.title}</h4>
                      <ul className={styles.sectionItems}>
                        {section.items.map((item, i) => (
                          <li key={i} className={styles.sectionItem}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function CopyCommand({ command }: { command: string }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)

  const handleCopy = useCallback(() => {
    copyText(command).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [command])

  return (
    <div className={styles.commandBlock}>
      <code className={styles.commandText}>{command}</code>
      <button
        type="button"
        className={styles.copyButton}
        onClick={handleCopy}
        title={t('layout.update.copyCommand')}
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  )
}

export function UpdateNotification() {
  const { t } = useI18n()
  const {
    currentVersion,
    latestVersion,
    changelog,
    updateAvailable,
    isDismissed,
    dismissUpdate,
  } = useVersionCheck()

  const showModal = updateAvailable && !isDismissed

  if (!showModal) return null

  return (
    <Modal
      isOpen
      onClose={dismissUpdate}
      title={t('layout.update.available')}
      size="large"
      footer={
        <div className={styles.footer}>
          <a
            href="https://github.com/samugit83/redamon/blob/master/CHANGELOG.md"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.releasesLink}
          >
            <ExternalLink size={14} />
            {t('layout.update.changelog')}
          </a>
          <button type="button" className={styles.laterButton} onClick={dismissUpdate}>
            {t('layout.update.later')}
          </button>
        </div>
      }
    >
      <div className={styles.content}>
        <div className={styles.versionInfo}>
          <Download size={20} className={styles.downloadIcon} />
          <div>
            <p className={styles.versionText}>
              {t('layout.update.versionAvailable').replace('{latest}', String(latestVersion ?? '')).replace('{current}', String(currentVersion ?? ''))}
            </p>
          </div>
        </div>

        <ChangelogDisplay changelog={changelog} />

        <div className={styles.updateSection}>
          <p className={styles.updateLabel}>{t('layout.update.runUpdateCommand')}</p>
          <CopyCommand command="./redamon.sh update" />
        </div>
      </div>
    </Modal>
  )
}
