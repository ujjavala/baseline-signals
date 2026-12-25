import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const sdk = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => void>(),
  stopAsync: vi.fn(async () => undefined),
  destroy: vi.fn(async () => undefined),
}))
const createSdkMeasurementRecord = vi.hoisted(() => vi.fn((data: unknown) => ({ record: { id: 'saved', kind: 'measurement', data, createdAt: '2026-12-25T00:00:00.000Z', isDemo: false } })))

vi.mock('./recordsService', () => ({ createSdkMeasurementRecord }))
vi.mock('@smartspectra/node-sdk', () => ({
  SmartSpectraSDK: class {
    on(event: string, handler: (...args: unknown[]) => void) { sdk.handlers.set(event, handler); return this }
    useCamera() { return this }
    start() {}
    stopAsync = sdk.stopAsync
    destroy = sdk.destroy
  },
  CameraSelection: { default: { kind: 'default' } },
  ProcessingStatus: { kError: 5 },
  SmartSpectraLogLevel: { kError: 3 },
  breathingMetrics: [],
  cardioMetrics: [],
  decodeMetrics: () => ({ cardio: { pulseRate: [{ value: 68, stable: true, confidence: 80 }] } }),
}))

import { smartSpectraService } from './smartspectraService'

const start = () => smartSpectraService.start(true, smartSpectraService.consentVersion)
const emitStablePulse = () => sdk.handlers.get('metrics')!(Buffer.alloc(0), Date.now() * 1000)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('PRESAGE_API_KEY', 'test-key')
  vi.clearAllMocks()
})
afterEach(async () => {
  const session = smartSpectraService.status().session
  if (session) await smartSpectraService.stop(session.id, false)
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

it('releases the camera at the limit and keeps stable readings until the user saves', async () => {
  const { id } = await start()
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
