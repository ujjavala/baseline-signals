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
})
