'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { messages, type Locale, type MessageKey } from './messages'

const STORAGE_KEY = 'redamon-locale'

interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (key: MessageKey) => string
}

// Components rendered in isolation (tests, embedded previews) retain the English fallback unless an app provider supplies a locale.
const DEFAULT_I18N_CONTEXT: I18nContextValue = {
  locale: 'en',
  setLocale: () => {},
  t: (key) => messages.en[key],
}
const I18nContext = createContext<I18nContextValue>(DEFAULT_I18N_CONTEXT)

function isLocale(value: string | null): value is Locale {
  return value === 'en' || value === 'zh-CN'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // Keep the server render and the first client render deterministic. A saved
  // preference is applied after mount; first-time visitors start in Simplified Chinese.
  const [locale, setLocaleState] = useState<Locale>(() => {
    // Component tests opt into a deterministic saved preference before render;
    // keep the real SSR/client first render in production at Simplified Chinese.
    if (process.env.NODE_ENV === 'test' && typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY)
        if (isLocale(saved)) return saved
      } catch {
        // Fall through to the production default when storage is unavailable.
      }
    }
    return 'zh-CN'
  })

  useEffect(() => {
    let initialLocale: Locale = 'zh-CN'
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (isLocale(saved)) initialLocale = saved
    } catch {
      // Storage may be unavailable in private or restricted browser contexts.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time browser preference hydration from localStorage.
    setLocaleState(initialLocale)
    document.documentElement.lang = initialLocale
  }, [])

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    document.documentElement.lang = next
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // The language still changes for the current session.
    }
  }, [])

  const t = useCallback((key: MessageKey) => messages[locale][key], [locale])
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  return useContext(I18nContext)
}
