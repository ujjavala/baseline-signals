import { orderedPeriods, phaseAtDate } from './cycle'
import { generateSignalContextInsights } from './signal-context'
import { bodyState, feltBefore, latestReadingDay, localDay } from './signals'
import type { MeasurementRecord } from './readings'
import { playbookActionIds, type PlaybookActionId } from './playbook-actions'
import type { StoredRecord } from '../types'
import type { WellbeingSuggestionRequest } from './inference-contract'

const coreSignals = ['pulse', 'hrv', 'breathing'] as const
const coreSignalLabels = new Set(['Pulse', 'HRV', 'Breathing rate'])
type CoreSignal = typeof coreSignals[number]

function phaseSignalComparisons(records: StoredRecord[]): WellbeingSuggestionRequest['phaseSignalComparisons'] {
  const personal = records.filter((record) => !record.isDemo)
  const periods = orderedPeriods(personal)
  const valuesByDay = new Map<string, number[]>()

  for (const record of personal) {
    if (record.kind !== 'measurement' || record.data.source !== 'presage-smartspectra' || record.data.stable !== true || record.data.metric === 'eda') continue
    const date = localDay(record.data.measuredAt)
    const phase = phaseAtDate(date, periods)
    if (!phase) continue
    const key = `${record.data.metric}|${phase}|${date}`
    valuesByDay.set(key, [...(valuesByDay.get(key) ?? []), record.data.value])
  }

  const meansByMetricAndPhase = new Map<CoreSignal, Map<string, number[]>>()
  for (const metric of coreSignals) meansByMetricAndPhase.set(metric, new Map())
  for (const [key, values] of valuesByDay) {
    const [metric, phase] = key.split('|') as [CoreSignal, string]
    const means = meansByMetricAndPhase.get(metric)!.get(phase) ?? []
    means.push(values.reduce((sum, value) => sum + value, 0) / values.length)
    meansByMetricAndPhase.get(metric)!.set(phase, means)
  }

  const comparisons: WellbeingSuggestionRequest['phaseSignalComparisons'] = []
  for (const metric of coreSignals) {
    const eligible = [...meansByMetricAndPhase.get(metric)!]
      .filter(([, values]) => values.length >= 3)
      .map(([phase, values]) => ({ phase, days: values.length, mean: values.reduce((sum, value) => sum + value, 0) / values.length }))
      .sort((left, right) => left.mean - right.mean)
    if (eligible.length < 2) continue
    const lower = eligible[0]
    const higher = eligible.at(-1)!
    if (lower.phase === higher.phase) continue
    comparisons.push({
      signal: metric,
      lowerSignalPhase: lower.phase as NonNullable<WellbeingSuggestionRequest['estimatedPhase']>,
      higherSignalPhase: higher.phase as NonNullable<WellbeingSuggestionRequest['estimatedPhase']>,
      lowerPhaseDays: lower.days,
      higherPhaseDays: higher.days,
    })
  }
  return comparisons
}

function priorActionFeedback(records: StoredRecord[], patternKey: string, patternKind: 'activated' | 'calmer', today: string): WellbeingSuggestionRequest['priorActionFeedback'] {
  const feedback = records.filter((record): record is Extract<StoredRecord, { kind: 'playbookFeedback' }> =>
    record.kind === 'playbookFeedback'
    && !record.isDemo
    && record.data.date < today
    && record.data.patternKey === patternKey
    && record.data.patternKind === patternKind,
  )
  const latestByDayAndAction = new Map<string, Extract<StoredRecord, { kind: 'playbookFeedback' }>>()
  for (const record of feedback) {
    const key = `${record.data.date}|${record.data.action}`
    const previous = latestByDayAndAction.get(key)
    if (!previous || record.createdAt > previous.createdAt || (record.createdAt === previous.createdAt && record.id > previous.id)) {
      latestByDayAndAction.set(key, record)
    }
  }

  const counts = new Map<PlaybookActionId, { helpfulDays: number; notHelpfulDays: number; unsureDays: number }>()
  for (const action of playbookActionIds) counts.set(action, { helpfulDays: 0, notHelpfulDays: 0, unsureDays: 0 })
  for (const record of latestByDayAndAction.values()) {
    const actionCounts = counts.get(record.data.action)!
    if (record.data.helpfulness === 'helpful') actionCounts.helpfulDays += 1
    else if (record.data.helpfulness === 'not-helpful') actionCounts.notHelpfulDays += 1
    else actionCounts.unsureDays += 1
  }
  return [...counts].flatMap(([actionId, actionCounts]) => Object.values(actionCounts).some((count) => count > 0) ? [{ actionId, ...actionCounts }] : [])
}

/** Builds a minimal, aggregate-only request for an optional, user-triggered wellbeing idea. */
export function buildWellbeingSuggestionRequest(readings: MeasurementRecord[], records: StoredRecord[]): WellbeingSuggestionRequest | undefined {
  const state = bodyState(readings, records)
  const today = latestReadingDay(readings)
  if (!state?.patternKey || (state.kind !== 'activated' && state.kind !== 'calmer') || !today) return undefined

  const patternSignals = state.patternKey.split('|').slice(1)
    .filter((part) => !part.endsWith(':0'))
    .map((part) => part.split(':')[0] as CoreSignal)
  const allowedContexts = new Set(['energy', 'mood', 'sleep duration', 'stress', 'activity minutes', 'symptom intensity'])
  const correlations: WellbeingSuggestionRequest['correlations'] = generateSignalContextInsights(records)
    .filter((insight) => coreSignalLabels.has(insight.metric)
      && allowedContexts.has(insight.context)
      && insight.correlation !== undefined
      && insight.confidenceInterval !== undefined)
    .map((insight) => ({
      signal: insight.metric as 'Pulse' | 'HRV' | 'Breathing rate',
      context: insight.context as 'energy' | 'mood' | 'sleep duration' | 'stress' | 'activity minutes' | 'symptom intensity',
      pearsonR: Number(insight.correlation!.toFixed(2)),
      nominal95PercentInterval: [Number(insight.confidenceInterval!.lower.toFixed(2)), Number(insight.confidenceInterval!.upper.toFixed(2))],
      pairedDays: insight.sampleSize,
    }))
  const comparisons = phaseSignalComparisons(records)
  const previousContext = feltBefore(readings, records)
  const sameStateContext = previousContext ? {
    days: previousContext.days,
    averageMood: Number(previousContext.mood.toFixed(1)),
    averageEnergy: Number(previousContext.energy.toFixed(1)),
    ...(previousContext.stress === undefined ? {} : { averageStress: Number(previousContext.stress.toFixed(1)) }),
  } : undefined
  const priorFeedback = priorActionFeedback(records, state.patternKey, state.kind, today)

  if (!correlations.length && !comparisons.length && !sameStateContext && !priorFeedback.length) return undefined

  const estimatedPhase = phaseAtDate(today, orderedPeriods(records.filter((record) => !record.isDemo)))
  return {
    patternKind: state.kind,
    patternSignals,
    ...(estimatedPhase ? { estimatedPhase } : {}),
    correlations,
    phaseSignalComparisons: comparisons,
    ...(sameStateContext ? { sameStateContext } : {}),
    priorActionFeedback: priorFeedback,
  }
}
