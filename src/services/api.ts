import type { RecordData, RecordKind, StoredRecord } from '../types'
import { createDemoRecords } from '../lib/demo-data'
import { recordSchemas } from '../lib/schemas'
import { getStorageMode } from '../lib/storage-mode'
import type { AiSuggestionActionId, CorrelationForInference, InferenceProviderStatus, WellbeingSuggestionRequest } from '../lib/inference-contract'

const sessionRecordsKey = 'baseline.records.v1'

function usesSessionStorage() {
  return getStorageMode() === 'session'
}

function isStoredRecord(value: unknown): value is StoredRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as { id?: unknown; kind?: unknown; data?: unknown; createdAt?: unknown; isDemo?: unknown }
  if (typeof record.id !== 'string' || typeof record.createdAt !== 'string' || typeof record.isDemo !== 'boolean') return false
  if (typeof record.kind !== 'string' || !(record.kind in recordSchemas)) return false
  return recordSchemas[record.kind as RecordKind].safeParse(record.data).success
}

function readSessionRecords(): StoredRecord[] {
  let serialized: string | null
  try {
    serialized = window.sessionStorage.getItem(sessionRecordsKey)
  } catch {
    throw new Error('Browser session storage is unavailable. Check your browser privacy settings.')
  }
  if (!serialized) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(serialized)
  } catch {
    throw new Error('Browser session data could not be read. Exported copies are not affected.')
  }
  if (!Array.isArray(parsed) || !parsed.every(isStoredRecord)) {
    throw new Error('Browser session data is invalid and could not be loaded.')
  }
  return parsed
}

function writeSessionRecords(records: StoredRecord[]) {
  try {
    window.sessionStorage.setItem(sessionRecordsKey, JSON.stringify(records))
  } catch {
    throw new Error('Browser session storage is full or unavailable. Export your data before continuing.')
  }
}

function appendSessionRecords(records: StoredRecord[]) {
  if (records.length) writeSessionRecords([...readSessionRecords(), ...records])
}

function createBrowserRecord<K extends RecordKind>(kind: K, data: RecordData<K>): StoredRecord {
  if (kind === 'measurement' || kind === 'breathingSession') {
    throw new Error('SmartSpectra records can only be saved from an active local SDK session.')
  }
  const parsed = recordSchemas[kind].safeParse(data)
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Invalid record.')
  return { id: crypto.randomUUID(), kind, data: parsed.data, createdAt: new Date().toISOString(), isDemo: false } as StoredRecord
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw Object.assign(new Error(body?.error ?? `Request failed (${response.status})`), { status: response.status })
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export const api = {
  list: async (includeDemo = false) => {
    const records = usesSessionStorage()
      ? readSessionRecords()
      : await request<StoredRecord[]>(`/api/records${includeDemo ? '?includeDemo=true' : ''}`)
    return includeDemo ? records : records.filter((record) => !record.isDemo)
  },
  add: async <K extends RecordKind>(kind: K, data: RecordData<K>) => {
    if (!usesSessionStorage()) return request<StoredRecord>('/api/records', { method: 'POST', body: JSON.stringify({ kind, data }) })
    const record = createBrowserRecord(kind, data)
    writeSessionRecords([...readSessionRecords(), record])
    return record
  },
  remove: async (id: string) => {
    if (!usesSessionStorage()) return request<void>(`/api/records/${encodeURIComponent(id)}`, { method: 'DELETE' })
    writeSessionRecords(readSessionRecords().filter((record) => record.id !== id))
  },
  clear: async () => {
    if (!usesSessionStorage()) return request<void>('/api/records', { method: 'DELETE' })
    writeSessionRecords([])
  },
  addDemo: async () => {
    if (!usesSessionStorage()) return request<{ added: boolean; count?: number }>('/api/demo', { method: 'POST' })
    const records = readSessionRecords()
    if (records.some((record) => record.isDemo)) return { added: false }
    const demoRecords = createDemoRecords()
    writeSessionRecords([...records, ...demoRecords])
    return { added: true, count: demoRecords.length }
  },
  clearDemo: async () => {
    if (!usesSessionStorage()) return request<void>('/api/demo', { method: 'DELETE' })
    writeSessionRecords(readSessionRecords().filter((record) => !record.isDemo))
  },
  inferenceStatus: () => request<InferenceProviderStatus>('/api/inference/status'),
  explainCorrelations: (correlations: CorrelationForInference[]) => request<{ summary: string }>('/api/inference/explain', { method: 'POST', body: JSON.stringify({ correlations }) }),
  suggestWellbeingAction: (context: WellbeingSuggestionRequest) => request<{ actionId: AiSuggestionActionId }>('/api/inference/suggest', { method: 'POST', body: JSON.stringify(context) }),
  smartSpectraStatus: () => request<{ configured: boolean; supportedPlatform: boolean; sdkVersion: string }>('/api/smartspectra/status'),
  startSmartSpectra: (consentVersion: string, options: { includeEda: boolean; includeExpressions: boolean; includePressureTrace: boolean }) => request<{ id: string; status: string }>('/api/smartspectra/sessions', { method: 'POST', body: JSON.stringify({ consented: true, consentVersion, ...options }) }),
  getSmartSpectraSession: (id: string) => request<{ id: string; status: string; validationHint: string | null; error: string | null; measurements: Array<{ metric: 'pulse' | 'hrv' | 'breathing' | 'eda'; value: number; unit: string; stable: boolean; confidence?: number; hrvDetails?: { meanNn?: number; sdnn?: number; baevsky?: number } }>; breathingTrace: Array<{ at: string; chest?: number; abdomen?: number }>; pressureTrace: Array<{ at: string; value: number }>; expression: { at: string; stable: boolean; scores: Array<{ label: string; score: number }> } | null }>(`/api/smartspectra/sessions/${encodeURIComponent(id)}`),
  stopSmartSpectra: async (id: string, saveAs: 'measurements' | 'breathingSession' = 'measurements') => {
    const sessionOnly = usesSessionStorage()
    const result = await request<{
      saved: number
      records: Extract<StoredRecord, { kind: 'measurement' }>[]
      sessionRecord?: Extract<StoredRecord, { kind: 'breathingSession' }>
    }>(`/api/smartspectra/sessions/${encodeURIComponent(id)}/stop`, { method: 'POST', body: JSON.stringify(sessionOnly ? { saveAs, persist: false } : { saveAs }) })
    if (sessionOnly) appendSessionRecords([...result.records, ...(result.sessionRecord ? [result.sessionRecord] : [])])
    return result
  },
  cancelSmartSpectra: (id: string) => request<void>(`/api/smartspectra/sessions/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true }),
}
