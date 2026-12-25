import { differenceInCalendarDays, parseISO } from 'date-fns'
import { orderedPeriods } from './cycle'
import type { StoredRecord } from '../types'

export type PersonalInsight = { title: string; detail: string; limitation: string }

export function generateInsights(records: StoredRecord[]): PersonalInsight[] {
  const personalRecords = records.filter((record) => !record.isDemo)
  const periods = orderedPeriods(personalRecords)
  if (periods.length < 4) return []
  const cycles = periods.slice(-4)
  const symptoms = personalRecords.filter((record): record is Extract<StoredRecord, { kind: 'symptom' }> => record.kind === 'symptom')
  const latest = cycles.slice(-4)
  const observations = new Map<string, Set<number>>()
  for (let cycleIndex = 0; cycleIndex < latest.length - 1; cycleIndex += 1) {
    const start = parseISO(latest[cycleIndex].data.startDate)
    const end = parseISO(latest[cycleIndex + 1].data.startDate)
    for (const symptom of symptoms) {
      const date = parseISO(symptom.data.date)
      const daysToNext = differenceInCalendarDays(end, date)
      const dayInCycle = differenceInCalendarDays(date, start)
      if (dayInCycle >= 0 && daysToNext >= 1 && daysToNext <= 6) {
        const cycleSet = observations.get(symptom.data.name) ?? new Set<number>()
        cycleSet.add(cycleIndex)
        observations.set(symptom.data.name, cycleSet)
      }
    }
  }
  const top = [...observations.entries()].sort((a, b) => b[1].size - a[1].size)[0]
  if (!top || top[1].size < 2) return []
  return [{
    title: `A pattern in your ${top[0].toLowerCase()} notes`,
    detail: `You logged ${top[0].toLowerCase()} during the late part of ${top[1].size} of your last three completed recorded cycles.`,
    limitation: 'This reflects your entries only. It does not explain why it happened or predict what you will experience next.',
  }]
}
