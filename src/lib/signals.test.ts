import { describe, expect, it } from 'vitest'
import { bodyState, latestReadingDay, latestReadings } from './signals'
import type { StoredRecord } from '../types'

const day = (n: number, pulse: number, hrv: number) => (['pulse', 'hrv'] as const).map((metric) => ({
  id: `${metric}-${n}`,
  kind: 'measurement',
  isDemo: false,
  data: { metric, value: metric === 'pulse' ? pulse : hrv, stable: true, measuredAt: `2026-12-${String(n).padStart(2, '0')}T12:00:00.000Z` },
})) as unknown as StoredRecord[]

const history = Array.from({ length: 10 }, (_, index) => index + 1).flatMap((n) => day(n, 70, 50))
const stateFor = (pulse: number, hrv: number) => {
  const records = [...history, ...day(11, pulse, hrv)]
  return bodyState(latestReadings(records), records)
}

describe('bodyState', () => {
  it('compares signals with the personal mean', () => {
    expect(stateFor(80, 40)?.kind).toBe('activated')
    expect(stateFor(60, 60)?.kind).toBe('calmer')
    expect(stateFor(71, 50)?.kind).toBe('usual')
    expect(stateFor(80, 60)?.kind).toBe('mixed')
  })

  it('creates an ordered, versioned signature only for aligned activation patterns', () => {
    expect(stateFor(80, 40)?.patternKey).toBe('v1|pulse:1|hrv:1')
    expect(stateFor(60, 60)?.patternKey).toBe('v1|pulse:-1|hrv:-1')
    expect(stateFor(80, 50)?.patternKey).toBeUndefined()
  })

  it('stays silent without enough history', () => {
    expect(bodyState(latestReadings(day(1, 70, 50)), day(1, 70, 50))).toBeUndefined()
  })

  it('does not combine measurements from different local days into one pattern', () => {
    const pulse = day(11, 80, 50).find((record) => record.kind === 'measurement' && record.data.metric === 'pulse')!
    const hrv = day(12, 70, 40).find((record) => record.kind === 'measurement' && record.data.metric === 'hrv')!
    const current = [pulse, hrv] as unknown as Parameters<typeof bodyState>[0]
    expect(latestReadingDay(current)).toBe('2026-12-12')
    expect(bodyState(current, [...history, pulse, hrv])).toBeUndefined()
  })

  it('does not make an overall label when only one signal changes', () => {
    expect(stateFor(80, 50)?.kind).toBe('unclear')
  })

  it('does not use EDA Proxy to complete the core activation pattern', () => {
    const records = Array.from({ length: 10 }, (_, index) => {
      const n = index + 1
      const pulse = day(n, 70, 50).find((record) => record.kind === 'measurement' && record.data.metric === 'pulse')!
      return [pulse, {
        id: `eda-${n}`, kind: 'measurement' as const, isDemo: false,
        data: { metric: 'eda', value: n === 11 ? 100 : 10, stable: true, measuredAt: `2026-12-${String(n).padStart(2, '0')}T12:00:00.000Z` },
      } as unknown as StoredRecord]
    }).flat()
    const latestPulse = day(11, 70, 50).find((record) => record.kind === 'measurement' && record.data.metric === 'pulse')!
    const latestEda = { id: 'eda-11', kind: 'measurement' as const, isDemo: false, data: { metric: 'eda', value: 100, stable: true, measuredAt: '2026-12-11T12:00:00.000Z' } } as unknown as StoredRecord
    expect(bodyState([latestPulse, latestEda] as unknown as Parameters<typeof bodyState>[0], [...records, latestPulse, latestEda])).toBeUndefined()
  })
})
