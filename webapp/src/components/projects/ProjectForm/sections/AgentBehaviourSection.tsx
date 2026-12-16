'use client'

import { useState } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { ChevronDown, Bot, AlertTriangle, Info } from 'lucide-react'
import { Toggle, WikiInfoButton } from '@/components/ui'
import { useProject } from '@/providers/ProjectProvider'
import type { Project } from '@prisma/client'
import styles from '../ProjectForm.module.css'
import { ModelPicker } from '@/components/shared/ModelPicker'
import { REGEX_IPV4 } from '@/lib/validation'
import { RegistryFields } from '../RegistryFields'
import { field } from '@/lib/reconSettings/registry'
import { numericDefault } from '../formDefaults'

type FormData = Omit<Project, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'user'>

/**
 * Both vocabularies come from the registry, which is also what the save
 * validates against and what the RoE parse prompt teaches the model. Hard-coding
 * them here is how the UI drifts into offering a token the gate cannot enforce:
 * `roeForbiddenCategories` is matched EXACTLY against CATEGORY_TOOL_MAP, so a
 * value this list invents is recorded, shown as a rule, and never refuses
 * anything.
 */
const CATEGORY_LABELS: Record<string, string> = {
  brute_force: 'Credential testing',
  dos: 'Availability testing',
  social_engineering: 'Social engineering',
  physical: 'Physical access',
  exploitation: 'Exploitation',
}

const FORBIDDEN_CATEGORIES = (field('roeForbiddenCategories')?.values ?? []).map(value => ({
  value,
  label: CATEGORY_LABELS[value] ?? value,
}))

/** The agent's real tool names. A near-miss never matches the gate. */
const FORBIDDEN_TOOLS = field('roeForbiddenTools')?.values ?? []

/**
 * The agent's runtime default, `FIRETEAM_TIMEOUT_SEC` in
 * agentic/project_settings.py. The form shows it for a project without a value
 * and writes it back when an entry is not a number, so a different number here
 * would silently change the ceiling of a project the user never touched.
 */
export const FIRETEAM_TIMEOUT_SEC_DEFAULT = 7200

/** `agentVulnPromotion`'s Prisma default and AGENT_VULN_PROMOTION's in agentic/project_settings.py. */
export const AGENT_VULN_PROMOTION_DEFAULT = true
export const AGENT_VULN_PROMOTION_LABEL = 'Add Agent Findings to the Priority Board'

// Payload Direction (FU-26). Each person's reverse shells land in their own Kali sandbox: with no
// tunnel, only a port of the operator's pool reaches it from outside, and that port is the LPORT.
export const OWN_TUNNEL_NEEDED =
  'Needs your own tunnel turned on in Global Settings → Tunneling, with your own credentials, as well as this project setting.'
export const NO_TUNNEL_HINT =
  'No tunnel: a reverse shell reaches your Kali sandbox only through a port of the port pool your operator ' +
  'configured (KALI_SANDBOX_PORT_POOL), and the agent then uses your sandbox\'s own port as LPORT. Without a ' +
  'pool, use a tunnel or a bind payload.'
export const LHOST_HINT =
  'The address of the RedAmon host that the target can reach (its LAN or public IP). Never your Kali ' +
  'sandbox\'s own 10.214.x address: no target reaches it. Leave empty for bind mode.'
// The project's LPORT is never the agent's LPORT (D-F): without a pool nothing of a sandbox is
// published, so the only use left is marking a bind-only project (a bind port, no LHOST or LPORT).
export const LPORT_HINT =
  'Not used as LPORT: with a port pool the agent uses your sandbox\'s own port; with a tunnel, the ' +
  'tunnel\'s; with neither, only bind payloads work. Leave it empty.'

interface AgentBehaviourSectionProps {
  data: FormData
  updateField: <K extends keyof FormData>(field: K, value: FormData[K]) => void
  /** Docker host's LAN IP (from useDetectedHostIp), suggested as LHOST. Issue #180. */
  detectedHostIp?: string
}

export function AgentBehaviourSection({ data, updateField, detectedHostIp }: AgentBehaviourSectionProps) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(true)
  const { userId } = useProject()
  // A cleared number input holds '' in the form until blur clamps it, so typing "15" is not
  // clamped at "1". The form state admits that draft; the Project column types do not.
  const updateNumberDraft = updateField as <K extends keyof FormData>(field: K, value: FormData[K] | '') => void

  const toggleForbiddenTool = (tool: string) => {
    const tools = data.roeForbiddenTools || []
    updateField(
      'roeForbiddenTools',
      tools.includes(tool) ? tools.filter(t => t !== tool) : [...tools, tool]
    )
  }

  const toggleForbiddenCategory = (cat: string) => {
    const cats = data.roeForbiddenCategories || []
    updateField(
      'roeForbiddenCategories',
      cats.includes(cat) ? cats.filter(c => c !== cat) : [...cats, cat]
    )
  }

  return (
    <div className={`${styles.section} ${styles.formSkin}`}>
      <div className={styles.sectionHeader} onClick={() => setIsOpen(!isOpen)}>
        <h2 className={styles.sectionTitle}>
          <Bot size={16} />
          {t('assistant.agentBehaviour')}
          <WikiInfoButton target="AgentBehaviour" />
        </h2>
        <ChevronDown
          size={16}
          className={`${styles.sectionIcon} ${isOpen ? styles.sectionIconOpen : ''}`}
        />
      </div>

      {isOpen && (
        <div className={styles.sectionContent}>
          <p className={styles.sectionDescription}>
            {t('projects.agentBehaviour.description')}
          </p>

          {/* LLM & Phase Configuration */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.agentBehaviour.phase.title')}</h3>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.agentBehaviour.phase.llmModel')}</label>
                <ModelPicker
                  userId={userId}
                  value={data.agentOpenaiModel}
                  onChange={(id) => updateField('agentOpenaiModel', id)}
                />
                <span className={styles.fieldHint}>
                  {t('projects.agentBehaviour.phase.modelHint')}
                </span>
              </div>
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.agentBehaviour.phase.activatePostExpl')}</span>
                <p className={styles.toggleDescription}>{t('projects.agentBehaviour.phase.activatePostExplHint')}</p>
              </div>
              <Toggle
                checked={data.agentActivatePostExplPhase}
                onChange={(checked) => updateField('agentActivatePostExplPhase', checked)}
              />
            </div>
            <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{t('projects.agentBehaviour.phase.postExplType')}</label>
                <select
                  className="select"
                  value={data.agentPostExplPhaseType}
                  onChange={(e) => updateField('agentPostExplPhaseType', e.target.value)}
                >
                  <option value="statefull">{t('projects.agentBehaviour.phase.stateful')}</option>
                  <option value="stateless">{t('projects.agentBehaviour.phase.stateless')}</option>
                </select>
                <span className={styles.fieldHint}>{t('projects.agentBehaviour.phase.statefulHint')}</span>
              </div>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.agentBehaviour.phase.informationalPrompt')}</label>
              <textarea
                className="textarea"
                value={data.agentInformationalSystemPrompt}
                onChange={(e) => updateField('agentInformationalSystemPrompt', e.target.value)}
                placeholder={t('projects.agentBehaviour.phase.informationalPlaceholder')}
                rows={2}
              />
              <span className={styles.fieldHint}>{t('projects.agentBehaviour.phase.informationalHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.agentBehaviour.phase.exploitationPrompt')}</label>
              <textarea
                className="textarea"
                value={data.agentExplSystemPrompt}
                onChange={(e) => updateField('agentExplSystemPrompt', e.target.value)}
                placeholder={t('projects.agentBehaviour.phase.exploitationPlaceholder')}
                rows={2}
              />
              <span className={styles.fieldHint}>{t('projects.agentBehaviour.phase.exploitationHint')}</span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.agentBehaviour.phase.postExplPrompt')}</label>
              <textarea
                className="textarea"
                value={data.agentPostExplSystemPrompt}
                onChange={(e) => updateField('agentPostExplSystemPrompt', e.target.value)}
                placeholder={t('projects.agentBehaviour.phase.postExplPlaceholder')}
                rows={2}
              />
              <span className={styles.fieldHint}>{t('projects.agentBehaviour.phase.postExplHint')}</span>
            </div>
          </div>

          {/* Payload Direction */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>{t('projects.agentBehaviour.payload.title')}</h3>
            <p className={styles.sectionDescription}>
              {t('projects.agentBehaviour.payload.directionDescription')}
            </p>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>{t('projects.agentBehaviour.payload.tunnelProvider')}</label>
              <select
                className="select"
                value={data.agentNgrokTunnelEnabled ? 'ngrok' : data.agentChiselTunnelEnabled ? 'chisel' : 'none'}
                onChange={(e) => {
                  const val = e.target.value;
                  updateField('agentNgrokTunnelEnabled', val === 'ngrok');
                  updateField('agentChiselTunnelEnabled', val === 'chisel');
                }}
              >
                <option value="none">{t('projects.agentBehaviour.payload.none')}</option>
                <option value="ngrok">{t('projects.agentBehaviour.payload.ngrok')}</option>
                <option value="chisel">{t('projects.agentBehaviour.payload.chisel')}</option>
              </select>
              <span className={styles.fieldHint}>
                {data.agentNgrokTunnelEnabled && `${t('projects.agentBehaviour.payload.ownTunnelNeeded')} {t('projects.agentBehaviour.payload.ngrokTunnelHint')}`}
                {data.agentChiselTunnelEnabled && `${t('projects.agentBehaviour.payload.ownTunnelNeeded')} {t('projects.agentBehaviour.payload.chiselTunnelHint')}`}
                {!data.agentNgrokTunnelEnabled && !data.agentChiselTunnelEnabled && t('projects.agentBehaviour.payload.noTunnelHint')}
              </span>
            </div>
            {(data.agentNgrokTunnelEnabled || data.agentChiselTunnelEnabled) ? (
              <div className={`${styles.callout} ${styles.calloutInfo}`}>
                <Info size={14} />
                <span>
                  <strong>{t('projects.agentBehaviour.payload.noManualConfig')}</strong>{' '}
                  {data.agentNgrokTunnelEnabled && t('projects.agentBehaviour.payload.ngrokAuto')}
                  {data.agentChiselTunnelEnabled && t('projects.agentBehaviour.payload.chiselAuto')}
                </span>
              </div>
            ) : (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.agentBehaviour.payload.lhost')}</label>
                  <input
                    type="text"
                    className="textInput"
                    value={data.agentLhost}
                    onChange={(e) => updateField('agentLhost', e.target.value)}
                    placeholder={t('projects.agentBehaviour.payload.lhostPlaceholder')}
                  />
                  <span className={styles.fieldHint}>{LHOST_HINT}</span>
                  {detectedHostIp && REGEX_IPV4.test(detectedHostIp) && detectedHostIp !== data.agentLhost && (
                    <span className={styles.suggestionRow}>
                      {t('projects.agentBehaviour.payload.detectedHostIp').replace('{ip}', detectedHostIp)}
                      <button
                        type="button"
                        className={styles.suggestionButton}
                        onClick={() => updateField('agentLhost', detectedHostIp)}
                      >
                        {t('projects.agentBehaviour.payload.useThis')}
                      </button>
                    </span>
                  )}
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>LPORT</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.agentLport || ''}
                    onChange={(e) => updateField('agentLport', e.target.value === '' ? null : parseInt(e.target.value))}
                    min={1}
                    max={65535}
                    placeholder={t('projects.agentBehaviour.payload.lportPlaceholder')}
                  />
                  <span className={styles.fieldHint}>{LPORT_HINT}</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{t('projects.agentBehaviour.payload.bindPort')}</label>
                  <input
                    type="number"
                    className="textInput"
                    value={data.agentBindPortOnTarget || ''}
                    onChange={(e) => updateField('agentBindPortOnTarget', e.target.value === '' ? null : parseInt(e.target.value))}
                    min={1}
                    max={65535}
                    placeholder={t('projects.agentBehaviour.payload.bindPortPlaceholder')}
                  />
                  <span className={styles.fieldHint}>{t('projects.agentBehaviour.payload.bindPortHint')}</span>
                </div>
              </div>
            )}
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{t('projects.agentBehaviour.payload.useHttps')}</span>
                <p className={styles.toggleDescription}>{t('projects.agentBehaviour.payload.useHttpsHint')}</p>
              </div>
              <Toggle
                checked={data.agentPayloadUseHttps}
                onChange={(checked) => updateField('agentPayloadUseHttps', checked)}
              />
            </div>
          </div>

          {/* Fireteam (multi-agent) */}
          {(() => {
            const fireteamEnabled = data.fireteamEnabled ?? true
            const maxConcurrent = data.fireteamMaxConcurrent ?? 5
            const maxMembers = data.fireteamMaxMembers ?? 5
            const memberMaxIter = data.fireteamMemberMaxIterations ?? 10
            const timeoutSec = data.fireteamTimeoutSec ?? FIRETEAM_TIMEOUT_SEC_DEFAULT
            const propensity = data.fireteamPropensity ?? 3
            const allowedPhasesRaw = data.fireteamAllowedPhases ?? ['informational', 'exploitation', 'post_exploitation']
            const allowedPhases: string[] = Array.isArray(allowedPhasesRaw)
              ? allowedPhasesRaw
              : String(allowedPhasesRaw || '').split(',').map(s => s.trim()).filter(Boolean)
            const togglePhase = (phase: string) => {
              const next = allowedPhases.includes(phase)
                ? allowedPhases.filter(p => p !== phase)
                : [...allowedPhases, phase]
              if (next.length === 0) return // at least one phase required
              updateField('fireteamAllowedPhases', next)
            }
            const crossError =
              fireteamEnabled && maxConcurrent > maxMembers
                ? t('projects.agentBehaviour.fireteam.maxConcurrentError')
                : null
            return (
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>{t('projects.agentBehaviour.fireteam.title')}</h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.agentBehaviour.fireteam.enable')}</span>
                    <p className={styles.toggleDescription}>
                      {t('projects.agentBehaviour.fireteam.enableHint')}
                    </p>
                  </div>
                  <Toggle
                    checked={fireteamEnabled}
                    onChange={(v) => updateField('fireteamEnabled', v)}
                    aria-label={t('projects.agentBehaviour.fireteam.enable')}
                  />
                </div>
                {fireteamEnabled && (
                  <>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.fireteam.maxConcurrent')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={maxConcurrent}
                          min={1}
                          max={8}
                          onChange={(e) => {
                            // Pass raw value (string or NaN) through during typing.
                            // Clamping on every keystroke makes it impossible to enter
                            // multi-digit numbers - e.g. typing `15` clamps `1` to `2`
                            // before the user can finish.
                            const raw = e.target.value
                            updateNumberDraft('fireteamMaxConcurrent', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(1, Math.min(8, n)) : 5
                            updateField('fireteamMaxConcurrent', v)
                          }}
                        />
                        <span className={styles.fieldHint}>{t('projects.agentBehaviour.fireteam.maxConcurrentHint')}</span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.fireteam.maxMembers')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={maxMembers}
                          min={2}
                          max={8}
                          onChange={(e) => {
                            const raw = e.target.value
                            updateNumberDraft('fireteamMaxMembers', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(2, Math.min(8, n)) : 5
                            updateField('fireteamMaxMembers', v)
                          }}
                        />
                        <span className={styles.fieldHint}>{t('projects.agentBehaviour.fireteam.maxMembersHint')}</span>
                      </div>
                    </div>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.fireteam.maxIterations')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={memberMaxIter}
                          min={5}
                          max={50}
                          onChange={(e) => {
                            const raw = e.target.value
                            updateNumberDraft('fireteamMemberMaxIterations', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(5, Math.min(50, n)) : 10
                            updateField('fireteamMemberMaxIterations', v)
                          }}
                        />
                        <span className={styles.fieldHint}>{t('projects.agentBehaviour.fireteam.maxIterationsHint')}</span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.fireteam.waveTimeout')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={timeoutSec}
                          min={60}
                          max={7200}
                          onChange={(e) => {
                            const raw = e.target.value
                            updateNumberDraft('fireteamTimeoutSec', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(60, Math.min(7200, n)) : FIRETEAM_TIMEOUT_SEC_DEFAULT
                            updateField('fireteamTimeoutSec', v)
                          }}
                        />
                        <span className={styles.fieldHint}>{t('projects.agentBehaviour.fireteam.waveTimeoutHint')}</span>
                      </div>
                    </div>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>{t('projects.agentBehaviour.fireteam.allowedPhases')}</label>
                      <div className={styles.checkboxGroup}>
                        {(['informational', 'exploitation', 'post_exploitation'] as const).map(p => (
                          <label key={p} className="checkboxLabel">
                            <input
                              type="checkbox"
                              className="checkbox"
                              checked={allowedPhases.includes(p)}
                              onChange={() => togglePhase(p)}
                            />
                            {t(p === 'informational' ? 'projects.agentBehaviour.phase.informational' : p === 'exploitation' ? 'projects.agentBehaviour.phase.exploitation' : 'projects.agentBehaviour.phase.postExpl')}
                          </label>
                        ))}
                      </div>
                      <span className={styles.fieldHint}>
                        {t('projects.agentBehaviour.fireteam.allowedPhasesHint')}
                      </span>
                    </div>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>
                        {t('projects.agentBehaviour.fireteam.propensity')}: <strong>{propensity}/5</strong>
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        step={1}
                        value={propensity}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(5, parseInt(e.target.value) || 3))
                          updateField('fireteamPropensity', v)
                        }}
                        style={{ width: '100%' }}
                      />
                      <div className={styles.fieldHint} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                        <span>{t('projects.agentBehaviour.fireteam.propensityLow')}</span>
                        <span>{t('projects.agentBehaviour.fireteam.propensityBalanced')}</span>
                        <span>{t('projects.agentBehaviour.fireteam.propensityHigh')}</span>
                      </div>
                      <span className={styles.fieldHint}>
                        {t('projects.agentBehaviour.fireteam.propensityHint')}
                      </span>
                    </div>
                    {crossError && (
                      <div className={`${styles.callout} ${styles.calloutDanger}`} role="alert">
                        <AlertTriangle size={14} />
                        <span>{crossError}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          })()}

          {/* Exploit-Path Search (LATS) */}
          {(() => {
            const latsEnabled = data.agentLatsEnabled ?? false
            const shadowMode = data.agentLatsShadowMode ?? false
            const phaseExpl = data.agentLatsPhaseExploitation ?? true
            const phasePostExpl = data.agentLatsPhasePostExpl ?? false
            const maxRollouts = data.agentLatsMaxRollouts ?? 50
            const maxDepth = data.agentLatsMaxDepth ?? 6
            const branching = data.agentLatsBranching ?? 6
            const minHypotheses = data.agentLatsMinHypotheses ?? 2
            const maxTreeNodes = data.agentLatsMaxTreeNodes ?? 120
            const uctC = data.agentLatsUctC ?? 1.4
            const pruneFloor = data.agentLatsPruneFloor ?? 0.15
            const noPhase = latsEnabled && !phaseExpl && !phasePostExpl
            return (
              <div className={styles.subSection}>
                <h3 className={styles.subSectionTitle}>
                  {t('projects.agentBehaviour.lats.title')}
                  <WikiInfoButton target="Lats" />
                </h3>
                <div className={styles.toggleRow}>
                  <div>
                    <span className={styles.toggleLabel}>{t('projects.agentBehaviour.lats.enable')}</span>
                    <p className={styles.toggleDescription}>
                      {t('projects.agentBehaviour.lats.enableHint')}
                    </p>
                  </div>
                  <Toggle
                    checked={latsEnabled}
                    onChange={(v) => updateField('agentLatsEnabled', v)}
                    aria-label={t('projects.agentBehaviour.lats.enable')}
                  />
                </div>
                {latsEnabled && (
                  <>
                    {shadowMode && (
                      <div className={`${styles.callout} ${styles.calloutInfo}`}>
                        <Info size={14} />
                        <span>
                          <strong>{t('projects.agentBehaviour.lats.observeOnly')}</strong> {t('projects.agentBehaviour.lats.observeOnlyHint')}
                        </span>
                      </div>
                    )}
                    <div className={styles.toggleRow}>
                      <div>
                        <span className={styles.toggleLabel}>{t('projects.agentBehaviour.lats.shadowMode')}</span>
                        <p className={styles.toggleDescription}>{t('projects.agentBehaviour.lats.shadowModeHint')}</p>
                      </div>
                      <Toggle
                        checked={shadowMode}
                        onChange={(v) => updateField('agentLatsShadowMode', v)}
                        aria-label={t('projects.agentBehaviour.lats.shadowMode')}
                      />
                    </div>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.searchPhases')}</label>
                      <div className={styles.checkboxGroup}>
                        <label className="checkboxLabel">
                          <input
                            type="checkbox"
                            className="checkbox"
                            checked={phaseExpl}
                            onChange={(e) => updateField('agentLatsPhaseExploitation', e.target.checked)}
                          />
                          {t('projects.agentBehaviour.phase.exploitation')}
                        </label>
                        <label className="checkboxLabel">
                          <input
                            type="checkbox"
                            className="checkbox"
                            checked={phasePostExpl}
                            onChange={(e) => updateField('agentLatsPhasePostExpl', e.target.checked)}
                          />
                          <span>{t('projects.agentBehaviour.phase.postExpl')} <em>({t('projects.agentBehaviour.lats.experimental')})</em></span>
                        </label>
                      </div>
                      <span className={styles.fieldHint}>{t('projects.agentBehaviour.lats.phaseRequiredHint')}</span>
                    </div>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.searchBudget')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={maxRollouts}
                          min={4}
                          max={300}
                          onChange={(e) => {
                            const raw = e.target.value
                            updateNumberDraft('agentLatsMaxRollouts', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(4, Math.min(300, n)) : 50
                            updateField('agentLatsMaxRollouts', v)
                          }}
                        />
                        <span className={styles.fieldHint}>
                          {t('projects.agentBehaviour.lats.searchBudgetHint').replace('{maxRollouts}', String(maxRollouts)).replace('{maxDepth}', String(maxDepth))}
                        </span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.maxDepth')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={maxDepth}
                          min={2}
                          max={10}
                          onChange={(e) => {
                            const raw = e.target.value
                            updateNumberDraft('agentLatsMaxDepth', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(2, Math.min(10, n)) : 6
                            updateField('agentLatsMaxDepth', v)
                          }}
                        />
                        <span className={styles.fieldHint}>{t('projects.agentBehaviour.lats.maxDepthHint')}</span>
                      </div>
                    </div>
                    <div className={styles.fieldRow}>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.branchWidth')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={branching}
                          min={2}
                          max={10}
                          onChange={(e) => {
                            const raw = e.target.value
                            updateNumberDraft('agentLatsBranching', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(2, Math.min(10, n)) : 6
                            updateField('agentLatsBranching', v)
                          }}
                        />
                        <span className={styles.fieldHint}>{t('projects.agentBehaviour.lats.branchWidthHint')}</span>
                      </div>
                      <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.activationSensitivity')}</label>
                        <input
                          type="number"
                          className="textInput"
                          value={minHypotheses}
                          min={2}
                          max={4}
                          onChange={(e) => {
                            const raw = e.target.value
                            updateNumberDraft('agentLatsMinHypotheses', raw === '' ? '' : parseInt(raw))
                          }}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value)
                            const v = Number.isFinite(n) ? Math.max(2, Math.min(4, n)) : 2
                            updateField('agentLatsMinHypotheses', v)
                          }}
                        />
                        <span className={styles.fieldHint}>{t('projects.agentBehaviour.lats.activationSensitivityHint')}</span>
                      </div>
                    </div>
                    <details>
                      <summary className={styles.disclosureSummary}>{t('projects.agentBehaviour.lats.advanced')}</summary>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                        <div className={styles.fieldGroup}>
                          <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.explorationVsFocus')}: <strong>{Number(uctC).toFixed(1)}</strong></label>
                          <input
                            type="range"
                            min={0.5}
                            max={2.5}
                            step={0.1}
                            value={uctC}
                            onChange={(e) => updateField('agentLatsUctC', parseFloat(e.target.value))}
                            style={{ width: '100%' }}
                          />
                          <span className={styles.fieldHint}>{t('projects.agentBehaviour.lats.explorationVsFocusHint')}</span>
                        </div>
                        <div className={styles.fieldGroup}>
                          <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.pruneAggressiveness')}: <strong>{Number(pruneFloor).toFixed(2)}</strong></label>
                          <input
                            type="range"
                            min={0.0}
                            max={0.5}
                            step={0.05}
                            value={pruneFloor}
                            onChange={(e) => updateField('agentLatsPruneFloor', parseFloat(e.target.value))}
                            style={{ width: '100%' }}
                          />
                          <span className={styles.fieldHint}>{t('projects.agentBehaviour.lats.pruneAggressivenessHint')}</span>
                        </div>
                        <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
                          <div className={styles.fieldGroup}>
                            <label className={styles.fieldLabel}>{t('projects.agentBehaviour.lats.hardNodeCap')}</label>
                            <input
                              type="number"
                              className="textInput"
                              value={maxTreeNodes}
                              min={10}
                              max={1000}
                              onChange={(e) => {
                                const raw = e.target.value
                                updateNumberDraft('agentLatsMaxTreeNodes', raw === '' ? '' : parseInt(raw))
                              }}
                              onBlur={(e) => {
                                const n = parseInt(e.target.value)
                                const v = Number.isFinite(n) ? Math.max(10, Math.min(1000, n)) : 120
                                updateField('agentLatsMaxTreeNodes', v)
                              }}
                            />
                            <span className={styles.fieldHint}>{t('projects.agentBehaviour.lats.hardNodeCapHint')}</span>
                          </div>
                        </div>
                      </div>
                    </details>
                    {noPhase && (
                      <div className={`${styles.callout} ${styles.calloutDanger}`} role="alert">
                        <AlertTriangle size={14} />
                        <span>{t('projects.agentBehaviour.lats.selectPhaseError')}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          })()}

          {/* Agent Limits */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>Agent Limits</h3>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Max Iterations</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.agentMaxIterations}
                  onChange={(e) => updateField('agentMaxIterations', parseInt(e.target.value) || 100)}
                  min={1}
                />
                <span className={styles.fieldHint}>LLM reasoning iterations limit</span>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Trace Memory Steps</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.agentExecutionTraceMemorySteps}
                  onChange={(e) => updateField('agentExecutionTraceMemorySteps', parseInt(e.target.value) || 100)}
                  min={1}
                />
                <span className={styles.fieldHint}>Past steps kept in context</span>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Tool Output Max Chars</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.agentToolOutputMaxChars}
                  onChange={(e) => updateField('agentToolOutputMaxChars', parseInt(e.target.value) || numericDefault('agentToolOutputMaxChars'))}
                  min={1000}
                />
                <span className={styles.fieldHint}>Truncation limit for tool output</span>
              </div>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Plan Max Parallel Tools</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.agentPlanMaxParallelTools ?? 10}
                  onChange={(e) => updateField('agentPlanMaxParallelTools', parseInt(e.target.value) || 10)}
                  min={1}
                  max={50}
                />
                <span className={styles.fieldHint}>Concurrent tools per plan wave (root + fireteam); extras queue</span>
              </div>
            </div>
          </div>

          {/* The agent's own findings. Defaults to on, as the column does, so a
              project saved before the column existed shows what the agent does. */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>Agent Findings</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>{AGENT_VULN_PROMOTION_LABEL}</span>
                <p className={styles.toggleDescription}>
                  A weakness the agent confirms or exploits in a chat, on a host recon already has,
                  also becomes a finding on the Priority Board, ranked and reported beside the
                  scanners&apos; findings and marked as found by the agent. Off keeps chat findings in
                  the session only; the ones already on the board stay.
                </p>
              </div>
              <Toggle
                aria-label={AGENT_VULN_PROMOTION_LABEL}
                checked={data.agentVulnPromotion ?? AGENT_VULN_PROMOTION_DEFAULT}
                onChange={(checked) => updateField('agentVulnPromotion', checked)}
              />
            </div>
          </div>

          {/* Approval Gates */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>Approval Gates</h3>

            {(!data.agentRequireApprovalForExploitation || !data.agentRequireApprovalForPostExploitation || !(data.agentGuardrailEnabled ?? true) || !(data.agentRequireToolConfirmation ?? true)) && (
              <div className={`${styles.callout} ${styles.calloutDanger}`}>
                <AlertTriangle size={14} />
                <span>
                  <strong>Autonomous operation risk:</strong> One or more safety gates are disabled.
                  The AI agent may perform exploitation, post-exploitation, dangerous tool executions, or out-of-scope actions without human approval.
                  This significantly increases the risk of unintended damage to target systems.
                  You assume full responsibility for all autonomous agent actions.
                  See <a href="https://github.com/samugit83/redamon/blob/master/DISCLAIMER.md" target="_blank" rel="noopener noreferrer">DISCLAIMER.md</a> for details.
                </span>
              </div>
            )}

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Require Approval for Exploitation</span>
                <p className={styles.toggleDescription}>User confirmation before transitioning to exploitation phase.</p>
              </div>
              <Toggle
                checked={data.agentRequireApprovalForExploitation}
                onChange={(checked) => updateField('agentRequireApprovalForExploitation', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Require Approval for Post-Exploitation</span>
                <p className={styles.toggleDescription}>User confirmation before transitioning to post-exploitation phase.</p>
              </div>
              <Toggle
                checked={data.agentRequireApprovalForPostExploitation}
                onChange={(checked) => updateField('agentRequireApprovalForPostExploitation', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Require Tool Confirmation</span>
                <p className={styles.toggleDescription}>
                  Manual confirmation before executing dangerous tools
                  (nmap, nuclei, metasploit, hydra, kali shell, etc.).
                </p>
              </div>
              <Toggle
                checked={data.agentRequireToolConfirmation ?? true}
                onChange={(checked) => updateField('agentRequireToolConfirmation', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Agent Guardrail</span>
                <p className={styles.toggleDescription}>
                  Verify target authorization on session start and enforce scope restrictions
                  in the agent&apos;s prompt. Blocks the agent from operating against well-known
                  public targets and prevents out-of-scope actions.
                  Government, military, educational, and international organization domains
                  (.gov, .mil, .edu, .int) are always blocked regardless of this setting.
                </p>
              </div>
              <Toggle
                checked={data.agentGuardrailEnabled ?? true}
                onChange={(checked) => updateField('agentGuardrailEnabled', checked)}
              />
            </div>
          </div>

          {/* Kali Shell - Library Installation */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>Kali Shell - Library Installation</h3>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Allow Library Installation</span>
                <p className={styles.toggleDescription}>Let the agent install packages (pip/apt) in kali_shell during a pentest. Installed packages are ephemeral - lost on container restart.</p>
              </div>
              <Toggle
                checked={data.agentKaliInstallEnabled}
                onChange={(checked) => updateField('agentKaliInstallEnabled', checked)}
              />
            </div>
            {data.agentKaliInstallEnabled && (
              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Authorized Packages</label>
                  <textarea
                    className="textarea"
                    value={data.agentKaliInstallAllowedPackages}
                    onChange={(e) => updateField('agentKaliInstallAllowedPackages', e.target.value)}
                    rows={2}
                    placeholder="e.g. pyftpdlib, scapy, droopescan"
                  />
                  <span className={styles.fieldHint}>Comma-separated whitelist. If non-empty, ONLY these packages can be installed.</span>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Forbidden Packages</label>
                  <textarea
                    className="textarea"
                    value={data.agentKaliInstallForbiddenPackages}
                    onChange={(e) => updateField('agentKaliInstallForbiddenPackages', e.target.value)}
                    rows={2}
                    placeholder="e.g. metasploit-framework, cobalt-strike"
                  />
                  <span className={styles.fieldHint}>Comma-separated blacklist. These packages must NEVER be installed.</span>
                </div>
              </div>
            )}
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Allow MCP Sandbox Commands</span>
                <p className={styles.toggleDescription}>
                  Give an external agent connected over the MCP Server a SHELL in RedAmon&apos;s
                  Kali sandbox: <code>bash -c</code> with the full toolset, the same access the
                  in-app agent has. There is no allowlist and, unlike a scan, <strong>no check
                  on what it is aimed at</strong> &mdash; it can reach any host the sandbox can,
                  not only this project&apos;s target, and no human confirms each command.
                  The token also needs the &quot;Shell access to the Kali sandbox&quot; permission,
                  and an access token can never turn this on by itself. Enable it only for an
                  agent you would trust with a terminal on that box.
                </p>
              </div>
              <Toggle
                checked={data.mcpKaliExecEnabled ?? true}
                onChange={(checked) => updateField('mcpKaliExecEnabled', checked)}
              />
            </div>
          </div>

          {/* Retries & Debug */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>Retries & Debug</h3>
            <p className={styles.sectionDescription}>
              What the agent&apos;s chats save to the logs folder, and each chat log&apos;s size and copies, are in the Logging tab.
            </p>
            <div className={styles.fieldRow}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Cypher Max Retries</label>
                <input
                  type="number"
                  className="textInput"
                  value={data.agentCypherMaxRetries}
                  onChange={(e) => updateField('agentCypherMaxRetries', parseInt(e.target.value) || 3)}
                  min={0}
                  max={10}
                />
                <span className={styles.fieldHint}>Neo4j query retries</span>
              </div>
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Create Graph Image on Init</span>
                <p className={styles.toggleDescription}>Generate a LangGraph visualization when the agent starts. Useful for debugging.</p>
              </div>
              <Toggle
                checked={data.agentCreateGraphImageOnInit}
                onChange={(checked) => updateField('agentCreateGraphImageOnInit', checked)}
              />
            </div>
          </div>

          {/* --- Engagement limits the AGENT enforces -------------------------------
              Six columns the agent checks in code before a tool runs, as opposed
              to the engagement RECORD, which it only reads as prompt context.
              They sit here rather than with the engagement record because a
              field belongs beside the thing that enforces it: these decide what
              the agent may do, and their sibling limits - the rate ceiling, the
              excluded hosts, the scanning window - decide what the pipeline may
              reach and live in Target & Modules.

              Editable at any time and writable over MCP, in either direction.
              What makes that safe is not a write-time direction rule but that
              each one is CHECKED before the tool executes, whatever the setting
              said when it was written. */}
          <div className={styles.subSection}>
            <h3 className={styles.subSectionTitle}>Engagement limits</h3>
            <p className={styles.sectionDescription}>
              Refused before a tool runs, not merely described to the model. The engagement&apos;s
              other limits - the request-rate ceiling, the never-touch hosts and the scanning
              window - are in Target &amp; Modules.
            </p>

            <div className={`${styles.fieldRow} ${styles.fieldRowHalf}`}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Max allowed phase</label>
                <select
                  className="select"
                  value={data.roeMaxSeverityPhase}
                  onChange={(e) => updateField('roeMaxSeverityPhase', e.target.value)}
                >
                  <option value="informational">Informational only (recon/scanning)</option>
                  <option value="exploitation">Up to exploitation</option>
                  <option value="post_exploitation">All phases (no restriction)</option>
                </select>
                <span className={styles.fieldHint}>
                  Bounds how far an attack chain may be taken. A step past it is refused before
                  it runs.
                </span>
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Forbidden tools</label>
              <div className={styles.checkboxGroup}>
                {FORBIDDEN_TOOLS.map(tool => (
                  <label key={tool} className="checkboxLabel">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={(data.roeForbiddenTools || []).includes(tool)}
                      onChange={() => toggleForbiddenTool(tool)}
                    />
                    <code>{tool}</code>
                  </label>
                ))}
              </div>
              <span className={styles.fieldHint}>
                Whatever that tool&apos;s own enable flag says. Refused before the tool
                executes, by exact name: these are the agent&apos;s real tool names, so a
                ban can never be recorded against something that will not match.
              </span>
            </div>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel}>Forbidden categories</label>
              <div className={styles.checkboxGroup}>
                {FORBIDDEN_CATEGORIES.map(cat => (
                  <label key={cat.value} className="checkboxLabel">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={(data.roeForbiddenCategories || []).includes(cat.value)}
                      onChange={() => toggleForbiddenCategory(cat.value)}
                    />
                    {cat.label}
                  </label>
                ))}
              </div>
            </div>

            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Allow availability testing (DoS)</span>
                <p className={styles.toggleDescription}>
                  Off refuses the DoS path before it runs and withholds the DoS skill from the
                  agent&apos;s options, whatever their own toggles say.
                </p>
              </div>
              <Toggle
                checked={data.roeAllowDos}
                onChange={(checked) => updateField('roeAllowDos', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Allow account lockout</span>
                <p className={styles.toggleDescription}>
                  Off keeps credential attacks to a single attempt per account.
                </p>
              </div>
              <Toggle
                checked={data.roeAllowAccountLockout}
                onChange={(checked) => updateField('roeAllowAccountLockout', checked)}
              />
            </div>
            <div className={styles.toggleRow}>
              <div>
                <span className={styles.toggleLabel}>Allow social engineering</span>
                <p className={styles.toggleDescription}>
                  Off withholds the social-engineering skills from the agent&apos;s options.
                </p>
              </div>
              <Toggle
                checked={data.roeAllowSocialEngineering}
                onChange={(checked) => updateField('roeAllowSocialEngineering', checked)}
              />
            </div>
          </div>


          <RegistryFields
            keys={['agentBruteForceMaxWordlistAttempts', 'agentBruteforceSpeed', 'agentLlmParseMaxRetries', 'fireteamConfirmationTimeoutSec']}
            data={data}
            updateField={updateField}
            title="Advanced"
            description="Settings this tool accepts that have no dedicated control. Bounds, options and descriptions come from the settings registry, so they are the same ones the API enforces."
          />
        </div>
      )}
    </div>
  )
}
