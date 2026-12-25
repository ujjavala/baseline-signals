import { describe, expect, it } from 'vitest'
import { subDays } from 'date-fns'
import { generateInsights } from './insights'
import type { StoredRecord } from '../types'

const starts = ['2026-01-01', '2026-01-30', '2026-02-28', '2026-03-29']
const periods: StoredRecord[] = starts.map((startDate, index) => ({ id: `p${index}`, kind: 'period', data: { startDate }, createdAt: `${startDate}T00:00:00.000Z`, isDemo: false }))

describe('deterministic insights', () => {
  it('waits for at least three completed cycles', () => {
    expect(generateInsights(periods.slice(0, 3))).toEqual([])
  })

  it('reports repeated late-cycle symptoms with limitations', () => {
    const symptoms: StoredRecord[] = starts.slice(1).map((nextStart, index) => {
      const date = subDays(new Date(`${nextStart}T12:00:00`), 5).toISOString().slice(0, 10)
      return { id: `s${index}`, kind: 'symptom', data: { date, name: 'Fatigue', intensity: 3 }, createdAt: `${date}T00:00:00.000Z`, isDemo: false }
    })
    const insights = generateInsights([...periods, ...symptoms])
    expect(insights).toHaveLength(1)
    expect(insights[0].detail).toContain('3 of your last three')
    expect(insights[0].limitation).toContain('does not explain why')
  })

  it('does not use fictional demo cycles or symptoms for personal insights', () => {
    const demoRecords = periods.map((record) => ({ ...record, isDemo: true }))
    const demoSymptoms: StoredRecord[] = starts.slice(1).map((nextStart, index) => {
      const date = subDays(new Date(`${nextStart}T12:00:00`), 5).toISOString().slice(0, 10)
      return { id: `demo-s${index}`, kind: 'symptom', data: { date, name: 'Fatigue', intensity: 3 }, createdAt: `${date}T00:00:00.000Z`, isDemo: true }
    })
    expect(generateInsights([...demoRecords, ...demoSymptoms])).toEqual([])
  })
})
