'use client'

import { useRef, useState, type ChangeEvent } from 'react'
import { FileJson, FileKey, Package, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import { Modal } from '@/components/ui'
import { PERMISSION_TEXT, isPluginPermission } from '@/lib/plugins/permissions'
import shared from './plugins.module.css'
import styles from './OfflineInstallDialog.module.css'

interface Found {
  pluginId: string
  displayName: string
  version: string
  permissions: string[]
  dataVersion?: number
}

export interface InstalledPlugin {
  version: string
  dataVersion: number
  grantedPermissions: string[]
}

interface OfflineInstallDialogProps {
  isOpen: boolean
  busy?: boolean
  /** The installed plugins: an archive of one of them is an update, worded as one. */
  installed?: Record<string, InstalledPlugin>
  /** The server asked: approved skill versions the plugin left, to restore or not. */
  restoreCount?: number
  onSubmit: (form: FormData) => void
  onCancel: () => void
}

/** WebCrypto exists only in a secure context: HTTPS, or localhost. */
class NoWebCryptoError extends Error {}

/** One catch covers reading both files and hashing; each failure says which it was. */
function inspectFailure(e: unknown, t: (key: MessageKey) => string): string {
  if (e instanceof NoWebCryptoError) {
    return t('plugins.archiveHashHttps')
  }
  if (e instanceof SyntaxError) return t('plugins.catalogNotJson')
  const name = e instanceof Error && e.name !== 'Error' ? e.name : null
  return `${t('plugins.invalidCatalogFile')}${name ? ` (${name})` : ''}.`
}

async function sha256Hex(file: File): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) throw new NoWebCryptoError()
  // Copied into this realm's typed array: jsdom (the tests) hands out ArrayBuffers WebCrypto refuses.
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(new Uint8Array(await file.arrayBuffer())))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

interface FilePickProps {
  icon: LucideIcon
  label: string
  hint: string
  accept: string
  file: File | null
  disabled: boolean
  onChange: (e: ChangeEvent<HTMLInputElement>) => void
}

function FilePick({ icon: Icon, label, hint, accept, file, disabled, onChange }: FilePickProps) {
  const { t } = useI18n()
  const cls = [styles.pick, file ? styles.picked : '', disabled ? styles.pickDisabled : ''].filter(Boolean).join(' ')
  return (
    <label className={cls}>
      <input type="file" className={styles.fileInput} accept={accept} onChange={onChange} disabled={disabled} />
      <span className={styles.pickIcon}>
        <Icon size={16} />
      </span>
      <span className={styles.pickText}>
        <span className={styles.pickLabel}>{label}</span>
        <span className={styles.pickName}>{file ? file.name : hint}</span>
      </span>
      <span className="secondaryButton">{file ? t('plugins.changeFile') : t('plugins.chooseFile')}</span>
    </label>
  )
}

/**
 * Install from file (README.PLUGINS.md §9.7): an archive with a catalog and signature that
 * cover it. The browser only reads the catalog to show the release's permissions for
 * consent; the server checks everything again exactly as for a download.
 */
export function OfflineInstallDialog({ isOpen, busy = false, installed = {}, restoreCount = 0, onSubmit, onCancel }: OfflineInstallDialogProps) {
  const { t } = useI18n()
  // Mounted when it opens, so it starts empty each time.
  const [archive, setArchive] = useState<File | null>(null)
  const [catalog, setCatalog] = useState<File | null>(null)
  const [signature, setSignature] = useState<File | null>(null)
  const [found, setFound] = useState<Found | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [restore, setRestore] = useState(true)
  const latest = useRef(0)

  /** Finds the release the catalog pins for this archive, to show its permissions. */
  const inspect = async (a: File | null, c: File | null) => {
    const turn = ++latest.current
    setFound(null)
    setProblem(null)
    setAgreed(false)
    if (!a || !c) return
    let next: Found | null = null
    let why: string | null = null
    try {
      const doc = JSON.parse(await c.text()) as {
        plugins?: {
          id: string
          displayName?: string
          releases?: { version: string; sha256: string; permissions?: string[]; dataVersion?: number }[]
        }[]
      }
      const sha = await sha256Hex(a)
      for (const p of doc.plugins ?? []) {
        const r = p.releases?.find((x) => x.sha256 === sha)
        if (r) {
          next = { pluginId: p.id, displayName: p.displayName ?? p.id, version: r.version, permissions: r.permissions ?? [], dataVersion: r.dataVersion }
        }
      }
      if (!next) why = t('plugins.archiveNotListed')
    } catch (e) {
      why = inspectFailure(e, t)
    }
    if (turn !== latest.current) return
    setFound(next)
    setProblem(why)
  }

  const submit = () => {
    if (!archive || !catalog || !signature || !found) return
    const form = new FormData()
    form.set('archive', archive)
    form.set('catalog', catalog)
    form.set('signature', signature)
    form.set('acceptedPermissions', JSON.stringify(found.permissions))
    if (restoreCount > 0) form.set('restoreOverrides', String(restore))
    onSubmit(form)
  }

  // The server installs, or updates an installed plugin: the prompt says which, as ConsentDialog does.
  const current = found ? installed[found.pluginId] : undefined
  const verb = current ? t('plugins.update') : t('plugins.install')
  const newPermissions = current ? (found?.permissions ?? []).filter((p) => !current.grantedPermissions.includes(p)) : []
  const migratesData = !!current && found?.dataVersion !== undefined && found.dataVersion !== current.dataVersion

  const picked = (e: ChangeEvent<HTMLInputElement>) => e.target.files?.[0] ?? null
  const onArchive = (e: ChangeEvent<HTMLInputElement>) => {
    const f = picked(e)
    setArchive(f)
    void inspect(f, catalog)
  }
  const onCatalog = (e: ChangeEvent<HTMLInputElement>) => {
    const f = picked(e)
    setCatalog(f)
    void inspect(archive, f)
  }
  const onSignature = (e: ChangeEvent<HTMLInputElement>) => setSignature(picked(e))

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      title={t('plugins.offlineInstallTitle')}
      footer={
        <>
          <button type="button" className="secondaryButton" onClick={onCancel} disabled={busy}>
            {t('plugins.cancel')}
          </button>
          <button type="button" className="primaryButton" disabled={!found || !signature || !agreed || busy} onClick={submit}>
            {busy ? (current ? t('plugins.updatingVerb') : t('plugins.installing')) : found ? `${verb} ${found.displayName} ${found.version}` : t('plugins.installFileAction')}
          </button>
        </>
      }
    >
      <div className={styles.body}>
        <div className={styles.intro}>
          <ShieldCheck size={15} className={styles.introIcon} />
          <span>
            {t('plugins.sameChecksAsDownload')}
          </span>
        </div>
        <div className={styles.files}>
          <FilePick
            icon={Package}
            label={t('plugins.pluginArchive')}
            hint={t('plugins.releaseArchiveHint')}
            accept=".gz,.tgz,application/gzip"
            file={archive}
            disabled={busy}
            onChange={onArchive}
          />
          <FilePick
            icon={FileJson}
            label={t('plugins.catalogFile')}
            hint="catalog.json"
            accept=".json,application/json"
            file={catalog}
            disabled={busy}
            onChange={onCatalog}
          />
          <FilePick
            icon={FileKey}
            label={t('plugins.signatureFile')}
            hint={t('plugins.catalogJsonSig')}
            accept=".sig"
            file={signature}
            disabled={busy}
            onChange={onSignature}
          />
        </div>
        {problem && <div className={shared.error}>{problem}</div>}
        {found && (
          <div className={styles.review}>
            {current && (
              <p>
                {t('plugins.updateFromVersion').replace('{name}', found.displayName).replace('{from}', current.version).replace('{to}', found.version)}
              </p>
            )}
            <p>
              {found.displayName} {found.version}{' '}
              {found.permissions.length ? t('plugins.asksPermissions') : t('plugins.noExtraPermissions')}
            </p>
            <ul className={shared.permissionList}>
              {found.permissions.map((p) => (
                <li key={p}>
                  <div className={shared.permissionTitle}>
                    <span>{isPluginPermission(p) ? PERMISSION_TEXT[p].title : p}</span>
                    {newPermissions.includes(p) && <span className={`chip chipWarning ${shared.newTag}`}>{t('plugins.new')}</span>}
                  </div>
                  <p className={shared.permissionText}>{isPluginPermission(p) ? PERMISSION_TEXT[p].consent : t('plugins.unknownToInstance')}</p>
                </li>
              ))}
            </ul>
            {migratesData && (
              <div className="alert alertWarning">
                <div className="alertContent">
                  <div className="alertMessage">
                    {t('plugins.changeDataFormat')}
                  </div>
                </div>
              </div>
            )}
            {restoreCount > 0 && (
              <div className={shared.choice} role="radiogroup" aria-label={t('plugins.approvedSkillVersions')}>
                <span>
                  {t('plugins.restoreCount').replace('{count}', String(restoreCount))}
                </span>
                <label>
                  <input type="radio" name="offline-restore" checked={restore} onChange={() => setRestore(true)} />
                  <span>{t('plugins.restoreSkills')}</span>
                </label>
                <label>
                  <input type="radio" name="offline-restore" checked={!restore} onChange={() => setRestore(false)} />
                  <span>{t('plugins.factoryText')}</span>
                </label>
              </div>
            )}
            <label className={shared.consentLine}>
              <input type="checkbox" className="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>{t('plugins.consent')}</span>
            </label>
          </div>
        )}
      </div>
    </Modal>
  )
}
