import { describe, expect, it } from 'vitest'
import { messages, type MessageKey } from '@/i18n/messages'
import { workflowToolLabel, workflowToolLabelByName } from './workflowDefinition'

const zh = (key: MessageKey) => messages['zh-CN'][key]

describe('workflow tool localization', () => {
  it('uses Simplified Chinese labels for descriptive workflow tools', () => {
    expect(workflowToolLabel('SubdomainDiscovery', zh)).toBe('子域名发现')
    expect(workflowToolLabel('OsintEnrichment', zh)).toBe('OSINT 信息收集')
    expect(workflowToolLabel('IpAttribution', zh)).toBe('IP 归属分析')
    expect(workflowToolLabel('EndpointAiClassifier', zh)).toBe('端点 AI 分类器')
    expect(workflowToolLabel('AiSurfaceRecon', zh)).toBe('AI 攻击面侦察')
    expect(workflowToolLabel('GraphqlScan', zh)).toBe('GraphQL 扫描')
    expect(workflowToolLabel('SubdomainTakeover', zh)).toBe('子域名接管检测')
    expect(workflowToolLabel('RouteExposure', zh)).toBe('路由暴露检测')
  })

  it('keeps product names and unknown tool identifiers stable', () => {
    expect(workflowToolLabel('Nmap', zh)).toBe('Nmap')
    expect(workflowToolLabel('UnknownTool', zh)).toBe('UnknownTool')
  })

  it('localizes labels already materialized into graph tooltips', () => {
    expect(workflowToolLabelByName('Subdomain Discovery', zh)).toBe('子域名发现')
    expect(workflowToolLabelByName('Nmap', zh)).toBe('Nmap')
    expect(workflowToolLabelByName('custom tool', zh)).toBe('custom tool')
  })
})
