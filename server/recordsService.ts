import { randomUUID } from 'node:crypto'
import { recordKinds, recordSchemas } from '../src/lib/schemas'
import { createDemoRecords } from '../src/lib/demo-data'
import type { RecordData, RecordKind } from '../src/types'
import { recordsRepository } from './recordsRepository'

export function createRecord<K extends RecordKind>(kind: K, input: unknown) {
  if (kind === 'measurement' || kind === 'breathingSession') return { error: 'SmartSpectra records can only be saved from an active SDK session.' }
  const parsed = recordSchemas[kind].safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid record.' as string }
  const record = { id: randomUUID(), kind, data: parsed.data as RecordData<K>, createdAt: new Date().toISOString() }
  recordsRepository.insert(record)
  return { record: { ...record, isDemo: false } }
}

export function createSmartSpectraBreathingSessionRecord(input: unknown, persist = true) {
  const parsed = recordSchemas.breathingSession.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid SmartSpectra session history.' }
  const record = { id: randomUUID(), kind: 'breathingSession' as const, data: parsed.data, createdAt: new Date().toISOString() }
  if (persist) recordsRepository.insert(record)
  return { record: { ...record, isDemo: false } }
}

export function createSdkMeasurementRecord(input: unknown, persist = true) {
  const parsed = recordSchemas.measurement.safeParse(input)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid SmartSpectra measurement.' }
  const record = { id: randomUUID(), kind: 'measurement' as const, data: parsed.data, createdAt: new Date().toISOString() }
  if (persist) recordsRepository.insert(record)
  return { record: { ...record, isDemo: false } }
}

export function isRecordKind(value: unknown): value is RecordKind {
  return typeof value === 'string' && recordKinds.includes(value as RecordKind)
}

export function seedDemoRecords() {
  if (recordsRepository.hasDemo()) return { added: false }
  const normalized = createDemoRecords().map(({ id, kind, data, createdAt }) => ({ id, kind, data, createdAt }))
  const added = recordsRepository.insertDemoBatch(normalized, recordsRepository.hasDemo())
  return { added, count: added ? normalized.length : 0 }
}
