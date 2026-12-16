'use client'

import { Waypoints } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import { Tooltip } from '@/components/ui'
import { SECTION_NODE_MAP, SECTION_INPUT_MAP, SECTION_ENRICH_MAP } from './nodeMapping'
import { INPUT_LOGIC_TOOLTIPS } from './WorkflowView/inputLogicTooltips'
import { INPUT_LOGIC_TOOLTIPS_ZH } from './WorkflowView/inputLogicTooltips.zh'
import styles from './ProjectForm.module.css'

interface NodeInfoTooltipProps {
  section: string
}

export function NodeInfoTooltip({ section }: NodeInfoTooltipProps) {
  const { t, locale } = useI18n()
  const inputNodes = SECTION_INPUT_MAP[section] ?? []
  const outputNodes = SECTION_NODE_MAP[section] ?? []
  const enrichNodes = SECTION_ENRICH_MAP[section] ?? []
  const inputLogic = locale === 'zh-CN'
    ? INPUT_LOGIC_TOOLTIPS_ZH[section] ?? INPUT_LOGIC_TOOLTIPS[section]
    : INPUT_LOGIC_TOOLTIPS[section]

  if (!inputNodes.length && !outputNodes.length && !enrichNodes.length && !inputLogic) return null

  const content = (
    <div className={styles.nodeInfoContent}>
      {inputNodes.length > 0 && (
        <>
          <span className={styles.nodeInfoLabel} >{t('projects.nodeInfo.consumes')}</span>
          <div className={styles.nodeInfoPills}>
            {inputNodes.map(node => (
              <span key={node} className={styles.nodeInfoPillInput}>{node}</span>
            ))}
          </div>
        </>
      )}
      {outputNodes.length > 0 && (
        <>
          <span className={styles.nodeInfoLabel} >{t('projects.nodeInfo.produces')}</span>
          <div className={styles.nodeInfoPills}>
            {outputNodes.map(node => (
              <span key={node} className={styles.nodeInfoPill}>{node}</span>
            ))}
          </div>
        </>
      )}
      {enrichNodes.length > 0 && (
        <>
          <span className={styles.nodeInfoLabel} >{t('projects.nodeInfo.enriches')}</span>
          <div className={styles.nodeInfoPills}>
            {enrichNodes.map(node => (
              <span key={node} className={styles.nodeInfoPillEnrich}>{node}</span>
            ))}
          </div>
        </>
      )}
      {inputLogic && (
        <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          {inputLogic}
        </div>
      )}
    </div>
  )

  return (
    <Tooltip content={content} position="bottom" delay={150} maxWidth={inputLogic ? 900 : undefined}>
      <Waypoints size={17} className={styles.nodeInfoIcon} />
    </Tooltip>
  )
}
