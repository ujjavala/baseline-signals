import { addDays, formatISO, subDays } from 'date-fns'
import { recordSchemas } from './schemas'
import type { RecordKind, StoredRecord } from '../types'

export function createDemoRecords(now = new Date()): StoredRecord[] {
  const seed: Array<{ kind: RecordKind; data: unknown }> = []
  for (const offset of [90, 61, 32, 3]) {
    const start = subDays(now, offset)
    seed.push({ kind: 'period', data: { startDate: formatISO(start, { representation: 'date' }), endDate: formatISO(addDays(start, 4), { representation: 'date' }) } })
  }
  for (const offset of [64, 35, 6]) {
    const date = formatISO(subDays(now, offset), { representation: 'date' })
    seed.push({ kind: 'symptom', data: { date, name: 'Fatigue', intensity: 3 } })
  }
  for (const offset of [62, 33, 4]) {
    const date = formatISO(subDays(now, offset), { representation: 'date' })
    seed.push({ kind: 'symptom', data: { date, name: 'Cramps', intensity: 2 } })
  }
  for (let day = 0; day < 14; day += 2) {
    const date = formatISO(subDays(now, day), { representation: 'date' })
    seed.push({ kind: 'daily', data: { date, energy: 2 + day % 4, mood: 3 + day % 3, sleepHours: 6.5 + (day % 3) * 0.5, sleepQuality: 3, stress: 2 + day % 3 } })
  }
  for (const [offset, type, durationMinutes] of [[1, 'Walking', 32], [4, 'Yoga', 45], [7, 'Cycling', 38], [11, 'Strength training', 30]] as const) {
    seed.push({ kind: 'activity', data: { date: formatISO(subDays(now, offset), { representation: 'date' }), type, durationMinutes, intensity: 'moderate' } })
  }
  seed.push({ kind: 'weight', data: { date: formatISO(subDays(now, 7), { representation: 'date' }), kilograms: 64.2 } })

  const createdAt = now.toISOString()
  return seed.flatMap(({ kind, data }) => {
    const parsed = recordSchemas[kind].safeParse(data)
    return parsed.success
      ? [{ id: crypto.randomUUID(), kind, data: parsed.data, createdAt, isDemo: true } as StoredRecord]
      : []
  })
}