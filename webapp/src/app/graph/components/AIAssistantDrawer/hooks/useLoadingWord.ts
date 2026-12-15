import { useState, useEffect } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { messages, type MessageKey } from '@/i18n/messages'

const LOADING_STATUS_KEYS = [
  'assistant.loadingStatus1',
  'assistant.loadingStatus2',
  'assistant.loadingStatus3',
  'assistant.loadingStatus4',
  'assistant.loadingStatus5',
  'assistant.loadingStatus6',
  'assistant.loadingStatus7',
  'assistant.loadingStatus8',
  'assistant.loadingStatus9',
  'assistant.loadingStatus10',
  'assistant.loadingStatus11',
  'assistant.loadingStatus12',
  'assistant.loadingStatus13',
  'assistant.loadingStatus14',
  'assistant.loadingStatus15',
  'assistant.loadingStatus16',
  'assistant.loadingStatus17',
  'assistant.loadingStatus18',
  'assistant.loadingStatus19',
  'assistant.loadingStatus20',
  'assistant.loadingStatus21',
  'assistant.loadingStatus22',
  'assistant.loadingStatus23',
  'assistant.loadingStatus24',
  'assistant.loadingStatus25',
  'assistant.loadingStatus26',
  'assistant.loadingStatus27',
  'assistant.loadingStatus28',
  'assistant.loadingStatus29',
  'assistant.loadingStatus30',
  'assistant.loadingStatus31',
  'assistant.loadingStatus32',
  'assistant.loadingStatus33',
  'assistant.loadingStatus34',
  'assistant.loadingStatus35',
  'assistant.loadingStatus36',
  'assistant.loadingStatus37',
  'assistant.loadingStatus38',
  'assistant.loadingStatus39',
  'assistant.loadingStatus40',
  'assistant.loadingStatus41',
  'assistant.loadingStatus42',
  'assistant.loadingStatus43',
  'assistant.loadingStatus44',
  'assistant.loadingStatus45',
  'assistant.loadingStatus46',
  'assistant.loadingStatus47',
  'assistant.loadingStatus48',
  'assistant.loadingStatus49',
  'assistant.loadingStatus50',
] as const satisfies readonly MessageKey[]

/** English display words retained for the loading indicator's component tests. */
export const LOADING_STATUS_WORDS = LOADING_STATUS_KEYS.map(key => messages.en[key])

function useRotatingWord(wordCount: number, intervalMs = 2500) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * wordCount))
  useEffect(() => {
    const timer = setInterval(() => {
      setIndex(prev => {
        let next: number
        do {
          next = Math.floor(Math.random() * wordCount)
        } while (next === prev && wordCount > 1)
        return next
      })
    }, intervalMs)
    return () => clearInterval(timer)
  }, [wordCount, intervalMs])
  return index
}

export function useLoadingWord(): string {
  const { t } = useI18n()
  const index = useRotatingWord(LOADING_STATUS_KEYS.length)
  return t(LOADING_STATUS_KEYS[index])
}
