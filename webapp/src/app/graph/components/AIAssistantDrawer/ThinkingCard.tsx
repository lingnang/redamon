/**
 * Thinking Card Component
 *
 * Displays agent's thought process, reasoning, and action decisions.
 */

'use client'

import { useState } from 'react'
import { Brain, ChevronDown, ChevronRight, Copy, Check } from 'lucide-react'
import styles from './ThinkingCard.module.css'
import { useI18n } from '@/i18n/I18nProvider'
import { TodoListWidget } from './TodoListWidget'
import { formatTokenCount } from '@/lib/formatTokens'
import { copyText } from '@/lib/copyText'
import type { ThinkingItem } from './AgentTimeline'
import { answeredViaLine } from './hooks/loopStatus'

interface ThinkingCardProps {
  item: ThinkingItem
  isExpanded: boolean
  onToggleExpand: () => void
}

export function ThinkingCard({ item, isExpanded, onToggleExpand }: ThinkingCardProps) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const inTok = item.input_tokens ?? 0
  const outTok = item.output_tokens ?? 0
  const hasTokens = inTok > 0 || outTok > 0
  const answeredVia = answeredViaLine(item.answeredBy, t)

  const handleCopy = async () => {
    try {
      const data = {
        thought: item.thought,
        reasoning: item.reasoning,
        action: item.action,
        tool_name: item.tool_name,
        tool_args: item.tool_args,
      }
      await copyText(JSON.stringify(data, null, 2))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Silent fail
    }
  }

  return (
    <div className={styles.card}>
      <div className={styles.cardHeaderWrapper} onClick={onToggleExpand}>
        <div className={styles.cardHeaderTop}>
          <div className={styles.cardIcon}>
            <Brain size={14} className={styles.thinkingIcon} />
          </div>
          <div className={styles.headerInfo}>
            <span className={styles.titleText}>{t('assistant.thinking')}</span>
            {item.action && item.action !== 'thinking' && (
              <span className={styles.actionBadge}>{item.action}</span>
            )}
            {hasTokens && (
              <span className={styles.tokenMeta} title={t('assistant.llmUsageForStep')}>
                {t('assistant.inputTokens').replace('{count}', formatTokenCount(inTok))} · {t('assistant.outputTokens').replace('{count}', formatTokenCount(outTok))}
              </span>
            )}
          </div>
          <div className={styles.cardActions}>
            <button
              className={styles.copyButton}
              onClick={(e) => {
                e.stopPropagation()
                handleCopy()
              }}
              title={t('assistant.copyJson')}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
            </button>
            <button className={styles.expandButton}>
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          </div>
        </div>
        {!isExpanded && (
          <div className={styles.compactPreview}>
            {item.thought && item.thought.trim() && (
              <p className={styles.previewText}>{item.thought}</p>
            )}
            {item.reasoning && item.reasoning.trim() && (
              <p className={styles.previewReasoning}>→ {item.reasoning}</p>
            )}
          </div>
        )}
      </div>

      {isExpanded && (
        <div className={styles.cardContent}>
          {answeredVia && (
            <p className={styles.previewReasoning}>{answeredVia}</p>
          )}
          {/* Thought */}
          {item.thought && item.thought.trim() && (
            <div className={styles.section}>
              <div className={styles.sectionLabel}>{t('assistant.thought')}</div>
              <div className={styles.sectionContent}>
                <p className={styles.text}>{item.thought}</p>
              </div>
            </div>
          )}

          {/* Reasoning */}
          {item.reasoning && item.reasoning.trim() && (
            <div className={styles.section}>
              <div className={styles.sectionLabel}>{t('assistant.reasoning')}</div>
              <div className={styles.sectionContent}>
                <p className={styles.text}>{item.reasoning}</p>
              </div>
            </div>
          )}

          {/* Action (skip redundant "thinking" label) */}
          {item.action && item.action !== 'thinking' && (
            <div className={styles.section}>
              <div className={styles.sectionLabel}>{t('assistant.action')}</div>
              <div className={styles.sectionContent}>
                <span className={styles.badge}>{item.action}</span>
                {item.tool_name && (
                  <>
                    <span className={styles.separator}>→</span>
                    <span className={styles.toolName}>{item.tool_name}</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Todo List */}
          {item.updated_todo_list && item.updated_todo_list.length > 0 && (
            <div className={styles.section}>
              <div className={styles.sectionLabel}>{t('assistant.tasks')}</div>
              <div className={styles.sectionContent}>
                <TodoListWidget items={item.updated_todo_list} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
