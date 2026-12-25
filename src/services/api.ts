import type { RecordData, RecordKind, StoredRecord } from '../types'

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
  list: (includeDemo = false) => request<StoredRecord[]>(`/api/records${includeDemo ? '?includeDemo=true' : ''}`),
  add: <K extends RecordKind>(kind: K, data: RecordData<K>) => request<StoredRecord>('/api/records', { method: 'POST', body: JSON.stringify({ kind, data }) }),
  remove: (id: string) => request<void>(`/api/records/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clear: () => request<void>('/api/records', { method: 'DELETE' }),
  addDemo: () => request<{ added: boolean; count?: number }>('/api/demo', { method: 'POST' }),
  clearDemo: () => request<void>('/api/demo', { method: 'DELETE' }),
  smartSpectraStatus: () => request<{ configured: boolean; supportedPlatform: boolean; sdkVersion: string }>('/api/smartspectra/status'),
  startSmartSpectra: (consentVersion: string) => request<{ id: string; status: string }>('/api/smartspectra/sessions', { method: 'POST', body: JSON.stringify({ consented: true, consentVersion }) }),
  getSmartSpectraSession: (id: string) => request<{ id: string; status: string; validationHint: string | null; error: string | null; measurements: Array<{ metric: string; value: number; unit: string; stable: boolean; confidence?: number }> }>(`/api/smartspectra/sessions/${encodeURIComponent(id)}`),
  stopSmartSpectra: (id: string) => request<{ saved: number; records: Extract<StoredRecord, { kind: 'measurement' }>[] }>(`/api/smartspectra/sessions/${encodeURIComponent(id)}/stop`, { method: 'POST' }),
  cancelSmartSpectra: (id: string) => request<void>(`/api/smartspectra/sessions/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true }),
}
