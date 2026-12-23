import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { messages } from './messages'
import { SETTINGS } from '@/lib/tradecraft/settingsSpec'

describe('locale message catalogs', () => {
  it('does not define duplicate keys in either source catalog', () => {
    const source = readFileSync(path.join(process.cwd(), 'src/i18n/messages.ts'), 'utf8').replace(/\r\n/g, '\n')
    const chineseStart = source.indexOf("  'zh-CN': {")
    const chineseEnd = source.lastIndexOf('\n  },\n} as const')
    expect(chineseStart).toBeGreaterThan(0)
    expect(chineseEnd).toBeGreaterThan(chineseStart)

    const catalogs = [
      source.slice(source.indexOf('  en: {'), chineseStart),
      source.slice(source.indexOf('\n', chineseStart) + 1, chineseEnd),
    ]
    for (const catalog of catalogs) {
      const keys = [...catalog.matchAll(/^\s*['"]([^'"]+)['"]\s*:/gm)].map((match) => match[1])
      expect(new Set(keys).size, 'duplicate keys in locale source').toBe(keys.length)
    }
  })

  it('keeps the Simplified Chinese catalog in sync with English keys', () => {
    expect(Object.keys(messages['zh-CN']).sort()).toEqual(Object.keys(messages.en).sort())
  })

  it('keeps Chinese text out of the English catalog', () => {
    for (const [key, value] of Object.entries(messages.en)) {
      expect(value, 'English translation for ' + key).not.toMatch(/[\u3400-\u9fff]/)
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


  it('localizes every Tradecraft setting label and help in both catalogs', () => {
    for (const setting of SETTINGS) {
      for (const part of ['label', 'help'] as const) {
        const key = `settings.tradecraft.field.${setting.key}.${part}` as keyof typeof messages.en
        expect(messages.en[key], `English Tradecraft copy for ${setting.key}.${part}`).toBeTruthy()
        expect(messages['zh-CN'][key], `Chinese Tradecraft copy for ${setting.key}.${part}`).toBeTruthy()
      }
    }
  })

  it('localizes every registry-generated project setting label and hint', () => {
    const fields = ["agentBruteForceMaxWordlistAttempts","agentBruteforceSpeed","agentLlmParseMaxRetries","fireteamConfirmationTimeoutSec","wappalyzerNpmVersion","nucleiTakeoverRunTimeout","supplyChainDeepAnalysisEnabled","supplyChainEcosystems","supplyChainOrgDeepAnalysisEnabled","supplyChainOrgIncludeArchived","supplyChainOrgIncludeForks","supplyChainOrgMaxRepos","supplyChainOrgRef","supplyChainRepoScope","jsluiceExcludePatterns","jsluiceVerifyAcceptStatus","baddnsNameservers","baddnsRunTimeout","subjackRunTimeout","subjackTimeout","takeoverCertValidationEnabled","tlsxCipherConcurrency","tlsxDelay","tlsxMaxHostnamesPerIp","tlsxRetries","tlsxRunTimeout","tlsxScanMode","webCachePoisonCacheBusterParam","webCachePoisonTimeout","webCachePoisonTimeoutPerReq","webCachePoisonVerifySsl","routeExposureMaxRps","routeExposureWorkers","routeExposureTimeout","routeExposureMaxRoutesPerHost","routeExposureMaxRoutesTotal","captureProxyEnabled"]
    for (const field of fields) {
      for (const part of ['label', 'hint']) {
        const key = `projects.registryField.${field}.${part}` as keyof typeof messages.en
        expect(messages.en[key], `English registry text for ${field}.${part}`).toBeTruthy()
        expect(messages['zh-CN'][key], `Chinese registry text for ${field}.${part}`).toBeTruthy()
      }
    }
  })
})
