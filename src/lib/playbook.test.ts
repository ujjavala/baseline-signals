import { describe, expect, it } from 'vitest'
import { recommendPlaybookAction } from './playbook'
import type { MeasurementRecord } from './readings'
import type { StoredRecord } from '../types'

const patternKey = 'v1|pulse:1|hrv:1'
const records: StoredRecord[] = Array.from({ length: 10 }, (_, index) => {
  const day = String(index + 1).padStart(2, '0')
  return [
    { id: `pulse-${day}`, kind: 'measurement', isDemo: false, createdAt: `2026-12-${day}T12:00:00.000Z`, data: { metric: 'pulse', value: 70, unit: 'bpm', stable: true, measuredAt: `2026-12-${day}T12:00:00.000Z` } },
    { id: `hrv-${day}`, kind: 'measurement', isDemo: false, createdAt: `2026-12-${day}T12:00:00.000Z`, data: { metric: 'hrv', value: 50, unit: 'ms', stable: true, measuredAt: `2026-12-${day}T12:00:00.000Z` } },
  ] as unknown as StoredRecord[]
}).flat()

const currentReadings = [
  { id: 'pulse-current', kind: 'measurement', isDemo: false, createdAt: '2026-12-11T12:00:00.000Z', data: { metric: 'pulse', value: 80, unit: 'bpm', stable: true, measuredAt: '2026-12-11T12:00:00.000Z' } },
  { id: 'hrv-current', kind: 'measurement', isDemo: false, createdAt: '2026-12-11T12:00:00.000Z', data: { metric: 'hrv', value: 40, unit: 'ms', stable: true, measuredAt: '2026-12-11T12:00:00.000Z' } },
] as unknown as MeasurementRecord[]

function feedback(id: string, date: string, helpfulness: 'helpful' | 'not-helpful' | 'unsure', options: { key?: string; action?: 'paced-breathing' | 'quiet-pause'; demo?: boolean; createdAt?: string } = {}): StoredRecord {
  return {
    id,
    kind: 'playbookFeedback',
    isDemo: options.demo ?? false,
    createdAt: options.createdAt ?? `${date}T12:00:00.000Z`,
    data: {
      date,
      patternKey: options.key ?? patternKey,
      patternKind: 'activated',
      action: options.action ?? 'paced-breathing',
      helpfulness,
    },
  } as StoredRecord
}

describe('personal playbook recommendations', () => {
  it('requires three distinct earlier helpful days for the exact signal pattern', () => {
    const twoDays = [feedback('a', '2026-12-01', 'helpful'), feedback('b', '2026-12-02', 'helpful')]
    expect(recommendPlaybookAction(currentReadings, [...records, ...twoDays])).toBeUndefined()

    const threeDays = [...twoDays, feedback('c', '2026-12-03', 'helpful')]
    expect(recommendPlaybookAction(currentReadings, [...records, ...threeDays])).toMatchObject({
      action: { id: 'paced-breathing', label: 'Paced breathing' },
      helpfulDays: 3,
      patternKey,
      patternKind: 'activated',
    })
  })

  it('does not count duplicate dates, other patterns, demo feedback, or today', () => {
    const feedbackRows = [
      feedback('a', '2026-12-01', 'helpful'),
      feedback('a-duplicate', '2026-12-01', 'helpful', { createdAt: '2026-12-01T13:00:00.000Z' }),
      feedback('b', '2026-12-02', 'helpful'),
      feedback('different-pattern', '2026-12-03', 'helpful', { key: 'v1|pulse:1|hrv:-1' }),
      feedback('demo', '2026-12-04', 'helpful', { demo: true }),
      feedback('today', '2026-12-11', 'helpful'),
    ]
    expect(recommendPlaybookAction(currentReadings, [...records, ...feedbackRows])).toBeUndefined()
  })

  it('lets the latest same-day response override earlier feedback', () => {
    const feedbackRows = [
      feedback('a', '2026-12-01', 'helpful'),
      feedback('a-latest', '2026-12-01', 'not-helpful', { createdAt: '2026-12-01T13:00:00.000Z' }),
      feedback('b', '2026-12-02', 'helpful'),
      feedback('c', '2026-12-03', 'helpful'),
    ]
    expect(recommendPlaybookAction(currentReadings, [...records, ...feedbackRows])).toBeUndefined()
  })

  it('suppresses an older suggestion after a newer not-helpful response', () => {
    const feedbackRows = [
      feedback('a', '2026-12-01', 'helpful'),
      feedback('b', '2026-12-02', 'helpful'),
      feedback('c', '2026-12-03', 'helpful'),
      feedback('d', '2026-12-04', 'not-helpful'),
    ]
    expect(recommendPlaybookAction(currentReadings, [...records, ...feedbackRows])).toBeUndefined()
  })

  it('does not recommend for a mixed signal pattern', () => {
    const mixedReadings = [currentReadings[0], { ...currentReadings[1], data: { ...currentReadings[1].data, value: 60 } }] as MeasurementRecord[]
    const feedbackRows = [
      feedback('a', '2026-12-01', 'helpful'),
      feedback('b', '2026-12-02', 'helpful'),
      feedback('c', '2026-12-03', 'helpful'),
    ]
    expect(recommendPlaybookAction(mixedReadings, [...records, ...feedbackRows])).toBeUndefined()
  })
})