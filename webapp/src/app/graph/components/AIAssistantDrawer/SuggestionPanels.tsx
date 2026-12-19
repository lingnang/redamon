'use client'

import React, { useState } from 'react'
import { Shield, Target, Zap, ChevronDown } from 'lucide-react'
import { INFORMATIONAL_GROUPS, EXPLOITATION_GROUPS, POST_EXPLOITATION_GROUPS } from './suggestionData'
import styles from './AIAssistantDrawer.module.css'
import { useI18n } from '@/i18n/I18nProvider'

const SUGGESTION_GROUP_KEYS = {
  attack_surface: 'assistant.suggestionGroup.attackSurface',
  vuln_analysis: 'assistant.suggestionGroup.vulnerabilityAnalysis',
  tech_intel: 'assistant.suggestionGroup.technologyIntelligence',
  web_recon: 'assistant.suggestionGroup.webApplicationRecon',
  network_recon: 'assistant.suggestionGroup.networkRecon',
  cred_exposure: 'assistant.suggestionGroup.credentialExposure',
  tls_security: 'assistant.suggestionGroup.tlsSecurity',
  osint_research: 'assistant.suggestionGroup.osintResearch',
  shodan_dork: 'assistant.suggestionGroup.shodanDork',
  active_verify: 'assistant.suggestionGroup.activeVerification',
  cve_exploit: 'assistant.suggestionGroup.cveExploit',
  brute_force: 'assistant.suggestionGroup.credentialTesting',
  web_attacks: 'assistant.suggestionGroup.webApplicationAttacks',
  dos: 'assistant.suggestionGroup.availabilityTesting',
  deserialization: 'assistant.suggestionGroup.insecureDeserialization',
  path_traversal: 'assistant.suggestionGroup.pathTraversal',
  access_control: 'assistant.suggestionGroup.brokenAccessControl',
  http_request_smuggling: 'assistant.suggestionGroup.httpRequestSmuggling',
  xxe: 'assistant.suggestionGroup.xmlExternalEntity',
  crypto_attack: 'assistant.suggestionGroup.cryptographicAttacks',
  manual_exploit: 'assistant.suggestionGroup.manualExploitation',
  cred_harvest: 'assistant.suggestionGroup.credentialHarvesting',
  privesc: 'assistant.suggestionGroup.privilegeEscalation',
  lateral_movement: 'assistant.suggestionGroup.lateralMovement',
  data_exfil: 'assistant.suggestionGroup.dataAccessVerification',
  persistence: 'assistant.suggestionGroup.persistenceAssessment',
  sys_enum: 'assistant.suggestionGroup.systemEnumeration',
} as const

const SUGGESTION_LABEL_KEYS = {
  'Full attack surface map': 'assistant.suggestionLabel.fullttackurfaceap',
  'Subdomain enumeration summary': 'assistant.suggestionLabel.subdomainnumerationummary',
  'External IP and port inventory': 'assistant.suggestionLabel.externalpndortnventory',
  'ASN and network mapping': 'assistant.suggestionLabel.asnndetworkapping',
  'CDN and WAF detection summary': 'assistant.suggestionLabel.cdnndafetectionummary',
  'Critical and high severity CVEs': 'assistant.suggestionLabel.criticalndigheverityves',
  'CISA KEV matches': 'assistant.suggestionLabel.cisaevatches',
  'Exploitable CVEs with Metasploit modules': 'assistant.suggestionLabel.exploitablevesithetasploitodules',
  'Prioritized risk summary': 'assistant.suggestionLabel.prioritizediskummary',
  'CVEs with public exploit code': 'assistant.suggestionLabel.cvesithublicxploitode',
  'Outdated software inventory': 'assistant.suggestionLabel.outdatedoftwarenventory',
  'Web server and framework versions': 'assistant.suggestionLabel.weberverndrameworkersions',
  'Database and cache services': 'assistant.suggestionLabel.databasendacheervices',
  'CMS and application detection': 'assistant.suggestionLabel.cmsndpplicationetection',
  'Technology stack by host': 'assistant.suggestionLabel.technologytackyost',
  'Discovered endpoints and parameters': 'assistant.suggestionLabel.discoveredndpointsndarameters',
  'Admin panels and login pages': 'assistant.suggestionLabel.adminanelsndoginages',
  'API endpoint discovery': 'assistant.suggestionLabel.apindpointiscovery',
  'Sensitive file and directory exposure': 'assistant.suggestionLabel.sensitiveilendirectoryxposure',
  'Form and input analysis': 'assistant.suggestionLabel.formndnputnalysis',
  'Deep Nmap scan on key targets': 'assistant.suggestionLabel.deepmapcanneyargets',
  'UDP service discovery': 'assistant.suggestionLabel.udperviceiscovery',
  'Quick port scan on new targets': 'assistant.suggestionLabel.quickortcannewargets',
  'SMB and NetBIOS enumeration': 'assistant.suggestionLabel.smbndetbiosnumeration',
  'Nmap NSE vulnerability scripts': 'assistant.suggestionLabel.nmapseulnerabilitycripts',
  'GitHub leaked secrets inventory': 'assistant.suggestionLabel.githubeakedecretsnventory',
  'Validate leaked credentials': 'assistant.suggestionLabel.validateeakedredentials',
  'Brute-forceable service inventory': 'assistant.suggestionLabel.bruteorceableervicenventory',
  'Default credential lookup': 'assistant.suggestionLabel.defaultredentialookup',
  'TLS certificate audit': 'assistant.suggestionLabel.tlsertificateudit',
  'HTTP security headers analysis': 'assistant.suggestionLabel.httpecurityeadersnalysis',
  'SSL/TLS weakness scan': 'assistant.suggestionLabel.ssllseaknesscan',
  'CORS and cookie security audit': 'assistant.suggestionLabel.corsndookieecurityudit',
  'Research top CVEs in depth': 'assistant.suggestionLabel.researchopvesnepth',
  'Search for exploit PoCs': 'assistant.suggestionLabel.searchorxploitocs',
  'Searchsploit local lookup': 'assistant.suggestionLabel.searchsploitocalookup',
  'CVE exploit chain analysis': 'assistant.suggestionLabel.cvexploithainnalysis',
  'Show the leaked one-time links seen on urlscan': 'assistant.suggestionLabel.showheeakedneimeinkseennrlscan',
  'Which hosts serve problem pages?': 'assistant.suggestionLabel.whichostserveroblemages',
  'Which origins were found through urlscan?': 'assistant.suggestionLabel.whichriginsereoundhroughrlscan',
  'Full Shodan host profile': 'assistant.suggestionLabel.fullhodanostrofile',
  'Search for exposed services in target org': 'assistant.suggestionLabel.searchorxposedervicesnargetrg',
  'Find vulnerable hosts (has_vuln filter)': 'assistant.suggestionLabel.findulnerableostsasulnilter',
  'Subdomain discovery via Shodan DNS': 'assistant.suggestionLabel.subdomainiscoveryiahodanns',
  'Reverse DNS on target IPs': 'assistant.suggestionLabel.reversensnargetps',
  'Count exposed services before deep scan': 'assistant.suggestionLabel.countxposederviceseforeeepcan',
  'Find exposed sensitive files': 'assistant.suggestionLabel.findxposedensitiveiles',
  'Discover admin panels and login pages': 'assistant.suggestionLabel.discoverdminanelsndoginages',
  'Find directory listings': 'assistant.suggestionLabel.findirectoryistings',
  'Discover exposed API docs and endpoints': 'assistant.suggestionLabel.discoverxposedpiocsndndpoints',
} as const

interface SuggestionPanelsProps {
  isConnected: boolean
  setInputValue: (v: string) => void
}

export function SuggestionPanels({ isConnected, setInputValue }: SuggestionPanelsProps) {
  const { t } = useI18n()
  const [openTemplateGroup, setOpenTemplateGroup] = useState<string | null>(null)
  const [openInfoSubGroup, setOpenInfoSubGroup] = useState<string | null>(null)
  const [openExploitSubGroup, setOpenExploitSubGroup] = useState<string | null>(null)
  const [openPostSubGroup, setOpenPostSubGroup] = useState<string | null>(null)

  return (
    <div className={styles.templateGroups}>
      {/* Informational */}
      <div className={styles.templateGroup}>
        <button
          className={`${styles.templateGroupHeader} ${openTemplateGroup === 'informational' ? styles.templateGroupHeaderOpen : ''}`}
          onClick={() => setOpenTemplateGroup(prev => prev === 'informational' ? null : 'informational')}
          style={{ '--tg-color': 'var(--text-tertiary)' } as React.CSSProperties}
        >
          <Shield size={14} />
          <span>{t('assistant.informational')}</span>
          <ChevronDown size={14} className={styles.templateGroupChevron} />
        </button>
        {openTemplateGroup === 'informational' && (
          <div className={styles.templateGroupItems}>
            {INFORMATIONAL_GROUPS.map(group => (
              <React.Fragment key={group.id}>
                <button
                  className={`${styles.templateSubGroupHeader} ${openInfoSubGroup === group.id ? styles.templateSubGroupHeaderOpen : ''}`}
                  onClick={() => setOpenInfoSubGroup(prev => prev === group.id ? null : group.id)}
                >
                  <span>{SUGGESTION_GROUP_KEYS[group.id as keyof typeof SUGGESTION_GROUP_KEYS] ? t(SUGGESTION_GROUP_KEYS[group.id as keyof typeof SUGGESTION_GROUP_KEYS]) : group.title}</span>
                  <ChevronDown size={12} className={styles.templateSubGroupChevron} />
                </button>
                {openInfoSubGroup === group.id && (
                  <div className={styles.templateSubGroupItems}>
                    {group.items.map((section, i) => (
                      <React.Fragment key={i}>
                        {section.osLabel && <span className={styles.templateOsLabel}>{section.osLabel}</span>}
                        {section.suggestions.map((s, j) => (
                          <button key={j} className={styles.suggestion} onClick={() => setInputValue(s.prompt)} disabled={!isConnected}>
                            {SUGGESTION_LABEL_KEYS[s.label as keyof typeof SUGGESTION_LABEL_KEYS] ? t(SUGGESTION_LABEL_KEYS[s.label as keyof typeof SUGGESTION_LABEL_KEYS]) : s.label}
                          </button>
                        ))}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* Exploitation */}
      <div className={styles.templateGroup}>
        <button
          className={`${styles.templateGroupHeader} ${openTemplateGroup === 'exploitation' ? styles.templateGroupHeaderOpen : ''}`}
          onClick={() => setOpenTemplateGroup(prev => prev === 'exploitation' ? null : 'exploitation')}
          style={{ '--tg-color': 'var(--status-warning)' } as React.CSSProperties}
        >
          <Target size={14} />
          <span>{t('assistant.exploitation')}</span>
          <ChevronDown size={14} className={styles.templateGroupChevron} />
        </button>
        {openTemplateGroup === 'exploitation' && (
          <div className={styles.templateGroupItems}>
            {EXPLOITATION_GROUPS.map(group => (
              <React.Fragment key={group.id}>
                <button
                  className={`${styles.templateSubGroupHeader} ${openExploitSubGroup === group.id ? styles.templateSubGroupHeaderOpen : ''}`}
                  onClick={() => setOpenExploitSubGroup(prev => prev === group.id ? null : group.id)}
                >
                  <span>{SUGGESTION_GROUP_KEYS[group.id as keyof typeof SUGGESTION_GROUP_KEYS] ? t(SUGGESTION_GROUP_KEYS[group.id as keyof typeof SUGGESTION_GROUP_KEYS]) : group.title}</span>
                  <ChevronDown size={12} className={styles.templateSubGroupChevron} />
                </button>
                {openExploitSubGroup === group.id && (
                  <div className={styles.templateSubGroupItems}>
                    {group.items.map((section, i) => (
                      <React.Fragment key={i}>
                        {section.osLabel && <span className={styles.templateOsLabel}>{section.osLabel}</span>}
                        {section.suggestions.map((s, j) => (
                          <button key={j} className={styles.suggestion} onClick={() => setInputValue(s.prompt)} disabled={!isConnected}>
                            {SUGGESTION_LABEL_KEYS[s.label as keyof typeof SUGGESTION_LABEL_KEYS] ? t(SUGGESTION_LABEL_KEYS[s.label as keyof typeof SUGGESTION_LABEL_KEYS]) : s.label}
                          </button>
                        ))}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* Post-Exploitation */}
      <div className={styles.templateGroup}>
        <button
          className={`${styles.templateGroupHeader} ${openTemplateGroup === 'post_exploitation' ? styles.templateGroupHeaderOpen : ''}`}
          onClick={() => setOpenTemplateGroup(prev => prev === 'post_exploitation' ? null : 'post_exploitation')}
          style={{ '--tg-color': 'var(--status-error)' } as React.CSSProperties}
        >
          <Zap size={14} />
          <span>{t('assistant.postExploitation')}</span>
          <ChevronDown size={14} className={styles.templateGroupChevron} />
        </button>
        {openTemplateGroup === 'post_exploitation' && (
          <div className={styles.templateGroupItems}>
            {POST_EXPLOITATION_GROUPS.map(group => (
              <React.Fragment key={group.id}>
                <button
                  className={`${styles.templateSubGroupHeader} ${openPostSubGroup === group.id ? styles.templateSubGroupHeaderOpen : ''}`}
                  onClick={() => setOpenPostSubGroup(prev => prev === group.id ? null : group.id)}
                >
                  <span>{SUGGESTION_GROUP_KEYS[group.id as keyof typeof SUGGESTION_GROUP_KEYS] ? t(SUGGESTION_GROUP_KEYS[group.id as keyof typeof SUGGESTION_GROUP_KEYS]) : group.title}</span>
                  <ChevronDown size={12} className={styles.templateSubGroupChevron} />
                </button>
                {openPostSubGroup === group.id && (
                  <div className={styles.templateSubGroupItems}>
                    {group.items.map((section, i) => (
                      <React.Fragment key={i}>
                        {section.osLabel && <span className={styles.templateOsLabel}>{section.osLabel}</span>}
                        {section.suggestions.map((s, j) => (
                          <button key={j} className={styles.suggestion} onClick={() => setInputValue(s.prompt)} disabled={!isConnected}>
                            {SUGGESTION_LABEL_KEYS[s.label as keyof typeof SUGGESTION_LABEL_KEYS] ? t(SUGGESTION_LABEL_KEYS[s.label as keyof typeof SUGGESTION_LABEL_KEYS]) : s.label}
                          </button>
                        ))}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
