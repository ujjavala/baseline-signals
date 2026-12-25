import { describe, expect, it } from 'vitest'
import { buildWellbeingSuggestionRequest } from './wellbeing-suggestion'
import type { MeasurementRecord } from './readings'
import type { StoredRecord } from '../types'

function recordsWithPattern(): StoredRecord[] {
  const records: StoredRecord[] = []
  const patternKey = 'v1|pulse:1|hrv:1|breathing:0'
  for (let day = 1; day <= 11; day += 1) {
    const date = `2026-12-${String(day).padStart(2, '0')}`
    const mood = Math.min(5, Math.ceil(day / 2))
    const measurements = [
      { metric: 'pulse', value: day === 11 ? 100 : 60 + mood * 5, unit: 'bpm' },
      { metric: 'hrv', value: day === 11 ? 50 : 90 - mood * 5, unit: 'ms' },
      { metric: 'breathing', value: 14, unit: 'breaths/min' },
    ]
    for (const reading of measurements) {
      records.push({
        id: `${reading.metric}-${date}`,
        kind: 'measurement',
        isDemo: false,
        createdAt: `${date}T12:00:00.000Z`,
        data: {
          ...reading,
          metric: reading.metric as 'pulse' | 'hrv' | 'breathing',
          source: 'presage-smartspectra',
          stable: true,
          measuredAt: `${date}T12:00:00.000Z`,
          explanation: 'A real test reading.',
          limitations: 'For a unit test only.',
        },
      } as unknown as StoredRecord)
    }
    records.push({
      id: `daily-${date}`,
      kind: 'daily',
      isDemo: false,
      createdAt: `${date}T13:00:00.000Z`,
      data: { date, mood, energy: mood, stress: 6 - mood, sleepHours: 7, notes: 'private journal text' },
    } as StoredRecord)
    records.push({
      id: `weight-${date}`,
      kind: 'weight',
      isDemo: false,
      createdAt: `${date}T14:00:00.000Z`,
      data: { date, kilograms: 60 + day / 10, notes: 'private weight note' },
    } as StoredRecord)
  }
  for (const [index, day] of [8, 9, 10].entries()) {
    const date = `2026-12-${String(day).padStart(2, '0')}`
    records.push({
      id: `feedback-${index}`,
      kind: 'playbookFeedback',
      isDemo: false,
      createdAt: `${date}T15:00:00.000Z`,
      data: { date, patternKey, patternKind: 'activated', action: 'quiet-pause', helpfulness: 'helpful' },
    } as StoredRecord)
  }
  return records
}

describe('buildWellbeingSuggestionRequest', () => {
  it('creates a compact aggregate context and excludes notes, exact weights, and weight correlations', () => {
    const records = recordsWithPattern()
    const readings = records.filter((record): record is Extract<StoredRecord, { kind: 'measurement' }> => record.kind === 'measurement') as unknown as MeasurementRecord[]
    const request = buildWellbeingSuggestionRequest(readings, records)

    expect(request).toMatchObject({ patternKind: 'activated', patternSignals: ['pulse', 'hrv'] })
    expect(request?.correlations.some((item) => item.context === 'mood')).toBe(true)
    expect(JSON.stringify(request)).not.toContain('logged weight')
    expect(request?.priorActionFeedback).toEqual([{ actionId: 'quiet-pause', helpfulDays: 3, notHelpfulDays: 0, unsureDays: 0 }])
    const payload = JSON.stringify(request)
    expect(payload).not.toContain('private journal text')
    expect(payload).not.toContain('private weight note')
    expect(payload).not.toContain('kilograms')
    expect(payload).not.toContain('2026-12-01')
  })

  it('does not build an idea request without an aligned pattern', () => {
    expect(buildWellbeingSuggestionRequest([], [])).toBeUndefined()
  })
})
