import type { MeasurementRecord } from './readings'
import { bodyState, latestReadingDay } from './signals'
import { getPlaybookAction, type PlaybookActionId } from './playbook-actions'
import type { StoredRecord } from '../types'

export const minimumHelpfulDays = 3

export type PlaybookRecommendation = {
  action: ReturnType<typeof getPlaybookAction>
  helpfulDays: number
  patternKey: string
  patternKind: 'activated' | 'calmer'
}

/** Suggests only user-chosen actions marked helpful on three distinct earlier days for this exact pattern. */
export function recommendPlaybookAction(readings: MeasurementRecord[], records: StoredRecord[]): PlaybookRecommendation | undefined {
  if (!readings.length) return undefined
  const state = bodyState(readings, records)
  if (!state?.patternKey || (state.kind !== 'activated' && state.kind !== 'calmer')) return undefined

  const today = latestReadingDay(readings)
  if (!today) return undefined
  const feedback = records.filter((record): record is Extract<StoredRecord, { kind: 'playbookFeedback' }> =>
    record.kind === 'playbookFeedback'
    && !record.isDemo
    && record.data.date < today
    && record.data.patternKey === state.patternKey
    && record.data.patternKind === state.kind,
  )

  const latestByDayAndAction = new Map<string, Extract<StoredRecord, { kind: 'playbookFeedback' }>>()
  for (const record of feedback) {
    const key = `${record.data.date}|${record.data.action}`
    const previous = latestByDayAndAction.get(key)
    if (!previous || record.createdAt > previous.createdAt || (record.createdAt === previous.createdAt && record.id > previous.id)) {
      latestByDayAndAction.set(key, record)
    }
  }

  const byAction = new Map<PlaybookActionId, { latestAt: string; latestDate: string; latestHelpfulness: string }>()
  for (const record of latestByDayAndAction.values()) {
    const stats = byAction.get(record.data.action) ?? { latestAt: '', latestDate: '', latestHelpfulness: '' }
    if (record.createdAt > stats.latestAt || (record.createdAt === stats.latestAt && record.data.date > stats.latestDate)) {
      stats.latestAt = record.createdAt
      stats.latestDate = record.data.date
      stats.latestHelpfulness = record.data.helpfulness
    }
    byAction.set(record.data.action, stats)
  }

  const helpfulDaysByAction = new Map<PlaybookActionId, number>()
  for (const record of latestByDayAndAction.values()) {
    if (record.data.helpfulness !== 'helpful') continue
    helpfulDaysByAction.set(record.data.action, (helpfulDaysByAction.get(record.data.action) ?? 0) + 1)
  }

  const best = [...byAction.entries()]
    .filter(([action, stats]) => helpfulDaysByAction.get(action)! >= minimumHelpfulDays && stats.latestHelpfulness === 'helpful')
    .sort((left, right) => helpfulDaysByAction.get(right[0])! - helpfulDaysByAction.get(left[0])! || right[1].latestAt.localeCompare(left[1].latestAt) || left[0].localeCompare(right[0]))[0]
  if (!best) return undefined
  return {
    action: getPlaybookAction(best[0]),
    helpfulDays: helpfulDaysByAction.get(best[0])!,
    patternKey: state.patternKey,
    patternKind: state.kind,
  }
}