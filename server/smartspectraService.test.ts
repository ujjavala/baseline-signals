import { describe, expect, it } from 'vitest'
import { extractBreathingTrace, extractPressureTrace, extractSmartSpectraSamples } from './smartspectraService'

describe('SmartSpectra metric mapping', () => {
  it('maps vendor pulse, HRV RMSSD, and breathing rate with their documented units and confidence', () => {
    const timestampUs = Date.parse('2026-12-18T12:00:00.000Z') * 1000
    const samples = extractSmartSpectraSamples({
      cardio: {
        pulseRate: [{ value: 68, stable: true, confidence: 82, timestamp: timestampUs }],
        hrv: [{ rmssd: 34.5, meanNn: 880, sdnn: 27.1, baevsky: 95, stable: true, confidence: 76, timestamp: timestampUs }],
      },
      breathing: { rate: [{ value: 14, stable: false, confidence: 42, timestamp: timestampUs }] },
    }, timestampUs)

    expect(samples).toEqual([
      { metric: 'pulse', value: 68, unit: 'bpm', measuredAt: '2026-12-18T12:00:00.000Z', stable: true, confidence: 82 },
      { metric: 'hrv', value: 34.5, unit: 'ms', measuredAt: '2026-12-18T12:00:00.000Z', stable: true, confidence: 76, hrvDetails: { meanNn: 880, sdnn: 27.1, baevsky: 95 } },
      { metric: 'breathing', value: 14, unit: 'breaths/min', measuredAt: '2026-12-18T12:00:00.000Z', stable: false, confidence: 42 },
    ])
  })

  it('ignores absent, zero, non-finite, and unsupported metric samples', () => {
    expect(extractSmartSpectraSamples({ cardio: { pulseRate: [{ value: 0 }] }, breathing: { rate: [{ value: Number.NaN }] } }, 1)).toEqual([])
    const timestampUs = Date.parse('2026-12-18T12:00:00.000Z') * 1000
    expect(extractSmartSpectraSamples({ cardio: { hrv: [{ rmssd: 30, meanNn: 0, sdnn: Number.NaN, baevsky: 95 }] } }, timestampUs)).toEqual([
      { metric: 'hrv', value: 30, unit: 'ms', measuredAt: '2026-12-18T12:00:00.000Z', stable: false, hrvDetails: { baevsky: 95 } },
    ])
  })

  it('keeps EDA opt-in and extracts recent chest and abdomen trace samples', () => {
    const timestampUs = Date.parse('2026-12-18T12:00:00.000Z') * 1000
    const payload = {
      cardio: { arterialPressureTrace: [{ value: 0.1, stable: true, confidence: 60, timestamp: timestampUs }] },
      eda: { trace: [{ value: 0, stable: true, timestamp: timestampUs }] },
      breathing: {
        upperTrace: [
          { value: 0.3, stable: true, timestamp: timestampUs - 1_000_000 },
          { value: 0.4, stable: true, timestamp: timestampUs },
        ],
        lowerTrace: [{ value: -0.2, stable: true, timestamp: timestampUs }],
      },
    }
    expect(extractSmartSpectraSamples(payload, timestampUs)).toEqual([])
    expect(extractSmartSpectraSamples(payload, timestampUs, true)).toEqual([
      { metric: 'eda', value: 0, unit: 'not documented', measuredAt: '2026-12-18T12:00:00.000Z', stable: true },
    ])
    expect(extractBreathingTrace(payload, timestampUs)).toEqual([
      { at: '2026-12-18T11:59:59.000Z', chest: 0.3 },
      { at: '2026-12-18T12:00:00.000Z', chest: 0.4, abdomen: -0.2 },
    ])
    expect(extractPressureTrace(payload, timestampUs)).toEqual([
      { at: '2026-12-18T12:00:00.000Z', value: 0.1 },
    ])
  })
})