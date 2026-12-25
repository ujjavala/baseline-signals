import { create } from 'zustand'
import { api } from '../services/api'
import type { RecordData, RecordKind, StoredRecord } from '../types'

type RecordsState = {
  records: StoredRecord[]
  includeDemo: boolean
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  add: <K extends RecordKind>(kind: K, data: RecordData<K>) => Promise<void>
  remove: (id: string) => Promise<void>
  clear: () => Promise<void>
  seedDemo: () => Promise<void>
  clearDemo: () => Promise<void>
}

export const useRecords = create<RecordsState>((set, get) => ({
  records: [], includeDemo: false, loading: true, error: null,
  refresh: async () => {
    set({ loading: true, error: null })
    try { set({ records: await api.list(get().includeDemo), loading: false }) }
    catch (error) { set({ error: error instanceof Error ? error.message : 'Could not load records.', loading: false }) }
  },
  add: async (kind, data) => { await api.add(kind, data); await get().refresh() },
  remove: async (id) => { await api.remove(id); await get().refresh() },
  clear: async () => { await api.clear(); set({ records: [], includeDemo: false, error: null }) },
  seedDemo: async () => { await api.addDemo(); set({ includeDemo: true }); await get().refresh() },
  clearDemo: async () => { await api.clearDemo(); set({ includeDemo: false }); await get().refresh() },
}))
