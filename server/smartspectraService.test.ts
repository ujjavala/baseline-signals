import { describe, expect, it } from 'vitest'
import { extractSmartSpectraSamples } from './smartspectraService'

describe('SmartSpectra metric mapping', () => {
  it('maps vendor pulse, HRV RMSSD, and breathing rate with their documented units and confidence', () => {
    const timestampUs = Date.parse('2026-12-18T12:00:00.000Z') * 1000
    const samples = extractSmartSpectraSamples({
      cardio: {
        pulseRate: [{ value: 68, stable: true, confidence: 82, timestamp: timestampUs }],
        hrv: [{ rmssd: 34.5, stable: true, confidence: 76, timestamp: timestampUs }],
      },
      breathing: { rate: [{ value: 14, stable: false, confidence: 42, timestamp: timestampUs }] },
    }, timestampUs)

    expect(samples).toEqual([
      { metric: 'pulse', value: 68, unit: 'bpm', measuredAt: '2026-12-18T12:00:00.000Z', stable: true, confidence: 82 },
      { metric: 'hrv', value: 34.5, unit: 'ms', measuredAt: '2026-12-18T12:00:00.000Z', stable: true, confidence: 76 },
      { metric: 'breathing', value: 14, unit: 'breaths/min', measuredAt: '2026-12-18T12:00:00.000Z', stable: false, confidence: 42 },
    ])
  })

  it('ignores absent, zero, non-finite, and unsupported metric samples', () => {
    expect(extractSmartSpectraSamples({ cardio: { pulseRate: [{ value: 0 }] }, breathing: { rate: [{ value: Number.NaN }] } }, 1)).toEqual([])
  })
})