import type { z } from 'zod'
import { recordSchemas } from './lib/schemas'

export type RecordKind = keyof typeof recordSchemas
export type RecordData<K extends RecordKind> = z.infer<(typeof recordSchemas)[K]>
export type StoredRecord = { [K in RecordKind]: {
  id: string
  kind: K
  data: RecordData<K>
  createdAt: string
  isDemo: boolean
} }[RecordKind]
