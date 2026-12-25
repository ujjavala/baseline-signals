import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const sdk = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => void>(),
  stopAsync: vi.fn(async () => undefined),
  destroy: vi.fn(async () => undefined),
  requestedMetrics: [] as number[],
  payload: { cardio: { pulseRate: [{ value: 68, stable: true, confidence: 80 }] } } as Record<string, unknown>,
}))
const createSdkMeasurementRecord = vi.hoisted(() => vi.fn((data: unknown) => ({ record: { id: 'saved', kind: 'measurement', data, createdAt: '2026-12-25T00:00:00.000Z', isDemo: false } })))
const createSmartSpectraBreathingSessionRecord = vi.hoisted(() => vi.fn((data: unknown) => ({ record: { id: 'breathing-session-saved', kind: 'breathingSession', data, createdAt: '2026-12-25T00:00:00.000Z', isDemo: false } })))

vi.mock('./recordsService', () => ({ createSdkMeasurementRecord, createSmartSpectraBreathingSessionRecord }))
vi.mock('@smartspectra/node-sdk', () => ({
  SmartSpectraSDK: class {
    constructor(options: { requestedMetrics: number[] }) { sdk.requestedMetrics = options.requestedMetrics }
    on(event: string, handler: (...args: unknown[]) => void) { sdk.handlers.set(event, handler); return this }
    useCamera() { return this }
    start() {}
    stopAsync = sdk.stopAsync
    destroy = sdk.destroy
  },
  CameraSelection: { default: { kind: 'default' } },
  ProcessingStatus: { kError: 5 },
  MetricType: { PULSE_RATE: 15, HRV: 17, EXPRESSIONS: 14, ARTERIAL_PRESSURE_TRACE: 16 },
  SmartSpectraLogLevel: { kError: 3 },
  breathingMetrics: [0, 1, 2],
  edaMetrics: [10],
  decodeMetrics: () => sdk.payload,
}))

import { smartSpectraService } from './smartspectraService'

const start = () => smartSpectraService.start(true, smartSpectraService.consentVersion)
const emitStablePulse = () => sdk.handlers.get('metrics')!(Buffer.alloc(0), Date.now() * 1000)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('PRESAGE_API_KEY', 'test-key')
  vi.clearAllMocks()
  sdk.requestedMetrics = []
  sdk.payload = { cardio: { pulseRate: [{ value: 68, stable: true, confidence: 80 }] } }
})
afterEach(async () => {
  const session = smartSpectraService.status().session
  if (session) await smartSpectraService.stop(session.id, false)
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

it('releases the camera at the limit and keeps stable readings until the user saves', async () => {
  const { id } = await start()
  expect(sdk.requestedMetrics).toEqual([0, 1, 2, 15, 17])
  emitStablePulse()
  await vi.advanceTimersByTimeAsync(120_000)

  expect(sdk.destroy).toHaveBeenCalledTimes(1)
  expect(smartSpectraService.get(id)?.status).toBe('timed-out')
  expect(createSdkMeasurementRecord).not.toHaveBeenCalled()

  expect((await smartSpectraService.stop(id, true)).saved).toBe(1)
  expect(sdk.destroy).toHaveBeenCalledTimes(1)
  expect(smartSpectraService.get(id)).toBeNull()
})

it('lets a new session replace a timed-out one without saving it', async () => {
  const first = await start()
  emitStablePulse()
  await vi.advanceTimersByTimeAsync(120_000)
  const second = await start()

  expect(second.id).not.toBe(first.id)
  expect(smartSpectraService.get(first.id)).toBeNull()
  expect(createSdkMeasurementRecord).not.toHaveBeenCalled()
})

it('saves once when two stop requests overlap', async () => {
  const { id } = await start()
  emitStablePulse()
  const results = await Promise.allSettled([smartSpectraService.stop(id, true), smartSpectraService.stop(id, true)])

  expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
  expect(createSdkMeasurementRecord).toHaveBeenCalledTimes(1)
})

it('discards readings when the session is cancelled', async () => {
  const { id } = await start()
  emitStablePulse()
  await smartSpectraService.stop(id, false)

  expect(sdk.destroy).toHaveBeenCalledTimes(1)
  expect(createSdkMeasurementRecord).not.toHaveBeenCalled()
})

it('saves the latest SDK samples to session history without adding them to personal-baseline measurements', async () => {
  const { id } = await start()
  const timestampUs = Date.parse('2026-12-25T12:00:00.000Z') * 1000
  sdk.payload = {
    cardio: {
      pulseRate: [{ value: 72, stable: false, confidence: 45, timestamp: timestampUs }],
      hrv: [{ rmssd: 31, stable: true, confidence: 74, timestamp: timestampUs }],
    },
    breathing: { rate: [{ value: 15, stable: false, confidence: 50, timestamp: timestampUs }] },
  }
  sdk.handlers.get('metrics')!(Buffer.alloc(0), timestampUs)

  const result = await smartSpectraService.stop(id, 'breathingSession')

  expect(result.saved).toBe(3)
  expect(result.records).toEqual([])
  expect(result.sessionRecord?.kind).toBe('breathingSession')
  expect(createSmartSpectraBreathingSessionRecord).toHaveBeenCalledWith(expect.objectContaining({
    readings: expect.arrayContaining([
      expect.objectContaining({ metric: 'pulse', value: 72, stable: false }),
      expect.objectContaining({ metric: 'hrv', value: 31, stable: true }),
      expect.objectContaining({ metric: 'breathing', value: 15, stable: false }),
    ]),
  }))
  expect(createSdkMeasurementRecord).not.toHaveBeenCalled()
})

it('requests core metrics by default and separately opts into EDA, expressions, and the relative arterial trace', async () => {
  const { id } = await smartSpectraService.start(true, smartSpectraService.consentVersion, { includeEda: true, includeExpressions: true, includePressureTrace: true })
  const timestampUs = Date.parse('2026-12-25T12:00:00.000Z') * 1000
  sdk.payload = {
    cardio: {
      pulseRate: [{ value: 68, stable: true, confidence: 80, timestamp: timestampUs }],
      arterialPressureTrace: [{ value: 0.1, stable: true, confidence: 60, timestamp: timestampUs }],
      hrv: [{ rmssd: 34, meanNn: 880, sdnn: 27, baevsky: 95, stable: true, confidence: 75, timestamp: timestampUs }],
    },
    breathing: {
      rate: [{ value: 14, stable: true, confidence: 70, timestamp: timestampUs }],
      upperTrace: [{ value: 0.4, stable: true, timestamp: timestampUs }],
      lowerTrace: [{ value: -0.2, stable: true, timestamp: timestampUs }],
    },
    eda: { trace: [{ value: 0, stable: true, timestamp: timestampUs }] },
    face: { expression: [{ stable: true, timestamp: timestampUs, scores: [{ type: 7, confidence: 70 }, { type: 6, confidence: 30 }] }] },
  }
  sdk.handlers.get('metrics')!(Buffer.alloc(0), timestampUs)

  expect(sdk.requestedMetrics).toEqual([0, 1, 2, 15, 17, 10, 14, 16])
  expect(smartSpectraService.get(id)?.breathingTrace).toEqual([
    { at: '2026-12-25T12:00:00.000Z', chest: 0.4, abdomen: -0.2 },
  ])
  expect(smartSpectraService.get(id)?.expression?.scores[0]).toEqual({ label: 'Sad', score: 70 })
  expect(smartSpectraService.get(id)?.pressureTrace).toEqual([{ at: '2026-12-25T12:00:00.000Z', value: 0.1 }])
  const result = await smartSpectraService.stop(id, true)
  expect(result.records.some((record) => record.data.metric === 'eda' && record.data.value === 0)).toBe(true)
  expect(result.saved).toBe(4)
  expect(createSdkMeasurementRecord).toHaveBeenCalledWith(expect.objectContaining({ metric: 'hrv', hrvDetails: { meanNn: 880, sdnn: 27, baevsky: 95 } }))
  expect(createSdkMeasurementRecord).not.toHaveBeenCalledWith(expect.objectContaining({ metric: 'expression' }))
})
