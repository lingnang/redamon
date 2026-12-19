import type { ShareToggles } from '@/lib/authz/adminShares'

/**
 * How the console names a share's level (§6.1): Read or Read + Write, then the toggles it carries.
 * Pure, so the projects page's inline list and the Shares page say it the same way.
 */
const TOGGLE_WORDS: ReadonlyArray<[keyof ShareToggles, string]> = [
  ['rawData', 'Raw data'],
  ['runScans', 'Run scans'],
  ['useAgent', 'Use the agent'],
  ['exploit', 'Exploitation & shells'],
  ['manage', 'Manage (co-owner)'],
]

export interface ShareLevelWords {
  read: string
  readWrite: string
  rawData: string
  runScans: string
  useAgent: string
  exploitationShells: string
  manage: string
  unknownLevel: string
}

export function shareLevelLabel(access: string, toggles: ShareToggles, words?: ShareLevelWords): string {
  const labels: Record<keyof ShareToggles, string> = words ? {
    rawData: words.rawData, runScans: words.runScans, useAgent: words.useAgent,
    exploit: words.exploitationShells, manage: words.manage,
  } : Object.fromEntries(TOGGLE_WORDS) as Record<keyof ShareToggles, string>
  const level = access === 'write' ? (words?.readWrite ?? 'Read + Write') : access === 'read' ? (words?.read ?? 'Read') : (words?.unknownLevel ?? `Unknown level (${access})`).replace('{access}', access)
  const on = TOGGLE_WORDS.filter(([key]) => toggles[key]).map(([key]) => labels[key])
  return on.length ? `${level} · ${on.join(', ')}` : level
}

/** A date and time as the console shows them, or the fallback when there is none. */
export function whenLabel(iso: string | null, fallback: string, locale?: 'en' | 'zh-CN'): string {
  const when = iso ? new Date(iso) : null
  if (!when || Number.isNaN(when.getTime())) return fallback
  return when.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : locale === 'en' ? 'en-US' : undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
