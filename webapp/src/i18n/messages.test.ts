import { describe, expect, it } from 'vitest'
import { messages } from './messages'

describe('locale message catalogs', () => {
  it('keeps the Simplified Chinese catalog in sync with English keys', () => {
    expect(Object.keys(messages['zh-CN']).sort()).toEqual(Object.keys(messages.en).sort())
  })

  it('keeps Chinese text out of the English catalog', () => {
    for (const [key, value] of Object.entries(messages.en)) {
      expect(value, 'English translation for ' + key).not.toMatch(/[\\u3400-\\u9fff]/)
    }
  })

  it('does not contain empty Simplified Chinese translations', () => {
    for (const [key, value] of Object.entries(messages['zh-CN'])) {
      expect(value.trim(), 'Translation for ' + key).not.toBe('')
    }
  })

  it('preserves interpolation placeholders in every translation', () => {
    const placeholders = (value: string) =>
      [...value.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]).sort()

    for (const key of Object.keys(messages.en) as Array<keyof typeof messages.en>) {
      expect(
        placeholders(messages['zh-CN'][key]),
        'Interpolation placeholders for ' + key,
      ).toEqual(placeholders(messages.en[key]))
    }
  })

  it('does not contain unresolved translation placeholders', () => {
    for (const [key, value] of Object.entries(messages['zh-CN'])) {
      expect(
        ['undefined', 'null', 'TODO', 'FIXME'].includes(value.trim()),
        'Unresolved translation for ' + key,
      ).toBe(false)
    }
  })
})
