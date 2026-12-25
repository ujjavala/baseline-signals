import { describe, expect, it } from 'vitest'
import { recordSchemas } from './schemas'

describe('record validation', () => {
  it('rejects a period end before its start', () => {
    expect(recordSchemas.period.safeParse({ startDate: '2026-03-10', endDate: '2026-03-08' }).success).toBe(false)
  })

  it('bounds symptom intensity and activity duration', () => {
    expect(recordSchemas.symptom.safeParse({ date: '2026-03-10', name: 'Cramps', intensity: 6 }).success).toBe(false)
    expect(recordSchemas.activity.safeParse({ date: '2026-03-10', type: 'Walking', durationMinutes: 0, intensity: 'gentle' }).success).toBe(false)
  })

  it('accepts a valid daily log with optional sleep', () => {
    expect(recordSchemas.daily.safeParse({ date: '2026-03-10', energy: 3, mood: 4, sleepHours: 7.5 }).success).toBe(true)
  })

  it('accepts EDA Proxy values with an unspecified unit and HRV detail fields', () => {
    const shared = {
      measuredAt: '2026-03-10T12:00:00.000Z', unit: 'not documented', source: 'presage-smartspectra',
      stable: true, consentedAt: '2026-03-10T12:00:00.000Z', consentVersion: '2026-12-25',
      explanation: 'SDK sample', limitations: 'Wellbeing only',
    }
    expect(recordSchemas.measurement.safeParse({ ...shared, metric: 'eda', value: 0 }).success).toBe(true)
    expect(recordSchemas.measurement.safeParse({ ...shared, metric: 'hrv', value: 30, unit: 'ms', hrvDetails: { meanNn: 880, sdnn: 27, baevsky: 95 } }).success).toBe(true)
    expect(recordSchemas.measurement.safeParse({ ...shared, metric: 'pulse', value: -1, unit: 'bpm' }).success).toBe(false)
  })
})
