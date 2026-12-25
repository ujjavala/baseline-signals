import { describe, expect, it } from 'vitest'
import { compareWithPersonalMean, type MeasurementRecord } from './readings'

function reading(day: number, value: number, overrides: Partial<Pick<MeasurementRecord, 'isDemo'>> & { metric?: 'pulse' | 'hrv' } = {}): MeasurementRecord {
  const measuredAt = `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`
  return { id: `${day}-${value}`, kind: 'measurement', createdAt: measuredAt, isDemo: overrides.isDemo ?? false, data: { measuredAt, metric: overrides.metric ?? 'pulse', value, unit: 'bpm', source: 'presage-smartspectra', explanation: 'test', limitations: 'test' } } as MeasurementRecord
}

describe('personal mean comparison', () => {
  it('compares with earlier readings of the same metric only', () => {
    const current = reading(10, 70)
    const earlier = [1, 2, 3, 4, 5].map((day) => reading(day, 60))
    expect(compareWithPersonalMean(current, [...earlier, current, reading(6, 200, { metric: 'hrv' }), reading(7, 200, { isDemo: true }), reading(11, 200)]))
      .toEqual({ earlierCount: 5, mean: 60, difference: 10 })
  })

  it('withholds a mean until there are five earlier readings', () => {
    const current = reading(10, 70)
    expect(compareWithPersonalMean(current, [1, 2, 3, 4].map((day) => reading(day, 60)))).toEqual({ earlierCount: 4 })
  })
})
