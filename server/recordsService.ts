import { randomUUID } from 'node:crypto'
import { addDays, formatISO, subDays } from 'date-fns'
import { recordKinds, recordSchemas } from '../src/lib/schemas'
import type { RecordData, RecordKind } from '../src/types'
import { recordsRepository } from './recordsRepository'

export function createRecord<K extends RecordKind>(kind: K, input: unknown) {
  if (kind === 'measurement') return { error: 'Measurements can only be saved from an active SmartSpectra SDK session.' }
  const parsed = recordSchemas[kind].safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid record.' as string }
  const record = { id: randomUUID(), kind, data: parsed.data as RecordData<K>, createdAt: new Date().toISOString() }
  recordsRepository.insert(record)
  return { record: { ...record, isDemo: false } }
}

export function createSdkMeasurementRecord(input: unknown) {
  const parsed = recordSchemas.measurement.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid SmartSpectra measurement.' }
  const record = { id: randomUUID(), kind: 'measurement' as const, data: parsed.data, createdAt: new Date().toISOString() }
  recordsRepository.insert(record)
  return { record: { ...record, isDemo: false } }
}

export function isRecordKind(value: unknown): value is RecordKind {
  return typeof value === 'string' && recordKinds.includes(value as RecordKind)
}

export function seedDemoRecords() {
  if (recordsRepository.hasDemo()) return { added: false }
  const now = new Date()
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
  const normalized = seed.flatMap((item) => {
    const parsed = recordSchemas[item.kind].safeParse(item.data)
    return parsed.success ? [{ id: randomUUID(), kind: item.kind, data: parsed.data, createdAt }] : []
  })
  const added = recordsRepository.insertDemoBatch(normalized, recordsRepository.hasDemo())
  return { added, count: added ? normalized.length : 0 }
}
