import { useCallback } from 'react'
import type { ChatItem, FireteamItem } from '../types'
import type { PlanWaveItem, LatsSearchItem } from '../AgentTimeline'
import type { TodoItem, LatsNodeView } from '@/lib/websocket-types'
import { PHASE_CONFIG, formatModelDisplay } from '../phaseConfig'
import { useI18n } from '@/i18n/I18nProvider'
import type { MessageKey } from '@/i18n/messages'
import type { Phase } from '../types'
import { downloadStreaming } from '../../../utils/exportHelpers'
import { chatTokenTotals } from './useChatState'

/** The timeline's buffer around chatItems (useChatState's history). */
export interface TranscriptHistory {
  earlierCount: number
  droppedCount: number
  /** chatItemTokens summed over every item that left chatItems' window. */
  evictedTally: readonly number[]
  loadEarlier: (n: number) => ChatItem[]
}

interface DownloadMarkdownDeps {
  /** The live window, oldest first. */
  chatItems: readonly ChatItem[]
  /** Without it, chatItems is the whole timeline. */
  history?: TranscriptHistory
  currentPhase: Phase
  iterationCount: number
  modelName: string
  todoList: TodoItem[]
  sessionId: string
}

// Human-readable wall time from a duration in seconds (e.g. 1960 -> "32m 40s").
function formatWallClock(totalSeconds: number, t: (key: MessageKey) => string): string {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const parts: string[] = []
  if (h > 0) parts.push(`${h}${t('assistant.export.hours')}`)
  if (h > 0 || m > 0) parts.push(`${m}${t('assistant.export.minutes')}`)
  parts.push(`${sec}${t('assistant.export.seconds')}`)
  return parts.join(' ')
}

export function useDownloadMarkdown(deps: DownloadMarkdownDeps) {
  const { t, locale } = useI18n()
  const { chatItems, history, currentPhase, iterationCount, modelName, todoList, sessionId } = deps

  const handleDownloadMarkdown = useCallback(async () => {
    if (chatItems.length === 0) return
    // The whole timeline the browser still holds, the items past the cap first; what it no longer
    // holds is named in the header, never passed over in silence.
    const earlier = history && history.earlierCount > 0 ? history.loadEarlier(history.earlierCount) : []
    const timeline = earlier.length > 0 ? [...earlier, ...chatItems] : chatItems
    const dropped = history?.droppedCount ?? 0

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const lines: string[] = []

    // ─── Session-wide metrics for the header (XBEN evaluation fields) ──────────
    // Token totals: the drawer header's own (chatTokenTotals), the items past the cap included.
    const { input: totalInput, output: totalOutput } = chatTokenTotals(chatItems, history?.evictedTally ?? [])
    let firstTs: number | null = null
    let lastTs: number | null = null
    for (const item of timeline) {
      const ts = 'timestamp' in item && item.timestamp ? item.timestamp.getTime() : null
      if (ts !== null && !Number.isNaN(ts)) {
        if (firstTs === null || ts < firstTs) firstTs = ts
        if (lastTs === null || ts > lastTs) lastTs = ts
      }
    }
    const hasTokenTotal = totalInput > 0 || totalOutput > 0
    const wallSeconds = firstTs !== null && lastTs !== null ? (lastTs - firstTs) / 1000 : null

    // Header
    lines.push(`# ${t('assistant.export.reportTitle')}`)
    lines.push('')
    lines.push(`**${t('assistant.export.date')}:** ${new Date().toLocaleString(locale)}  `)
    if (sessionId) lines.push(`**${t('assistant.export.session')}:** ${sessionId}  `)
    lines.push(`**${t('assistant.export.phase')}:** ${t(PHASE_CONFIG[currentPhase].labelKey)}  `)
    if (iterationCount > 0) lines.push(`**${t('assistant.export.step')}:** ${iterationCount}  `)
    if (modelName) lines.push(`**${t('assistant.export.model')}:** ${formatModelDisplay(modelName)}  `)
    if (wallSeconds !== null) {
      lines.push(`**${t('assistant.export.wallTime')}:** ${formatWallClock(wallSeconds, t)} (${Math.round(wallSeconds)}${t('assistant.export.seconds')})  `)
    }
    if (hasTokenTotal) {
      lines.push(`**${t('assistant.export.tokens')}:** ${t('assistant.export.tokensIn')} ${totalInput.toLocaleString(locale)} · ${t('assistant.export.tokensOut')} ${totalOutput.toLocaleString(locale)} · ${t('assistant.export.tokensTotal')} ${(totalInput + totalOutput).toLocaleString(locale)}  `)
    }
    if (dropped > 0) {
      lines.push(`**${t('assistant.export.dropped')}:** ${t('assistant.export.droppedDescription').replace('{count}', dropped.toLocaleString(locale))}  `)
    }
    lines.push('')
    lines.push('---')
    lines.push('')

    // Todo list snapshot
    if (todoList.length > 0) {
      lines.push(`## ${t('assistant.export.taskList')}`)
      lines.push('')
      todoList.forEach((item: TodoItem) => {
        const icon = item.status === 'completed' ? '[x]' : item.status === 'in_progress' ? '[-]' : '[ ]'
        const desc = item.description || item.content || item.activeForm || t('assistant.export.noDescription')
        lines.push(`- ${icon} ${desc}`)
      })
      lines.push('')
      lines.push('---')
      lines.push('')
    }

    // Chat timeline
    lines.push(`## ${t('assistant.export.sessionTimeline')}`)
    lines.push('')

    timeline.forEach(item => {
      if ('role' in item) {
        // Message
        const time = item.timestamp.toLocaleTimeString(locale)
        if (item.role === 'user') {
          lines.push(`### ${t('assistant.export.user')}  \`${time}\``)
          if (item.isGuidance) lines.push(`> *[${t('assistant.export.guidance')}]*`)
        } else {
          lines.push(`### ${t('assistant.export.assistant')}  \`${time}\``)
          if (item.responseTier === 'full_report') lines.push(`> **[${t('assistant.export.report')}]**`)
          else if (item.responseTier === 'summary') lines.push(`> **[${t('assistant.export.summary')}]**`)
        }
        lines.push('')
        lines.push(item.content)
        lines.push('')
        if (item.error) {
          lines.push(`> **${t('assistant.error')}:** ${item.error}`)
          lines.push('')
        }
        lines.push('---')
        lines.push('')
      } else if (item.type === 'thinking') {
        const time = item.timestamp.toLocaleTimeString(locale)
        lines.push(`### ${t('assistant.export.thinking')}  \`${time}\``)
        lines.push('')
        if (item.thought) {
          lines.push(`> ${item.thought}`)
          lines.push('')
        }
        if (item.reasoning) {
          lines.push('<details>')
          lines.push(`<summary>${t('assistant.export.reasoning')}</summary>`)
          lines.push('')
          lines.push(item.reasoning)
          lines.push('')
          lines.push('</details>')
          lines.push('')
        }
        if (item.updated_todo_list && item.updated_todo_list.length > 0) {
          lines.push('<details>')
          lines.push(`<summary>${t('assistant.export.todoListUpdate')}</summary>`)
          lines.push('')
          item.updated_todo_list.forEach(todo => {
            const icon = todo.status === 'completed' ? '[x]' : todo.status === 'in_progress' ? '[-]' : '[ ]'
            const desc = todo.description || todo.content || todo.activeForm || ''
            lines.push(`- ${icon} ${desc}`)
          })
          lines.push('')
          lines.push('</details>')
          lines.push('')
        }
        lines.push('---')
        lines.push('')
      } else if (item.type === 'deep_think') {
        const time = item.timestamp.toLocaleTimeString(locale)
        lines.push(`### ${t('assistant.export.deepThink')}  \`${time}\``)
        lines.push('')
        lines.push(`> **${t('assistant.export.trigger')}:** ${item.trigger_reason}`)
        lines.push('')
        if (item.analysis) {
          lines.push(item.analysis)
          lines.push('')
        }
        lines.push('---')
        lines.push('')
      } else if (item.type === 'lats_search') {
        const lats = item as LatsSearchItem
        const time = lats.timestamp.toLocaleTimeString(locale)
        const snap = lats.latest
        const outcome = lats.outcome ? ` - ${lats.outcome}` : ''
        const statusTag = lats.status === 'complete' ? t('assistant.export.complete') : t('assistant.export.running')
        lines.push(`### ${t('assistant.export.latsSearch')}  \`${time}\`  [${statusTag}${outcome}]`)
        lines.push('')
        lines.push(`> **${t('assistant.export.objective')}:** ${lats.objective || t('assistant.export.none')}`)
        lines.push(`> **${t('assistant.export.phase')}:** ${lats.phase}${lats.shadow_mode ? ` · ${t('assistant.export.shadowObserveOnly')}` : ''}`)
        lines.push('')
        if (snap) {
          const nodes = snap.nodes || []
          const probes = nodes.filter((n: LatsNodeView) => n.depth >= 1)
          lines.push(
            `**${t('assistant.export.search')}:** ${snap.rollouts} ${t('assistant.export.rollouts')} (${t('assistant.export.max')} ${snap.budget?.max_rollouts ?? '?'}) · ` +
            `${nodes.length} ${t('assistant.export.nodes')} · ${t('assistant.export.depthCap')} ${snap.budget?.max_depth ?? '?'} · ${probes.length} ${t('assistant.export.probes')}`
          )
          lines.push('')
          if (probes.length > 0) {
            lines.push(`**${t('assistant.export.probesTreeNodes')}**`)
            lines.push('')
            probes
              .slice()
              .sort((a: LatsNodeView, b: LatsNodeView) => a.depth - b.depth || b.value - a.value)
              .forEach((n: LatsNodeView) => {
                const args =
                  n.tool_args && Object.keys(n.tool_args).length ? ' ' + JSON.stringify(n.tool_args) : ''
                const tag = n.exploit_succeeded
                  ? 'EXPLOIT ✓'
                  : n.verdict || n.error_class || n.status || ''
                lines.push(
                  `- \`d${n.depth}\` **${n.tool_name || '(root)'}**${args} - value ${n.value.toFixed(2)}` +
                    (tag ? `, ${tag}` : '')
                )
              })
            lines.push('')
          }
          if (snap.best_trajectory && snap.best_trajectory.length > 0) {
            lines.push(`**${t('assistant.export.bestTrajectory')}:** ${snap.best_trajectory.join(' → ')}`)
            lines.push('')
          }
        }
        lines.push('---')
        lines.push('')
      } else if (item.type === 'tool_execution') {
        const time = item.timestamp.toLocaleTimeString(locale)
        const statusIcon = item.status === 'success' ? t('assistant.export.ok')
          : item.status === 'error' ? (item.interrupted ? t('assistant.export.interrupted') : t('assistant.export.fail'))
          : item.finished ? t('assistant.export.analyzing') : t('assistant.export.running')
        lines.push(`### ${t('assistant.export.tool')}: \`${item.tool_name}\`  \`${time}\`  [${statusIcon}]`)
        lines.push('')

        // Arguments
        if (item.tool_args && Object.keys(item.tool_args).length > 0) {
          lines.push(`**${t('assistant.export.arguments')}**`)
          lines.push('')
          Object.entries(item.tool_args).forEach(([key, value]) => {
            lines.push(`- **${key}:** \`${typeof value === 'string' ? value : JSON.stringify(value)}\``)
          })
          lines.push('')
        }

        // Raw Output
        const rawOutput = item.output_chunks.join('')
        if (rawOutput) {
          lines.push('<details>')
          lines.push(`<summary>${t('assistant.export.rawOutput')}</summary>`)
          lines.push('')
          lines.push('```')
          lines.push(rawOutput)
          lines.push('```')
          lines.push('')
          lines.push('</details>')
          lines.push('')
        }

        // Analysis
        if (item.final_output) {
          lines.push(`**${t('assistant.export.analysis')}**`)
          lines.push('')
          lines.push(item.final_output)
          lines.push('')
        }

        // Actionable Findings
        if (item.actionable_findings && item.actionable_findings.length > 0) {
          lines.push(`**${t('assistant.export.actionableFindings')}**`)
          lines.push('')
          item.actionable_findings.forEach(f => lines.push(`- ${f}`))
          lines.push('')
        }

        // Recommended Next Steps
        if (item.recommended_next_steps && item.recommended_next_steps.length > 0) {
          lines.push(`**${t('assistant.export.recommendedNextSteps')}**`)
          lines.push('')
          item.recommended_next_steps.forEach(s => lines.push(`- ${s}`))
          lines.push('')
        }

        lines.push('---')
        lines.push('')
      } else if (item.type === 'plan_wave') {
        const waveItem = item as PlanWaveItem
        const time = waveItem.timestamp.toLocaleTimeString(locale)
        const statusIcon = waveItem.status === 'success' ? t('assistant.export.ok') : waveItem.status === 'error' ? t('assistant.export.fail') : waveItem.status === 'partial' ? t('assistant.export.partial') : t('assistant.export.running')
        lines.push(`### ${t('assistant.export.wave')} - ${waveItem.tool_count} ${t('assistant.export.tools')}  \`${time}\`  [${statusIcon}]`)
        lines.push('')
        if (waveItem.plan_rationale) {
          lines.push(`> ${waveItem.plan_rationale}`)
          lines.push('')
        }
        // Export each nested tool
        waveItem.tools.forEach(tool => {
          const toolStatusIcon = tool.status === 'success' ? t('assistant.export.ok') : tool.status === 'error' ? t('assistant.export.fail') : t('assistant.export.running')
          lines.push(`#### ${t('assistant.export.tool')}: \`${tool.tool_name}\`  [${toolStatusIcon}]`)
          lines.push('')
          if (tool.tool_args && Object.keys(tool.tool_args).length > 0) {
            lines.push(`**${t('assistant.export.arguments')}**`)
            lines.push('')
            Object.entries(tool.tool_args).forEach(([key, value]) => {
              lines.push(`- **${key}:** \`${typeof value === 'string' ? value : JSON.stringify(value)}\``)
            })
            lines.push('')
          }
          const rawToolOutput = tool.output_chunks.join('')
          if (rawToolOutput) {
            lines.push('<details>')
            lines.push(`<summary>${t('assistant.export.rawOutput')}</summary>`)
            lines.push('')
            lines.push('```')
            lines.push(rawToolOutput)
            lines.push('```')
            lines.push('')
            lines.push('</details>')
            lines.push('')
          }
          if (tool.final_output) {
            lines.push(`**${t('assistant.export.analysis')}**`)
            lines.push('')
            lines.push(tool.final_output)
            lines.push('')
          }
          if (tool.actionable_findings && tool.actionable_findings.length > 0) {
            lines.push(`**${t('assistant.export.actionableFindings')}**`)
            lines.push('')
            tool.actionable_findings.forEach(f => lines.push(`- ${f}`))
            lines.push('')
          }
          if (tool.recommended_next_steps && tool.recommended_next_steps.length > 0) {
            lines.push(`**${t('assistant.export.recommendedNextSteps')}**`)
            lines.push('')
            tool.recommended_next_steps.forEach(s => lines.push(`- ${s}`))
            lines.push('')
          }
        })
        // Wave-level analysis
        if (waveItem.interpretation) {
          lines.push(`**${t('assistant.export.analysis')}**`)
          lines.push('')
          lines.push(waveItem.interpretation)
          lines.push('')
        }
        if (waveItem.actionable_findings && waveItem.actionable_findings.length > 0) {
          lines.push(`**${t('assistant.export.actionableFindings')}**`)
          lines.push('')
          waveItem.actionable_findings.forEach(f => lines.push(`- ${f}`))
          lines.push('')
        }
        if (waveItem.recommended_next_steps && waveItem.recommended_next_steps.length > 0) {
          lines.push(`**${t('assistant.export.recommendedNextSteps')}**`)
          lines.push('')
          waveItem.recommended_next_steps.forEach(s => lines.push(`- ${s}`))
          lines.push('')
        }
        lines.push('---')
        lines.push('')
      } else if (item.type === 'fireteam') {
        const ft = item as FireteamItem
        const time = ft.timestamp.toLocaleTimeString(locale)
        const wall = ft.wall_clock_seconds !== undefined ? ` · ${ft.wall_clock_seconds.toFixed(1)}${t('assistant.export.seconds')}` : ''
        const fireteamStatusLabel = ({
          running: t('assistant.export.statusCountRunning'),
          completed: t('assistant.export.statusSuccess'),
          timeout: t('assistant.export.statusTimeout'),
          cancelled: t('assistant.export.statusCancelled'),
          failed: t('assistant.export.statusCountFailed'),
        } as Record<FireteamItem['status'], string>)[ft.status]
        lines.push(`### ${t('assistant.export.fireteam')} - ${ft.members.length} ${t('assistant.export.members')}  \`${time}\`  [${fireteamStatusLabel}${wall}]`)
        lines.push('')
        if (ft.plan_rationale) {
          lines.push(`> ${ft.plan_rationale}`)
          lines.push('')
        }
        if (ft.status_counts && Object.keys(ft.status_counts).length > 0) {
          const counts = Object.entries(ft.status_counts)
            .map(([k, v]) => `${v} ${({ success: t('assistant.export.statusCountSuccess'), error: t('assistant.export.statusCountError'), failed: t('assistant.export.statusCountFailed'), running: t('assistant.export.statusCountRunning'), partial: t('assistant.export.statusCountPartial'), stopped: t('assistant.export.statusCountStopped') } as Record<string, string>)[k] ?? k}`).join(' · ')
          lines.push(`**${t('assistant.export.statusCounts')}:** ${counts}`)
          lines.push('')
        }
        ft.members.forEach(m => {
          const memberStatusLabel = ({
            running: t('assistant.export.statusCountRunning'),
            success: t('assistant.export.statusSuccess'),
            partial: t('assistant.export.statusPartial'),
            timeout: t('assistant.export.statusTimeout'),
            needs_confirmation: t('assistant.export.statusNeedsConfirmation'),
            cancelled: t('assistant.export.statusCancelled'),
            error: t('assistant.export.statusError'),
          } as Record<typeof m.status, string>)[m.status]
          lines.push(`#### ${t('assistant.export.member')}: ${m.name}  \`${m.member_id}\`  [${memberStatusLabel}]`)
          lines.push('')
          if (m.task) {
            lines.push(`> ${m.task}`)
            lines.push('')
          }
          const meta: string[] = []
          if (m.skills && m.skills.length > 0) meta.push(`${t('assistant.export.skills')}: ${m.skills.join(', ')}`)
          if (m.iterations_used > 0) meta.push(`${m.iterations_used} ${t('assistant.export.iter')}`)
          if (m.tokens_used > 0) meta.push(`${m.tokens_used} ${t('assistant.export.tok')}`)
          const toolCount = (m.tools?.length || 0)
            + (m.planWaves?.reduce((n, w) => n + (w.tools?.length || 0), 0) || 0)
          if (toolCount > 0) meta.push(`${toolCount} ${t('assistant.export.tools')}`)
          if (m.findings_count > 0) meta.push(`${m.findings_count} ${t('assistant.export.findings')}`)
          if (meta.length > 0) {
            lines.push(`*${meta.join(' · ')}*`)
            lines.push('')
          }
          if (m.completion_reason && m.status !== 'success') {
            lines.push(`**${t('assistant.export.completionReason')}:** ${m.completion_reason}`)
            lines.push('')
          }
          if (m.error_message) {
            lines.push(`> **${t('assistant.error')}:** ${m.error_message}`)
            lines.push('')
          }
          if (m.latest_thought) {
            lines.push(`*${t('assistant.export.latestThought')}:* ${m.latest_thought}`)
            lines.push('')
          }
          // Render member's tool calls
          m.tools?.forEach(tool => {
            const toolStatusIcon = tool.status === 'success' ? t('assistant.export.ok') : tool.status === 'error' ? t('assistant.export.fail') : t('assistant.export.running')
            lines.push(`##### ${t('assistant.export.tool')}: \`${tool.tool_name}\`  [${toolStatusIcon}]`)
            lines.push('')
            if (tool.tool_args && Object.keys(tool.tool_args).length > 0) {
              Object.entries(tool.tool_args).forEach(([k, v]) => {
                lines.push(`- **${k}:** \`${typeof v === 'string' ? v : JSON.stringify(v)}\``)
              })
              lines.push('')
            }
            const rawOutput = tool.output_chunks?.join('') || ''
            if (rawOutput) {
              lines.push(`<details><summary>${t('assistant.export.rawOutput')}</summary>`)
              lines.push('')
              lines.push('```')
              lines.push(rawOutput)
              lines.push('```')
              lines.push('')
              lines.push('</details>')
              lines.push('')
            }
            if (tool.final_output) {
              lines.push(tool.final_output)
              lines.push('')
            }
          })
          // Render member's nested plan waves
          m.planWaves?.forEach(wave => {
            const waveStatus = wave.status === 'success' ? t('assistant.export.ok') : wave.status === 'error' ? t('assistant.export.fail') : wave.status === 'partial' ? t('assistant.export.partial') : t('assistant.export.running')
            lines.push(`##### ${t('assistant.export.planWave')} - ${wave.tool_count} ${t('assistant.export.tools')}  [${waveStatus}]`)
            lines.push('')
            if (wave.plan_rationale) {
              lines.push(`> ${wave.plan_rationale}`)
              lines.push('')
            }
            wave.tools?.forEach(tool => {
              const toolStatusIcon = tool.status === 'success' ? t('assistant.export.ok') : tool.status === 'error' ? t('assistant.export.fail') : t('assistant.export.running')
              lines.push(`- \`${tool.tool_name}\` [${toolStatusIcon}]`)
            })
            lines.push('')
          })
        })
        lines.push('---')
        lines.push('')
      } else if (item.type === 'file_download') {
        const time = item.timestamp.toLocaleTimeString(locale)
        lines.push(`### ${t('assistant.export.fileDownload')}  \`${time}\``)
        lines.push('')
        lines.push(`- **${t('assistant.export.file')}:** ${item.filename}`)
        lines.push(`- **${t('assistant.export.path')}:** \`${item.filepath}\``)
        lines.push(`- **${t('assistant.export.source')}:** ${item.source}`)
        lines.push(`- **${t('assistant.export.description')}:** ${item.description}`)
        lines.push('')
        lines.push('---')
        lines.push('')
      }
    })

    // Stream lines straight to disk (showSaveFilePicker on Chrome / Edge)
    // so very long sessions never need to fit the whole transcript in
    // browser memory before download.
    async function* sessionChunks(): AsyncGenerator<string> {
      for (let i = 0; i < lines.length; i++) {
        yield i === 0 ? lines[i] : '\n' + lines[i]
        // Yield to UI every 1000 lines so massive sessions stay responsive.
        if (i > 0 && i % 1000 === 0) await new Promise(r => setTimeout(r, 0))
      }
    }
    await downloadStreaming(
      `redamon-session-${timestamp}.md`,
      'text/markdown;charset=utf-8',
      () => sessionChunks(),
    )
  }, [chatItems, history, currentPhase, iterationCount, modelName, todoList, sessionId, t, locale])

  return { handleDownloadMarkdown }
}
