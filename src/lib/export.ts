import { formatISO } from 'date-fns'
import type { StoredRecord } from '../types'

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function exportJson(records: StoredRecord[]) {
  download(`baseline-export-${formatISO(new Date(), { representation: 'date' })}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), product: 'Baseline', records }, null, 2), 'application/json')
}

export function exportCsv(records: StoredRecord[]) {
  const quote = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const rows = [['kind', 'date', 'details', 'demo']]
  for (const record of records) {
    const data = record.data as Record<string, unknown>
    const date = String(data.date ?? data.startDate ?? data.startedAt ?? data.measuredAt ?? '')
    const details = Object.entries(data).filter(([key]) => key !== 'date' && key !== 'startDate').map(([key, value]) => `${key}: ${value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value)}`).join('; ')
    rows.push([record.kind, date, details, record.isDemo ? 'yes' : 'no'])
  }
  download(`baseline-export-${formatISO(new Date(), { representation: 'date' })}.csv`, rows.map((row) => row.map(quote).join(',')).join('\n'), 'text/csv;charset=utf-8')
}
