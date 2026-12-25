import { format, parseISO } from 'date-fns'
import { orderedPeriods, phaseAtDate, type CyclePhase } from './cycle'
import { compareWithPersonalMean, type MeasurementRecord } from './readings'
import type { StoredRecord } from '../types'

export const signalMetrics = ['pulse', 'hrv', 'breathing', 'eda'] as const

const realReadings = (records: StoredRecord[]) => records
  .filter((record): record is MeasurementRecord => record.kind === 'measurement' && !record.isDemo)
  .sort((a, b) => a.data.measuredAt.localeCompare(b.data.measuredAt))

export const localDay = (timestamp: string) => format(parseISO(timestamp), 'yyyy-MM-dd')
export const latestReadingDay = (readings: MeasurementRecord[]) => readings.map((reading) => localDay(reading.data.measuredAt)).sort().at(-1)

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

export const bodyStateLabels = {
  activated: 'Signals may suggest higher activation',
  calmer: 'Signals may suggest lower activation',
  usual: 'Signals are near your recent range',
  mixed: 'Signals point in different directions',
  unclear: 'No consistent signal pattern',
} as const

const patternBaselineDays = 10
const patternWindowDays = 14
const patternMetricOrder = ['pulse', 'hrv', 'breathing'] as const

type SignalDirection = -1 | 0 | 1
type BodyStateKind = keyof typeof bodyStateLabels

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function directionFromPersonalRange(reading: MeasurementRecord, records: StoredRecord[]): SignalDirection | undefined {
  if (reading.data.metric === 'eda' || reading.data.stable !== true) return undefined
  const day = localDay(reading.data.measuredAt)
  const priorByDay = new Map<string, number>()
  for (const prior of realReadings(records)) {
    const priorDay = localDay(prior.data.measuredAt)
    if (prior.data.metric === reading.data.metric && prior.data.stable === true && priorDay < day) {
      priorByDay.set(priorDay, prior.data.value)
    }
  }
  const baseline = [...priorByDay.values()].slice(-patternWindowDays)
  if (baseline.length < patternBaselineDays) return undefined

  const center = median(baseline)
  const mad = median(baseline.map((value) => Math.abs(value - center)))
  const threshold = 2 * Math.max(1.4826 * mad, Math.abs(center) * 0.05)
  const difference = reading.data.value - center
  const direction: SignalDirection = difference > threshold ? 1 : difference < -threshold ? -1 : 0
  // Lower HRV, unlike higher pulse or breathing, points toward activation.
  return reading.data.metric === 'hrv' ? -direction as SignalDirection : direction
}

/** Requires 10 stable prior days per signal; the result is qualitative, not calibrated confidence. */
export function bodyState(readings: MeasurementRecord[], records: StoredRecord[]) {
  const currentDay = latestReadingDay(readings)
  const latestByMetric = new Map<MeasurementRecord['data']['metric'], MeasurementRecord>()
  for (const reading of readings) {
    if (localDay(reading.data.measuredAt) !== currentDay) continue
    const previous = latestByMetric.get(reading.data.metric)
    if (!previous || reading.data.measuredAt > previous.data.measuredAt) latestByMetric.set(reading.data.metric, reading)
  }
  const directions = [...latestByMetric.values()].flatMap((reading) => {
    if (reading.data.metric === 'eda') return []
    const direction = directionFromPersonalRange(reading, records)
    return direction === undefined ? [] : [{ metric: reading.data.metric, direction }]
  })
  if (directions.length < 2) return undefined

  const higher = directions.filter(({ direction }) => direction > 0).length
  const lower = directions.filter(({ direction }) => direction < 0).length
  let kind: BodyStateKind
  let aligned: number
  if (higher && lower) {
    kind = 'mixed'
    aligned = 0
  } else if (higher >= 2) {
    kind = 'activated'
    aligned = higher
  } else if (lower >= 2) {
    kind = 'calmer'
    aligned = lower
  } else if (higher === 0 && lower === 0) {
    kind = 'usual'
    aligned = directions.length
  } else {
    kind = 'unclear'
    aligned = 1
  }
  const signature = directions
    .slice()
    .sort((left, right) => patternMetricOrder.indexOf(left.metric) - patternMetricOrder.indexOf(right.metric))
    .map(({ metric, direction }) => `${metric}:${direction}`)
    .join('|')
  const patternKey = kind === 'activated' || kind === 'calmer' ? `v1|${signature}` : undefined
  return { kind, aligned, compared: directions.length, patternKey }
}

function readingsByDay(records: StoredRecord[]) {
  const days = new Map<string, Map<string, MeasurementRecord>>()
  for (const reading of realReadings(records)) {
    const day = localDay(reading.data.measuredAt)
    days.set(day, (days.get(day) ?? new Map()).set(reading.data.metric, reading))
  }
  return [...days].map(([day, latest]) => ({ day, readings: [...latest.values()] }))
}

export const latestReadings = (records: StoredRecord[]) => readingsByDay(records).at(-1)?.readings ?? []

/** What the user logged on earlier days with the same body state; needs three such days. */
export function feltBefore(readings: MeasurementRecord[], records: StoredRecord[]) {
  const state = bodyState(readings, records)
  const today = latestReadingDay(readings)
  if (!state || !today) return undefined
  const logs = readingsByDay(records)
    .filter((entry) => entry.day < today && bodyState(entry.readings, records)?.kind === state.kind)
    .flatMap((entry) => records.flatMap((record) => record.kind === 'daily' && !record.isDemo && record.data.date === entry.day ? [record.data] : []))
  if (logs.length < 3) return undefined
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
  const stress = logs.flatMap((log) => log.stress ? [log.stress] : [])
  return { days: logs.length, energy: mean(logs.map((log) => log.energy)), mood: mean(logs.map((log) => log.mood)), stress: stress.length ? mean(stress) : undefined }
}

/** Days that have both a real reading and at least one log. */
export function countPairedDays(records: StoredRecord[]) {
  const logged = new Set(records.flatMap((record) => !record.isDemo && (record.kind === 'daily' || record.kind === 'activity' || record.kind === 'symptom' || record.kind === 'weight') ? [record.data.date] : []))
  const measured = new Set(realReadings(records).map((record) => localDay(record.data.measuredAt)))
  return [...measured].filter((day) => logged.has(day)).length
}
