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
  'Full attack surface map': 'assistant.suggestionLabel.fullAttackSurfaceMap',
  'Subdomain enumeration summary': 'assistant.suggestionLabel.subdomainEnumerationSummary',
  'External IP and port inventory': 'assistant.suggestionLabel.externalIpAndPortInventory',
  'ASN and network mapping': 'assistant.suggestionLabel.asnAndNetworkMapping',
  'CDN and WAF detection summary': 'assistant.suggestionLabel.cdnAndWafDetectionSummary',
  'Critical and high severity CVEs': 'assistant.suggestionLabel.criticalAndHighSeverityCves',
  'CISA KEV matches': 'assistant.suggestionLabel.cisaKevMatches',
  'Exploitable CVEs with Metasploit modules': 'assistant.suggestionLabel.exploitableCvesWithMetasploitModules',
  'Prioritized risk summary': 'assistant.suggestionLabel.prioritizedRiskSummary',
  'CVEs with public exploit code': 'assistant.suggestionLabel.cvesWithPublicExploitCode',
  'Outdated software inventory': 'assistant.suggestionLabel.outdatedSoftwareInventory',
  'Web server and framework versions': 'assistant.suggestionLabel.webServerAndFrameworkVersions',
  'Database and cache services': 'assistant.suggestionLabel.databaseAndCacheServices',
  'CMS and application detection': 'assistant.suggestionLabel.cmsAndApplicationDetection',
  'Technology stack by host': 'assistant.suggestionLabel.technologyStackByHost',
  'Discovered endpoints and parameters': 'assistant.suggestionLabel.discoveredEndpointsAndParameters',
  'Admin panels and login pages': 'assistant.suggestionLabel.adminPanelsAndLoginPages',
  'API endpoint discovery': 'assistant.suggestionLabel.apiEndpointDiscovery',
  'Sensitive file and directory exposure': 'assistant.suggestionLabel.sensitiveFileAndDirectoryExposure',
  'Form and input analysis': 'assistant.suggestionLabel.formAndInputAnalysis',
  'Deep Nmap scan on key targets': 'assistant.suggestionLabel.deepNmapScanOnKeyTargets',
  'UDP service discovery': 'assistant.suggestionLabel.udpServiceDiscovery',
  'Quick port scan on new targets': 'assistant.suggestionLabel.quickPortScanOnNewTargets',
  'SMB and NetBIOS enumeration': 'assistant.suggestionLabel.smbAndNetbiosEnumeration',
  'Nmap NSE vulnerability scripts': 'assistant.suggestionLabel.nmapNseVulnerabilityScripts',
  'GitHub leaked secrets inventory': 'assistant.suggestionLabel.githubLeakedSecretsInventory',
  'Validate leaked credentials': 'assistant.suggestionLabel.validateLeakedCredentials',
  'Brute-forceable service inventory': 'assistant.suggestionLabel.bruteForceableServiceInventory',
  'Default credential lookup': 'assistant.suggestionLabel.defaultCredentialLookup',
  'TLS certificate audit': 'assistant.suggestionLabel.tlsCertificateAudit',
  'HTTP security headers analysis': 'assistant.suggestionLabel.httpSecurityHeadersAnalysis',
  'SSL/TLS weakness scan': 'assistant.suggestionLabel.sslTlsWeaknessScan',
  'CORS and cookie security audit': 'assistant.suggestionLabel.corsAndCookieSecurityAudit',
  'Research top CVEs in depth': 'assistant.suggestionLabel.researchTopCvesInDepth',
  'Search for exploit PoCs': 'assistant.suggestionLabel.searchForExploitPocs',
  'Searchsploit local lookup': 'assistant.suggestionLabel.searchsploitLocalLookup',
  'CVE exploit chain analysis': 'assistant.suggestionLabel.cveExploitChainAnalysis',
  'Show the leaked one-time links seen on urlscan': 'assistant.suggestionLabel.showTheLeakedOneTimeLinksSeenOnUrlscan',
  'Which hosts serve problem pages?': 'assistant.suggestionLabel.whichHostsServeProblemPages',
  'Which origins were found through urlscan?': 'assistant.suggestionLabel.whichOriginsWereFoundThroughUrlscan',
  'Full Shodan host profile': 'assistant.suggestionLabel.fullShodanHostProfile',
  'Search for exposed services in target org': 'assistant.suggestionLabel.searchForExposedServicesInTargetOrg',
  'Find vulnerable hosts (has_vuln filter)': 'assistant.suggestionLabel.findVulnerableHostsHasVulnFilter',
  'Subdomain discovery via Shodan DNS': 'assistant.suggestionLabel.subdomainDiscoveryViaShodanDns',
  'Reverse DNS on target IPs': 'assistant.suggestionLabel.reverseDnsOnTargetIps',
  'Count exposed services before deep scan': 'assistant.suggestionLabel.countExposedServicesBeforeDeepScan',
  'Find exposed sensitive files': 'assistant.suggestionLabel.findExposedSensitiveFiles',
  'Discover admin panels and login pages': 'assistant.suggestionLabel.discoverAdminPanelsAndLoginPages',
  'Find directory listings': 'assistant.suggestionLabel.findDirectoryListings',
  'Discover exposed API docs and endpoints': 'assistant.suggestionLabel.discoverExposedApiDocsAndEndpoints',
  'Find configuration and credential leaks': 'assistant.suggestionLabel.findConfigurationAndCredentialLeaks',
  'Discover error pages with stack traces': 'assistant.suggestionLabel.discoverErrorPagesWithStackTraces',
  'Find exposed Git and SVN repositories': 'assistant.suggestionLabel.findExposedGitAndSvnRepositories',
  'Comprehensive dork sweep': 'assistant.suggestionLabel.comprehensiveDorkSweep',
  'Nuclei verification of top CVEs': 'assistant.suggestionLabel.nucleiVerificationOfTopCves',
  'Probe for exposed admin interfaces': 'assistant.suggestionLabel.probeForExposedAdminInterfaces',
  'Version fingerprinting via curl': 'assistant.suggestionLabel.versionFingerprintingViaCurl',
  'Nuclei full template scan': 'assistant.suggestionLabel.nucleiFullTemplateScan',
  'Test for path traversal': 'assistant.suggestionLabel.testForPathTraversal',
  'Exploit the most critical CVE': 'assistant.suggestionLabel.exploitTheMostCriticalCve',
  'Exploit a critical CVE and open a session': 'assistant.suggestionLabel.exploitACriticalCveAndOpenASession',
  'Exploit a known RCE vulnerability': 'assistant.suggestionLabel.exploitAKnownRceVulnerability',
  'Chain vulnerabilities for RCE': 'assistant.suggestionLabel.chainVulnerabilitiesForRce',
  'Exploit a web server CVE': 'assistant.suggestionLabel.exploitAWebServerCve',
  'Test SSH credentials and explore the server': 'assistant.suggestionLabel.testSshCredentialsAndExploreTheServer',
  'Test default credentials on all services': 'assistant.suggestionLabel.testDefaultCredentialsOnAllServices',
  'Leverage GitHub secrets to access the server': 'assistant.suggestionLabel.leverageGithubSecretsToAccessTheServer',
  'Test web login form credentials': 'assistant.suggestionLabel.testWebLoginFormCredentials',
  'Database credential testing': 'assistant.suggestionLabel.databaseCredentialTesting',
  'FTP anonymous and credential testing': 'assistant.suggestionLabel.ftpAnonymousAndCredentialTesting',
  'Exploit SQL injection on web forms': 'assistant.suggestionLabel.exploitSqlInjectionOnWebForms',
  'Upload a web shell via file upload': 'assistant.suggestionLabel.uploadAWebShellViaFileUpload',
  'Test for command injection': 'assistant.suggestionLabel.testForCommandInjection',
  'Check the debug consoles recon found, without exploiting them': 'assistant.suggestionLabel.checkTheDebugConsolesReconFoundWithoutExploitingThem',
  'Exploit SSRF vulnerabilities': 'assistant.suggestionLabel.exploitSsrfVulnerabilities',
  'Test for directory traversal and LFI': 'assistant.suggestionLabel.testForDirectoryTraversalAndLfi',
  'Exploit XSS for session hijacking': 'assistant.suggestionLabel.exploitXssForSessionHijacking',
  'Test service availability (auto-select best vector)': 'assistant.suggestionLabel.testServiceAvailabilityAutoSelectBestVector',
  'Test web server resilience': 'assistant.suggestionLabel.testWebServerResilience',
  'Stress test target service availability': 'assistant.suggestionLabel.stressTestTargetServiceAvailability',
  'Test RDP resilience via MS12-020': 'assistant.suggestionLabel.testRdpResilienceViaMs12020',
  'Test IIS via MS15-034 (HTTP.sys)': 'assistant.suggestionLabel.testIisViaMs15034HttpSys',
  'Test Apache via Range header': 'assistant.suggestionLabel.testApacheViaRangeHeader',
  'Search for availability test modules for target service': 'assistant.suggestionLabel.searchForAvailabilityTestModulesForTargetService',
  'Slowloris (incomplete headers)': 'assistant.suggestionLabel.slowlorisIncompleteHeaders',
  'Slow POST body (R.U.D.Y.)': 'assistant.suggestionLabel.slowPostBodyRUDY',
  'Range header test': 'assistant.suggestionLabel.rangeHeaderTest',
  'Hash collision test (PHP/Java/Python)': 'assistant.suggestionLabel.hashCollisionTestPhpJavaPython',
  'TCP SYN flood test': 'assistant.suggestionLabel.tcpSynFloodTest',
  'UDP flood test': 'assistant.suggestionLabel.udpFloodTest',
  'ICMP flood test': 'assistant.suggestionLabel.icmpFloodTest',
  'ReDoS (regex backtracking test)': 'assistant.suggestionLabel.redosRegexBacktrackingTest',
  'XML entity expansion test': 'assistant.suggestionLabel.xmlEntityExpansionTest',
  'GraphQL depth/complexity test': 'assistant.suggestionLabel.graphqlDepthComplexityTest',
  'Resource exhaustion via API test': 'assistant.suggestionLabel.resourceExhaustionViaApiTest',
  'Range header overflow test': 'assistant.suggestionLabel.rangeHeaderOverflowTest',
  'Malformed Content-Length test': 'assistant.suggestionLabel.malformedContentLengthTest',
  'Header size limit test': 'assistant.suggestionLabel.headerSizeLimitTest',
  'Confirm recon serialized-object candidates': 'assistant.suggestionLabel.confirmReconSerializedObjectCandidates',
  'Prove a Java sink with a URLDNS oracle': 'assistant.suggestionLabel.proveAJavaSinkWithAUrldnsOracle',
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
