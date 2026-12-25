import { addDays, differenceInCalendarDays, parseISO } from 'date-fns'
import type { StoredRecord } from '../types'

export type CyclePhase = 'Menstrual' | 'Follicular' | 'Ovulation estimate' | 'Luteal'
export type PeriodRecord = Extract<StoredRecord, { kind: 'period' }>

export function orderedPeriods(records: StoredRecord[]): PeriodRecord[] {
  return records.filter((item): item is PeriodRecord => item.kind === 'period').sort((a, b) => a.data.startDate.localeCompare(b.data.startDate))
}

export function averageCycleLength(periods: PeriodRecord[]): number | undefined {
  const starts = orderedPeriods(periods).map((period) => parseISO(period.data.startDate))
  const lengths = starts.slice(1).map((start, index) => differenceInCalendarDays(start, starts[index]))
    .filter((length) => length >= 15 && length <= 60).slice(-6)
  if (!lengths.length) return undefined
  return Math.round(lengths.reduce((sum, length) => sum + length, 0) / lengths.length)
}

export function estimateCycle(periods: PeriodRecord[], date = new Date()) {
  const past = orderedPeriods(periods).filter((period) => parseISO(period.data.startDate) <= date)
  const last = past.at(-1)
  if (!last) return undefined
  const cycleDay = differenceInCalendarDays(date, parseISO(last.data.startDate)) + 1
  const cycleLength = averageCycleLength(periods) ?? 28
  const periodLength = last.data.endDate
    ? Math.max(1, Math.min(10, differenceInCalendarDays(parseISO(last.data.endDate), parseISO(last.data.startDate)) + 1))
    : 5
  const learnedCycleLength = averageCycleLength(periods)
  return { cycleDay, cycleLength, periodLength, phase: estimatePhase(cycleDay, cycleLength, periodLength), nextPeriod: learnedCycleLength ? addDays(parseISO(last.data.startDate), learnedCycleLength) : undefined }
}

export function estimatePhase(day: number, cycleLength: number, periodLength = 5): CyclePhase {
  const ovulationDay = Math.max(periodLength + 1, cycleLength - 14)
  if (day <= periodLength) return 'Menstrual'
  if (day >= ovulationDay - 1 && day <= ovulationDay + 1) return 'Ovulation estimate'
  if (day < ovulationDay - 1) return 'Follicular'
  return 'Luteal'
}

export function phaseAtDate(dateValue: string, periods: PeriodRecord[]): CyclePhase | undefined {
  const date = parseISO(dateValue)
  const last = periods.filter((period) => parseISO(period.data.startDate) <= date).at(-1)
  if (!last) return undefined
  const day = differenceInCalendarDays(date, parseISO(last.data.startDate)) + 1
  const next = periods.find((period) => period.data.startDate > last.data.startDate)
  const measuredLength = next ? differenceInCalendarDays(parseISO(next.data.startDate), parseISO(last.data.startDate)) : undefined
  const cycleLength = measuredLength && measuredLength >= 15 && measuredLength <= 60 ? measuredLength : averageCycleLength(periods) ?? 28
  const periodLength = last.data.endDate
    ? Math.max(1, Math.min(10, differenceInCalendarDays(parseISO(last.data.endDate), parseISO(last.data.startDate)) + 1))
    : 5
  return estimatePhase(day, cycleLength, periodLength)
}
