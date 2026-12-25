import { describe, expect, it } from 'vitest'
import { formatDuration } from './format-duration'

describe('formatDuration', () => {
  it('formats short and long elapsed time without rounding short sessions up to a minute', () => {
    expect(formatDuration('2026-12-25T10:00:00.000Z', '2026-12-25T10:00:12.000Z')).toBe('12 sec')
    expect(formatDuration('2026-12-25T10:00:00.000Z', '2026-12-25T10:01:00.000Z')).toBe('1 min')
    expect(formatDuration('2026-12-25T10:00:00.000Z', '2026-12-25T10:01:12.000Z')).toBe('1 min 12 sec')
  })
})
