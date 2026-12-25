import { format, parseISO } from 'date-fns'
import { orderedPeriods, phaseAtDate } from './cycle'
import { signalMetrics } from './signals'
import type { StoredRecord } from '../types'

export type SignalContextInsight = {
  id: string
  metric: string
  context: string
  summary: string
  sampleSize: number
  limitation: string
  correlation?: number
  confidenceInterval?: { level: 95; lower: number; upper: number }
}

const metricLabels = { pulse: 'Pulse', hrv: 'HRV', breathing: 'Breathing rate', eda: 'EDA proxy' } as const
const contextLabels = { energy: 'energy', mood: 'mood', sleepHours: 'sleep duration', stress: 'stress', activityMinutes: 'activity minutes', symptomIntensity: 'symptom intensity', weightKg: 'logged weight' } as const
const metricLimitations = {
  pulse: '', hrv: '', breathing: '',
  eda: ' EDA Proxy relates to autonomic activity; it is not a specific measure of mood, stress or emotion, and its unit is not documented.',
} as const

function correlation(pairs: Array<[number, number]>) {
  const n = pairs.length
  const leftMean = pairs.reduce((sum, pair) => sum + pair[0], 0) / n
  const rightMean = pairs.reduce((sum, pair) => sum + pair[1], 0) / n
  const numerator = pairs.reduce((sum, [left, right]) => sum + (left - leftMean) * (right - rightMean), 0)
  const leftVariance = pairs.reduce((sum, [left]) => sum + (left - leftMean) ** 2, 0)
  const rightVariance = pairs.reduce((sum, [, right]) => sum + (right - rightMean) ** 2, 0)
  if (!leftVariance || !rightVariance) return undefined
  const value = numerator / Math.sqrt(leftVariance * rightVariance)
  if (pairs.length <= 3) return { value }

  // Fisher's z interval is an approximate, nominal 95% interval; daily observations may not be independent.
  const bounded = Math.max(-0.999999, Math.min(0.999999, value))
  const z = Math.atanh(bounded)
  const margin = 1.96 / Math.sqrt(n - 3)
  return { value, lower: Math.tanh(z - margin), upper: Math.tanh(z + margin) }
}

/** Uses non-demo SDK records only. Correlation is descriptive and never causal. */
export function generateSignalContextInsights(records: StoredRecord[]): SignalContextInsight[] {
  const personalRecords = records.filter((record) => !record.isDemo)
  const measurements = records.filter((record): record is Extract<StoredRecord, { kind: 'measurement' }> => record.kind === 'measurement' && !record.isDemo && record.data.source === 'presage-smartspectra' && record.data.stable !== false)
  const dailyRecords = personalRecords.filter((record): record is Extract<StoredRecord, { kind: 'daily' }> => record.kind === 'daily')
  const activityRecords = personalRecords.filter((record): record is Extract<StoredRecord, { kind: 'activity' }> => record.kind === 'activity')
  const symptomRecords = personalRecords.filter((record): record is Extract<StoredRecord, { kind: 'symptom' }> => record.kind === 'symptom')
  const weightRecords = personalRecords.filter((record): record is Extract<StoredRecord, { kind: 'weight' }> => record.kind === 'weight')
  const periods = orderedPeriods(personalRecords)
  const insights: SignalContextInsight[] = []
  const contextValues = new Map<keyof typeof contextLabels, Map<string, number>>(
    (Object.keys(contextLabels) as Array<keyof typeof contextLabels>).map((key) => [key, new Map()]),
  )
  for (const item of dailyRecords) {
    for (const key of ['energy', 'mood', 'sleepHours', 'stress'] as const) {
      const value = item.data[key]
      if (typeof value === 'number' && !contextValues.get(key)!.has(item.data.date)) contextValues.get(key)!.set(item.data.date, value)
    }
  }
  for (const item of activityRecords) contextValues.get('activityMinutes')!.set(item.data.date, (contextValues.get('activityMinutes')!.get(item.data.date) ?? 0) + item.data.durationMinutes)
  const symptomTotals = new Map<string, { total: number; count: number }>()
  for (const item of symptomRecords) {
    const total = symptomTotals.get(item.data.date) ?? { total: 0, count: 0 }
    total.total += item.data.intensity
    total.count += 1
    symptomTotals.set(item.data.date, total)
  }
  for (const [date, total] of symptomTotals) contextValues.get('symptomIntensity')!.set(date, total.total / total.count)
  const weightTotals = new Map<string, { total: number; count: number }>()
  for (const item of weightRecords) {
    const total = weightTotals.get(item.data.date) ?? { total: 0, count: 0 }
    total.total += item.data.kilograms
    total.count += 1
    weightTotals.set(item.data.date, total)
  }
  for (const [date, total] of weightTotals) contextValues.get('weightKg')!.set(date, total.total / total.count)

  for (const metric of signalMetrics) {
    const byDate = new Map<string, number[]>()
    const byPhase = new Map<string, { values: number[]; unit: string }>()
    for (const record of measurements.filter((item) => item.data.metric === metric)) {
      const date = format(parseISO(record.data.measuredAt), 'yyyy-MM-dd')
      const values = byDate.get(date) ?? []
      values.push(record.data.value)
      byDate.set(date, values)
      const phase = phaseAtDate(date, periods)
      if (phase) {
        const group = byPhase.get(phase) ?? { values: [], unit: record.data.unit }
        if (group.unit === record.data.unit) group.values.push(record.data.value)
        byPhase.set(phase, group)
      }
    }

    const phaseGroups = [...byPhase.entries()].filter(([, group]) => group.values.length >= 3)
    if (phaseGroups.length >= 2) {
      const ordered = phaseGroups.map(([phase, group]) => ({ phase, average: group.values.reduce((sum, value) => sum + value, 0) / group.values.length, count: group.values.length, unit: group.unit })).sort((a, b) => a.average - b.average)
      const low = ordered[0]
      const high = ordered.at(-1)!
      insights.push({
        id: `${metric}-phase`, metric: metricLabels[metric], context: 'estimated cycle phase',
        summary: `Your ${metricLabels[metric].toLowerCase()} observations averaged ${low.average.toFixed(1)} ${low.unit} in estimated ${low.phase.toLowerCase()} and ${high.average.toFixed(1)} ${high.unit} in estimated ${high.phase.toLowerCase()}.`,
        sampleSize: low.count + high.count,
        limitation: `This compares your available readings only. Phase dates are estimates; the difference does not show cause or predict future readings.${metricLimitations[metric]}`,
      })
    }

    for (const context of Object.keys(contextLabels) as Array<keyof typeof contextLabels>) {
      const contextByDate = contextValues.get(context)!
      const pairs = [...byDate.entries()].flatMap(([date, readings]) => {
        const contextValue = contextByDate.get(date)
        return contextValue === undefined ? [] : [[readings.reduce((sum, value) => sum + value, 0) / readings.length, contextValue] as [number, number]]
      })
      const result = pairs.length >= 10 ? correlation(pairs) : undefined
      if (result?.lower !== undefined && result.upper !== undefined && Math.abs(result.value) >= 0.5 && (result.lower > 0 || result.upper < 0)) {
        const direction = result.value > 0 ? 'moved together' : 'moved in opposite directions'
        insights.push({
          id: `${metric}-${context}`, metric: metricLabels[metric], context: contextLabels[context],
          summary: `Across ${pairs.length} days with both a SmartSpectra reading and a ${contextLabels[context]} log, your ${metricLabels[metric].toLowerCase()} and ${contextLabels[context]} ${direction} in your records (Pearson r=${result.value.toFixed(2)}).`,
          sampleSize: pairs.length,
          correlation: result.value,
          confidenceInterval: { level: 95, lower: result.lower, upper: result.upper },
          limitation: `This is a nominal 95% interval for a descriptive association, not a probability that the relationship is true. It is not adjusted for cycle phase, time trends, repeated-day dependence, or multiple comparisons; it does not establish cause, a medical finding, or a forecast. Missing logs and other factors may affect it.${metricLimitations[metric]}`,
        })
      }
    }
  }
  return insights.sort((a, b) => b.sampleSize - a.sampleSize)
}

/** Compares real signal and self-reported weight averages by estimated phase; no diagnosis or causal claim. */
export function generateCycleWeightSignalInsights(records: StoredRecord[]): SignalContextInsight[] {
  const personalRecords = records.filter((record) => !record.isDemo)
  const periods = orderedPeriods(personalRecords)
  const weightsByDate = new Map<string, number[]>()
  for (const record of personalRecords) {
    if (record.kind !== 'weight') continue
    const values = weightsByDate.get(record.data.date) ?? []
    values.push(record.data.kilograms)
    weightsByDate.set(record.data.date, values)
  }

  const weightByDate = new Map([...weightsByDate].map(([date, values]) => [date, values.reduce((sum, value) => sum + value, 0) / values.length]))
  const insights: SignalContextInsight[] = []
  for (const metric of signalMetrics) {
    const readingsByDate = new Map<string, { values: number[]; unit: string }>()
    for (const record of personalRecords) {
      if (record.kind !== 'measurement' || record.data.metric !== metric || record.data.source !== 'presage-smartspectra' || record.data.stable === false) continue
      const date = format(parseISO(record.data.measuredAt), 'yyyy-MM-dd')
      const reading = readingsByDate.get(date) ?? { values: [], unit: record.data.unit }
      if (reading.unit === record.data.unit) reading.values.push(record.data.value)
      readingsByDate.set(date, reading)
    }

    const groups = new Map<string, { signal: number[]; weight: number[]; cycles: Set<string>; unit: string }>()
    for (const [date, reading] of readingsByDate) {
      const weight = weightByDate.get(date)
      if (weight === undefined || !reading.values.length) continue
      const period = periods.filter((item) => item.data.startDate <= date).at(-1)
      const phase = phaseAtDate(date, periods)
      if (!period || !phase) continue
      const group = groups.get(phase) ?? { signal: [], weight: [], cycles: new Set<string>(), unit: reading.unit }
      group.signal.push(reading.values.reduce((sum, value) => sum + value, 0) / reading.values.length)
      group.weight.push(weight)
      group.cycles.add(period.data.startDate)
      groups.set(phase, group)
    }

    const eligible = [...groups.entries()]
      .filter(([, group]) => group.signal.length >= 3 && group.cycles.size >= 2)
      .map(([phase, group]) => ({ phase, ...group, averageSignal: group.signal.reduce((sum, value) => sum + value, 0) / group.signal.length, averageWeight: group.weight.reduce((sum, value) => sum + value, 0) / group.weight.length }))
    if (eligible.length < 2) continue
    const ordered = eligible.sort((left, right) => left.averageSignal - right.averageSignal)
    const low = ordered[0]
    const high = ordered.at(-1)!
    if (low.phase === high.phase) continue
    const label = metricLabels[metric].toLowerCase()
    insights.push({
      id: `${metric}-cycle-weight`,
      metric: metricLabels[metric],
      context: 'estimated cycle phase + logged weight',
      summary: `Across ${low.signal.length} paired dates in estimated ${low.phase.toLowerCase()} (${low.cycles.size} recorded cycles) and ${high.signal.length} in estimated ${high.phase.toLowerCase()} (${high.cycles.size} recorded cycles), your average ${label} was ${low.averageSignal.toFixed(1)} ${low.unit} with ${low.averageWeight.toFixed(1)} kg logged, versus ${high.averageSignal.toFixed(1)} ${high.unit} with ${high.averageWeight.toFixed(1)} kg logged.`,
      sampleSize: low.signal.length + high.signal.length,
      limitation: `This is a side-by-side summary of your entries, not evidence that weight or cycle phase affects a signal. Cycle phases are estimates; this does not diagnose obesity, body composition or any health condition.${metricLimitations[metric]}`,
    })
  }
  return insights.sort((left, right) => right.sampleSize - left.sampleSize)
}
