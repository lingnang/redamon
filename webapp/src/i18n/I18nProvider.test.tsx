import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { I18nProvider, useI18n } from './I18nProvider'

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider>{children}</I18nProvider>
}

describe('I18nProvider', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.lang = 'en'
  })

  it('starts in Simplified Chinese when no preference has been saved', async () => {
    const { result } = renderHook(() => useI18n(), { wrapper })

    await waitFor(() => expect(result.current.locale).toBe('zh-CN'))
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(result.current.t('language.label')).toBe('语言')
  })

  it('restores a saved Simplified Chinese preference', async () => {
    window.localStorage.setItem('redamon-locale', 'zh-CN')
    const { result } = renderHook(() => useI18n(), { wrapper })

    await waitFor(() => expect(result.current.locale).toBe('zh-CN'))
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(result.current.t('language.label')).toBe('语言')
  })

  it('persists language changes and updates the document language', async () => {
    const { result } = renderHook(() => useI18n(), { wrapper })

    act(() => result.current.setLocale('zh-CN'))

    expect(result.current.locale).toBe('zh-CN')
    expect(window.localStorage.getItem('redamon-locale')).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')

    act(() => result.current.setLocale('en'))

    expect(result.current.locale).toBe('en')
    expect(window.localStorage.getItem('redamon-locale')).toBe('en')
    expect(document.documentElement.lang).toBe('en')
  })
})
