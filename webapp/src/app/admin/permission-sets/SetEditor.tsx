'use client'

import { useId, useMemo, useState, type FormEvent } from 'react'
import { Modal } from '@/components/ui'
import { fetchJson, toApiError } from '@/lib/apiError'
import { PERMISSIONS, type PermissionId } from '@/lib/authz/permissions'
import {
  MAX_DESCRIPTION, MAX_NAME, addable, addedBy, cloneStart, createBody, editBody, passwordNeeded, pickableAreas,
  type Draft, type SetKind, type SetRow,
} from './setModel'
import { SET_WORDS } from './setWords'
import pageStyles from '@/app/settings/users/page.module.css'
import choiceStyles from '@/components/admin/UserPermissions.module.css'
import styles from './sets.module.css'
import { useI18n } from '@/i18n/I18nProvider'

export type EditorMode = { kind: 'create'; source?: SetRow } | { kind: 'edit'; set: SetRow }

interface SetEditorProps {
  kind: SetKind
  mode: EditorMode
  /** What the signed-in person may give (permissionModel.ts `givableFrom`). */
  givable: ReadonlySet<PermissionId>
  onClose: () => void
  /** Saved: the line the page shows. */
  onSaved: (message: string) => void
}

interface PutAnswer {
  set?: { name?: string }
  changed?: boolean
  added?: string[]
  removed?: string[]
  signedOut?: number
}

const JSON_HEADERS = { 'Content-Type': 'application/json' }

function startOf(mode: EditorMode, givable: ReadonlySet<PermissionId>): { draft: Draft; leftOut: PermissionId[] } {
  if (mode.kind === 'edit') {
    return { draft: { name: mode.set.name, description: mode.set.description ?? '', permissions: [...mode.set.permissions] }, leftOut: [] }
  }
  if (mode.source) return cloneStart(mode.source, givable)
  return { draft: { name: '', description: '', permissions: [] }, leftOut: [] }
}

function savedLine(name: string, answer: PutAnswer, labels: { nothingChanged: string; summary: string; holdersLost: string }): string {
  if (answer.changed === false) return labels.nothingChanged.replace('{name}', name)
  const signedOut = answer.signedOut ?? 0
  return labels.summary.replace('{name}', name).replace('{added}', String(answer.added?.length ?? 0)).replace('{removed}', String(answer.removed?.length ?? 0)).replace('{signedOut}', signedOut ? ` ${labels.holdersLost.replace('{count}', String(signedOut))}` : '')
}

/**
 * Creates, clones or edits a set or profile (step 6.3; GV-02, GV-03; PE-11). The permissions it may
 * hold are listed by area; one the editor may not give is disabled with the reason in its label,
 * unless the set already holds it (keeping or removing it adds nothing). It asks for the editor's
 * password where the server takes it: every profile write (the confirmed Root's), and a member set
 * edit that adds a dangerous permission (ID-25). The server decides; its refusal shows here as it came.
 */
export function SetEditor({ kind, mode, givable, onClose, onSaved }: SetEditorProps) {
  const uid = useId()
  const { t } = useI18n()
  const words = SET_WORDS[kind]
  const one = kind === 'admin' ? t('admin.adminProfile') : t('admin.permissionSet')
  const permissionDescription = (id: string) => t(`admin.permissionDescription.${id}` as never)
  const pickHint = kind === 'admin' ? t('admin.profilePickHint') : t('admin.permissionSetPickHint')
  const areaLabel = (area: { id: string; title: string }) => ({ administration: t('admin.areaAdministration'), platform: t('admin.areaPlatform'), self: t('admin.areaSelf'), projects: t('admin.areaProjects'), recon: t('admin.areaRecon'), agent: t('admin.areaAgent'), workspace: t('admin.areaWorkspace'), graph: t('admin.areaGraph'), triage: t('admin.areaTriage'), reports: t('admin.areaReports'), traffic: t('admin.areaTraffic'), plugins: t('admin.areaPlugins') }[area.id] ?? area.title)
  const [start] = useState(() => startOf(mode, givable))
  const [draft, setDraft] = useState<Draft>(start.draft)
  const [password, setPassword] = useState('')
  const [askedByServer, setAskedByServer] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const original = mode.kind === 'edit' ? mode.set.permissions : []
  const groups = useMemo(() => pickableAreas(kind), [kind])
  const added = addedBy(original, draft.permissions)
  const needed = passwordNeeded(kind, mode.kind, added)
  const askPassword = needed !== null || askedByServer
  const body = mode.kind === 'edit' ? editBody(mode.set, draft) : createBody(draft, mode.source?.id)

  function toggle(permission: PermissionId, on: boolean) {
    setError('')
    setDraft((d) => ({ ...d, permissions: on ? [...d.permissions, permission] : d.permissions.filter((p) => p !== permission) }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pending || !body) return
    if (!draft.name.trim()) {
      setError(t('admin.giveSetName').replace('{kind}', one))
      return
    }
    if (askPassword && !password) {
      setError(t('admin.enterPasswordConfirmChange'))
      return
    }
    setError('')
    setPending(true)
    const edit = mode.kind === 'edit'
    try {
      const answer = await fetchJson<PutAnswer>(edit ? words.itemUrl(mode.set.id) : words.listUrl, {
        method: edit ? 'PUT' : 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(askPassword ? { ...body, stepUpPassword: password } : body),
      }, edit ? t('admin.couldNotChangeSet').replace('{kind}', one) : t('admin.couldNotCreateSet').replace('{kind}', one))
      onSaved(edit ? savedLine(mode.set.name, answer, { nothingChanged: t('admin.nothingChanged'), summary: t('admin.savedSetSummary'), holdersLost: t('admin.holdersLostPermission') }) : t('admin.createdSet').replace('{name}', draft.name.trim()))
      onClose()
    } catch (err) {
      const refusal = toApiError(err, t('admin.setNotSaved').replace('{kind}', one))
      if (refusal.code === 'step_up_required') setAskedByServer(true)
      setError(refusal.message)
      setPending(false)
    }
  }

  const title = mode.kind === 'edit' ? `${t('admin.edit')} ${mode.set.name}` : mode.source ? `${t('admin.clone')} ${mode.source.name}` : `${t('admin.new')} ${one}`
  const ids = { name: `${uid}-name`, description: `${uid}-description`, password: `${uid}-password` }

  return (
    <Modal isOpen onClose={pending ? () => {} : onClose} title={title} size="large">
      <form className={styles.editor} onSubmit={submit} noValidate>
        {error && <div className={pageStyles.error} role="alert">{error}</div>}
        <div className={pageStyles.field}>
          <label className={pageStyles.label} htmlFor={ids.name}>{t('admin.name')}</label>
          <input
            id={ids.name}
            className={pageStyles.input}
            value={draft.name}
            maxLength={MAX_NAME}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            disabled={pending}
            required
          />
        </div>
        <div className={pageStyles.field}>
          <label className={pageStyles.label} htmlFor={ids.description}>{t('admin.description')}</label>
          <textarea
            id={ids.description}
            className={`${pageStyles.input} ${styles.textarea}`}
            value={draft.description}
            maxLength={MAX_DESCRIPTION}
            onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
            disabled={pending}
          />
        </div>

        <fieldset className={choiceStyles.section}>
          <legend className={choiceStyles.sectionTitle}>{t('admin.permissions')}</legend>
          <span className={pageStyles.hint}>{pickHint}</span>
          {start.leftOut.length > 0 && (
            <span className={choiceStyles.refusal}>{t('admin.leftOutPermissions')} {start.leftOut.join(', ')}.</span>
          )}
          <div className={styles.permissionChoices}>
            {groups.map(({ area, permissions }) => (
              <div key={area.id} className={choiceStyles.area}>
                <p className={choiceStyles.areaTitle}>{areaLabel(area)}</p>
                {permissions.map((p) => {
                  const refused = !addable(p, original, givable)
                  const checked = draft.permissions.includes(p)
                  const hint = `${uid}-${p}`
                  return (
                    <div key={p} className={choiceStyles.item}>
                      <label className={choiceStyles.choice}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={pending || (refused && !checked)}
                          onChange={(e) => toggle(p, e.target.checked)}
                          aria-describedby={hint}
                        />
                        <span className={choiceStyles.permission}>{p}{refused ? ` (${t('admin.youDoNotHoldIt')})` : ''}</span>
                      </label>
                      <span id={hint} className={choiceStyles.description}>{permissionDescription(p)}</span>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </fieldset>

        {askPassword && (
          <div className={pageStyles.field}>
            <label className={pageStyles.label} htmlFor={ids.password}>{t('admin.yourPassword')}</label>
            <input
              id={ids.password}
              type="password"
              className={pageStyles.input}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              disabled={pending}
              aria-describedby={`${ids.password}-why`}
            />
            <span id={`${ids.password}-why`} className={pageStyles.hint}>
              {needed === 'root'
                ? t('admin.adminProfilePasswordReason')
                : needed
                  ? t('admin.dangerousPermissionPasswordReason').replace('{permissions}', needed.join(', '))
                  : t('admin.confirmWithOwnPassword')}
            </span>
          </div>
        )}

        <div className={pageStyles.modalActions}>
          <button type="button" className={pageStyles.actionButton} onClick={onClose} disabled={pending}>{t('admin.cancel')}</button>
          <button type="submit" className="primaryButton" disabled={pending || !body}>
            {pending ? t('admin.saving') : mode.kind === 'edit' ? t('admin.save') : t('admin.create')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
