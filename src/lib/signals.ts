import { format, parseISO } from 'date-fns'
import { orderedPeriods, phaseAtDate, type CyclePhase } from './cycle'
import { compareWithPersonalMean, type MeasurementRecord } from './readings'
import type { StoredRecord } from '../types'

export const signalMetrics = ['pulse', 'hrv', 'breathing'] as const

const realReadings = (records: StoredRecord[]) => records
  .filter((record): record is MeasurementRecord => record.kind === 'measurement' && !record.isDemo)
  .sort((a, b) => a.data.measuredAt.localeCompare(b.data.measuredAt))

export const localDay = (timestamp: string) => format(parseISO(timestamp), 'yyyy-MM-dd')

export function summariseSignal(metric: (typeof signalMetrics)[number], records: StoredRecord[]) {
  const readings = realReadings(records).filter((record) => record.data.metric === metric)
  const latest = readings.at(-1)
  return {
    latest,
    comparison: latest && compareWithPersonalMean(latest, records),
    points: readings.slice(-14).map((record) => ({ at: record.data.measuredAt, value: record.data.value })),
  }
}

export function contextForDate(date: string, records: StoredRecord[]) {
  const personal = records.filter((record) => !record.isDemo)
  const tags: string[] = []
  const phase = phaseAtDate(date, orderedPeriods(personal))
  if (phase) tags.push(`${phase} (estimate)`)
  const daily = personal.find((record): record is Extract<StoredRecord, { kind: 'daily' }> => record.kind === 'daily' && record.data.date === date)
  if (daily) {
    tags.push(`Energy ${daily.data.energy}/5`, `Mood ${daily.data.mood}/5`)
    if (daily.data.stress) tags.push(`Stress ${daily.data.stress}/5`)
    if (daily.data.sleepHours !== undefined) tags.push(`Sleep ${daily.data.sleepHours}h`)
  }
  for (const record of personal) {
    if (record.kind === 'activity' && record.data.date === date) tags.push(`${record.data.type} ${record.data.durationMinutes}m`)
    if (record.kind === 'symptom' && record.data.date === date) tags.push(record.data.name)
  }
  return tags
}

const cyclePhases: CyclePhase[] = ['Menstrual', 'Follicular', 'Ovulation estimate', 'Luteal']

/** Averages of real readings by estimated phase; a phase needs three readings of a metric. */
export function signalsByPhase(records: StoredRecord[]) {
  const periods = orderedPeriods(records.filter((record) => !record.isDemo))
  const readings = realReadings(records).map((record) => ({ ...record.data, phase: phaseAtDate(localDay(record.data.measuredAt), periods) }))
  return cyclePhases.map((phase) => ({
    phase,
    averages: signalMetrics.map((metric) => {
      const values = readings.filter((reading) => reading.phase === phase && reading.metric === metric).map((reading) => reading.value)
      return { metric, mean: values.length >= 3 ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined }
    }),
  }))
}

/** Days that have both a real reading and at least one log. */
export function countPairedDays(records: StoredRecord[]) {
  const logged = new Set(records.flatMap((record) => !record.isDemo && (record.kind === 'daily' || record.kind === 'activity' || record.kind === 'symptom' || record.kind === 'weight') ? [record.data.date] : []))
  const measured = new Set(realReadings(records).map((record) => localDay(record.data.measuredAt)))
  return [...measured].filter((day) => logged.has(day)).length
}
