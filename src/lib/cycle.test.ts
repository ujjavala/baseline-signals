import { describe, expect, it } from 'vitest'
import { format, parseISO } from 'date-fns'
import { averageCycleLength, estimateCycle, estimatePhase, orderedPeriods, type PeriodRecord } from './cycle'

function period(id: string, startDate: string, endDate?: string): PeriodRecord {
  return { id, kind: 'period', data: { startDate, ...(endDate ? { endDate } : {}) }, createdAt: `${startDate}T00:00:00.000Z`, isDemo: false }
}

describe('cycle calculations', () => {
  it('sorts period starts and averages valid intervals', () => {
    const periods = [period('b', '2026-01-30'), period('a', '2026-01-01'), period('c', '2026-02-28')]
    expect(orderedPeriods(periods).map((item) => item.id)).toEqual(['a', 'b', 'c'])
    expect(averageCycleLength(periods)).toBe(29)
  })

  it('estimates cycle day, phase and next period from logged starts', () => {
    const periods = [period('a', '2026-01-01'), period('b', '2026-01-30'), period('c', '2026-02-28')]
    const estimate = estimateCycle(periods, parseISO('2026-03-03'))
    expect(estimate?.cycleDay).toBe(4)
    expect(estimate?.nextPeriod && format(estimate.nextPeriod, 'yyyy-MM-dd')).toBe('2026-03-29')
    expect(estimate?.phase).toBe('Menstrual')
  })

  it('keeps phase labels approximate and boundary-aware', () => {
    expect(estimatePhase(1, 28)).toBe('Menstrual')
    expect(estimatePhase(8, 28)).toBe('Follicular')
    expect(estimatePhase(14, 28)).toBe('Ovulation estimate')
    expect(estimatePhase(22, 28)).toBe('Luteal')
  })
})
