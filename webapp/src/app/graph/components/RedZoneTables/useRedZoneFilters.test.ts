import { describe, expect, it } from 'vitest'
import { messages } from '@/i18n/messages'
import { localizeRedZoneColumnHeader } from './useRedZoneFilters'

const translate = (key: keyof typeof messages.en) => messages['zh-CN'][key]

describe('Red Zone column labels', () => {
  it('localizes shared filter and export column headers', () => {
    expect(localizeRedZoneColumnHeader({ key: 'cveCount', header: 'CVE Count' }, translate)).toBe('CVE 数量')
    expect(localizeRedZoneColumnHeader({ key: 'domain', header: 'Domain' }, translate)).toBe('域名')
  })

  it('preserves unknown extension-provided labels', () => {
    expect(localizeRedZoneColumnHeader({ key: 'custom', header: 'Custom field' }, translate)).toBe('Custom field')
  })
})
