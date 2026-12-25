import { describe, expect, it } from 'vitest'
import { generateCycleWeightSignalInsights, generateSignalContextInsights } from './signal-context'
import type { StoredRecord } from '../types'

function measurement(id: string, date: string, value: number, isDemo = false): StoredRecord {
  return { id, kind: 'measurement', data: { measuredAt: `${date}T12:00:00.000Z`, metric: 'pulse', value, unit: 'bpm', source: 'presage-smartspectra', explanation: 'SDK-returned observation', limitations: 'Wellbeing only' }, createdAt: `${date}T12:00:00.000Z`, isDemo }
}

describe('SmartSpectra context insights', () => {
  it('correlates real same-day readings with logged wellbeing and excludes demo readings', () => {
    const dates = Array.from({ length: 10 }, (_, index) => `2026-03-${String(index + 1).padStart(2, '0')}`)
    const records: StoredRecord[] = dates.flatMap((date, index) => [
      measurement(`m${index}`, date, 60 + index * 5),
      { id: `d${index}`, kind: 'daily', data: { date, energy: index + 1, mood: 3, sleepHours: 7 }, createdAt: `${date}T13:00:00.000Z`, isDemo: false },
    ])
    records.push(measurement('demo', dates[0], 200, true))
    const insight = generateSignalContextInsights(records).find((item) => item.metric === 'Pulse' && item.context === 'energy')
    expect(insight?.sampleSize).toBe(10)
    expect(insight?.summary).toContain('moved together')
    expect(insight?.limitation).toContain('does not establish cause')
    expect(insight?.confidenceInterval?.level).toBe(95)
    expect(insight?.confidenceInterval?.lower).toBeGreaterThan(0)
    const beforeFeedback = generateSignalContextInsights(records)
    records.push({ id: 'playbook', kind: 'playbookFeedback', data: { date: dates[9], patternKey: 'v1|pulse:1|hrv:1', patternKind: 'activated', action: 'paced-breathing', helpfulness: 'helpful' }, createdAt: `${dates[9]}T14:00:00.000Z`, isDemo: false })
    expect(generateSignalContextInsights(records)).toEqual(beforeFeedback)
  })

  it('does not report correlations with fewer than ten matched days', () => {
    const records: StoredRecord[] = Array.from({ length: 9 }, (_, index) => `2026-03-${String(index + 1).padStart(2, '0')}`).flatMap((date, index) => [
      measurement(`m${index}`, date, 60 + index * 5),
      { id: `d${index}`, kind: 'daily', data: { date, energy: index + 1, mood: 3 }, createdAt: `${date}T13:00:00.000Z`, isDemo: false },
    ])
    expect(generateSignalContextInsights(records)).toEqual([])
  })

  it('does not correlate real measurements with fictional demo context logs', () => {
    const dates = Array.from({ length: 10 }, (_, index) => `2026-03-${String(index + 1).padStart(2, '0')}`)
    const records: StoredRecord[] = dates.flatMap((date, index) => [
      measurement(`m${index}`, date, 60 + index * 5),
      { id: `demo-d${index}`, kind: 'daily', data: { date, energy: index + 1, mood: 3 }, createdAt: `${date}T13:00:00.000Z`, isDemo: true },
    ])
    expect(generateSignalContextInsights(records)).toEqual([])
  })

  it('correlates same-day weight entries as optional context', () => {
    const dates = Array.from({ length: 10 }, (_, index) => `2026-03-${String(index + 1).padStart(2, '0')}`)
    const records: StoredRecord[] = dates.flatMap((date, index) => [
      measurement(`m${index}`, date, 60 + index * 5),
      { id: `w${index}`, kind: 'weight', data: { date, kilograms: 60 + index }, createdAt: `${date}T13:00:00.000Z`, isDemo: false },
    ])
    const insight = generateSignalContextInsights(records).find((item) => item.metric === 'Pulse' && item.context === 'logged weight')
    expect(insight?.correlation).toBeGreaterThan(0.99)
    expect(insight?.confidenceInterval?.lower).toBeGreaterThan(0)
  })

  it('summarizes signal and self-entered weight by estimated phase after repeated observations across two cycles', () => {
    const records: StoredRecord[] = [
      ...['2026-03-01', '2026-03-29', '2026-04-26'].map((startDate, index) => ({ id: `p${index}`, kind: 'period' as const, data: { startDate }, createdAt: `${startDate}T00:00:00.000Z`, isDemo: false })),
    ]
    const dates = ['2026-03-06', '2026-03-07', '2026-03-08', '2026-04-03', '2026-04-04', '2026-04-05', '2026-03-20', '2026-03-21', '2026-03-22', '2026-04-17', '2026-04-18', '2026-04-19']
    dates.forEach((date, index) => {
      const isLuteal = date === '2026-03-20' || date === '2026-03-21' || date === '2026-03-22' || date === '2026-04-17' || date === '2026-04-18' || date === '2026-04-19'
      records.push(measurement(`signal-${index}`, date, isLuteal ? 78 : 68))
      records.push({ id: `weight-${index}`, kind: 'weight', data: { date, kilograms: isLuteal ? 72 : 70 }, createdAt: `${date}T13:00:00.000Z`, isDemo: false })
    })

    const insight = generateCycleWeightSignalInsights(records).find((item) => item.metric === 'Pulse')
    expect(insight?.context).toBe('estimated cycle phase + logged weight')
    expect(insight?.summary).toContain('70.0 kg logged')
    expect(insight?.summary).toContain('72.0 kg logged')
    expect(insight?.limitation).toContain('does not diagnose obesity')
  })

  it('does not compare cycle phases when readings come from only one cycle', () => {
    const records: StoredRecord[] = [
      ...['2026-03-01', '2026-03-29'].map((startDate, index) => ({ id: `p${index}`, kind: 'period' as const, data: { startDate }, createdAt: `${startDate}T00:00:00.000Z`, isDemo: false })),
      ...['2026-03-06', '2026-03-07', '2026-03-08', '2026-03-20', '2026-03-21', '2026-03-22'].flatMap((date, index) => [
        measurement(`signal-${index}`, date, index < 3 ? 68 : 78),
        { id: `weight-${index}`, kind: 'weight' as const, data: { date, kilograms: index < 3 ? 70 : 72 }, createdAt: `${date}T13:00:00.000Z`, isDemo: false },
      ]),
    ]
    expect(generateCycleWeightSignalInsights(records)).toEqual([])
  })

  it('does not let demo-only weight or period records produce cycle-weight insights', () => {
    const dates = ['2026-03-06', '2026-03-07', '2026-03-08', '2026-04-03', '2026-04-04', '2026-04-05', '2026-03-20', '2026-03-21', '2026-03-22', '2026-04-17', '2026-04-18', '2026-04-19']
    const records: StoredRecord[] = [
      ...['2026-03-01', '2026-03-29', '2026-04-26'].map((startDate, index) => ({ id: `demo-period-${index}`, kind: 'period' as const, data: { startDate }, createdAt: `${startDate}T00:00:00.000Z`, isDemo: true })),
      ...dates.flatMap((date, index) => [
        measurement(`demo-signal-${index}`, date, 70, true),
        { id: `demo-weight-${index}`, kind: 'weight' as const, data: { date, kilograms: 72 }, createdAt: `${date}T13:00:00.000Z`, isDemo: true },
      ]),
    ]
    expect(generateCycleWeightSignalInsights(records)).toEqual([])
  })
})
