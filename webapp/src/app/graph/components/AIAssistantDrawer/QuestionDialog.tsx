'use client'

import React from 'react'
import { HelpCircle } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CodeHighlighter } from './CodeHighlighter'
import type { QuestionRequestPayload } from '@/lib/websocket-types'
import styles from './AIAssistantDrawer.module.css'
import { useI18n } from '@/i18n/I18nProvider'

interface QuestionDialogProps {
  awaitingQuestion: boolean
  questionRequest: QuestionRequestPayload | null
  answerText: string
  selectedOptions: string[]
  isLoading: boolean
  /** False while the socket is down: an answer then could not reach the agent. */
  isConnected?: boolean
  setAnswerText: (v: string) => void
  setSelectedOptions: (v: string[]) => void
  handleAnswer: () => void
}

export function QuestionDialog({
  awaitingQuestion,
  questionRequest,
  answerText,
  selectedOptions,
  isLoading,
  isConnected = true,
  setAnswerText,
  setSelectedOptions,
  handleAnswer,
}: QuestionDialogProps) {
  const { t } = useI18n()
  if (!awaitingQuestion || !questionRequest) return null

  return (
    <div className={styles.questionDialog}>
      <div className={styles.questionHeader}>
        <HelpCircle size={16} />
        <span>{t('assistant.agentQuestion')}</span>
      </div>
      <div className={styles.questionContent}>
        <div className={styles.questionText}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code({ className, children, ...props }) {
                const match = /language-(\w+)/.exec(className || '')
                const language = match ? match[1] : ''
                const isInline = !className

                return !isInline && language ? (
                  <CodeHighlighter language={language} code={String(children).replace(/\n$/, '')} />
                ) : (
                  <code className={className} {...props}>
                    {children}
                  </code>
                )
              }
            }}
          >
            {questionRequest.question}
          </ReactMarkdown>
        </div>
        {questionRequest.context && (
          <div className={styles.questionContext}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {questionRequest.context}
            </ReactMarkdown>
          </div>
        )}

        {questionRequest.format === 'text' && (
          <textarea
            className={styles.answerInput}
            placeholder={questionRequest.default_value || t('assistant.typeAnswer')}
            value={answerText}
            onChange={(e) => setAnswerText(e.target.value)}
          />
        )}

        {questionRequest.format === 'single_choice' && questionRequest.options.length > 0 && (
          <div className={styles.optionsList}>
            {questionRequest.options.map((option, i) => (
              <label key={i} className={styles.optionRadio}>
                <input
                  type="radio"
                  name="question-option"
                  value={option}
                  checked={selectedOptions[0] === option}
                  onChange={() => setSelectedOptions([option])}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
        )}

        {questionRequest.format === 'multi_choice' && questionRequest.options.length > 0 && (
          <div className={styles.optionsList}>
            {questionRequest.options.map((option, i) => (
              <label key={i} className={styles.optionCheckbox}>
                <input
                  type="checkbox"
                  value={option}
                  checked={selectedOptions.includes(option)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedOptions([...selectedOptions, option])
                    } else {
                      setSelectedOptions(selectedOptions.filter(o => o !== option))
                    }
                  }}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
        )}
      </div>
      {!isConnected && (
        <p className={styles.decisionNotConnected} role="status">
          {t('assistant.notConnectedAnswer')}
        </p>
      )}
      <div className={styles.questionActions}>
        <button
          className={`${styles.answerButton} ${styles.answerButtonSubmit}`}
          onClick={handleAnswer}
          disabled={isLoading || !isConnected || (questionRequest.format === 'text' ? !answerText.trim() : selectedOptions.length === 0)}
        >
          {t('assistant.submitAnswer')}
        </button>
      </div>
    </div>
  )
}
