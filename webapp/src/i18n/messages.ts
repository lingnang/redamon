export type Locale = 'en' | 'zh-CN'

export const messages = {
  en: {
    'language.label': 'Language',
    'language.english': 'English',
    'language.chinese': '简体中文',
    'nav.redZone': 'Red Zone',
    'nav.opsConfig': 'Ops Config',
    'nav.cypherFix': 'CypherFix',
    'nav.insights': 'Insights',
    'nav.trafficMind': 'TrafficMind',
    'nav.plugins': 'Plugins',
    'nav.reports': 'Reports',
    'nav.projects': 'Projects',
    'nav.users': 'Users',
    'nav.wiki': 'Wiki Documentation',
    'nav.settings': 'Global Settings',
  },
  'zh-CN': {
    'language.label': '语言',
    'language.english': 'English',
    'language.chinese': '简体中文',
    'nav.redZone': '红区',
    'nav.opsConfig': '运维配置',
    'nav.cypherFix': '漏洞修复',
    'nav.insights': '安全洞察',
    'nav.trafficMind': '流量分析',
    'nav.plugins': '插件',
    'nav.reports': '报告',
    'nav.projects': '项目',
    'nav.users': '用户',
    'nav.wiki': 'Wiki 文档',
    'nav.settings': '全局设置',
  },
} as const

export type MessageKey = keyof typeof messages.en
