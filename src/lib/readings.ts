import type { StoredRecord } from '../types'

export type MeasurementRecord = Extract<StoredRecord, { kind: 'measurement' }>

export const minimumBaselineReadings = 5

export function formatReading(value: number) {
  return value.toFixed(1)
}

export function compareWithPersonalMean(reading: MeasurementRecord, records: StoredRecord[]) {
  const earlier = records.filter((record): record is MeasurementRecord => record.kind === 'measurement'
    && !record.isDemo
    && record.id !== reading.id
    && record.data.metric === reading.data.metric
    && record.data.measuredAt < reading.data.measuredAt)
  if (earlier.length < minimumBaselineReadings) return { earlierCount: earlier.length }
  const mean = earlier.reduce((sum, record) => sum + record.data.value, 0) / earlier.length
  return { earlierCount: earlier.length, mean, difference: reading.data.value - mean }
}
