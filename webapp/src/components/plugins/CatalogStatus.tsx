'use client'

import { useI18n } from '@/i18n/I18nProvider'
import type { CatalogView } from '@/lib/plugins/pageModel'
import styles from './plugins.module.css'

/** The state of the signed plugin catalog in use, with what to do about it. */
export function CatalogStatus({ catalog }: { catalog: CatalogView }) {
  const { t } = useI18n()
  if (catalog.state !== 'ok') {
    return (
      <div className="alert alertWarning" role="status" data-testid="catalog-status">
        <div className="alertContent">
          <div className="alertTitle">{t(catalog.state === 'unreachable' ? 'plugins.catalogUnreachable' : catalog.state === 'invalid' ? 'plugins.catalogInvalid' : 'plugins.catalogUntrusted')}</div>
          {catalog.message && <div className="alertMessage">{catalog.message}</div>}
          {catalog.detail && (
            <div className="alertMessage" data-testid="catalog-detail">
              {catalog.detail}
            </div>
          )}
          {catalog.details && catalog.details.length > 0 && (
            <ul className="alertMessage" data-testid="catalog-details">
              {catalog.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    )
  }
  return (
    <div className={styles.titleRow} data-testid="catalog-status">
      <span className={`chip ${catalog.official ? 'chipSuccess' : 'chipWarning'}`}>
        {catalog.official ? t('plugins.officialCatalog') : t('plugins.customCatalog')}
      </span>
      {catalog.extraKey && (
        <span className={styles.notice}>
          {t('plugins.extraTrustedKey')}
        </span>
      )}
      {catalog.replayed && (
        <span className={styles.notice}>{t('plugins.replayedCatalog')}</span>
      )}
    </div>
  )
}
