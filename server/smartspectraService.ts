import { randomUUID } from 'node:crypto'
import type { RecordData, StoredRecord } from '../src/types'
import { createSdkMeasurementRecord } from './recordsService'

type MetricName = 'pulse' | 'hrv' | 'breathing'
type Measurement = {
  value?: number
  stable?: boolean
  confidence?: number
  timestamp?: number | { toNumber: () => number }
  rmssd?: number
}
type MetricsPayload = {
  cardio?: { pulseRate?: Measurement[]; hrv?: Measurement[] }
  breathing?: { rate?: Measurement[] }
}
type SessionMeasurement = {
  metric: MetricName
  value: number
  unit: string
  measuredAt: string
  stable: boolean
  confidence?: number
}
type Session = {
  id: string
  sdk: InstanceType<typeof import('@smartspectra/node-sdk').SmartSpectraSDK>
  status: 'running' | 'stopping' | 'error' | 'timed-out'
  validationHint: string | null
  error: string | null
  latest: Map<MetricName, SessionMeasurement>
  stable: Map<MetricName, SessionMeasurement>
  consentedAt: string
  consentVersion: string
  timeout: ReturnType<typeof setTimeout>
  teardown: Promise<void> | null
  closing: boolean
}

const consentVersion = '2026-12-18'
const sessionLimitMs = 120_000
let activeSession: Session | null = null

function releaseCamera(session: Session) {
  session.teardown ??= (async () => {
    clearTimeout(session.timeout)
    try { await session.sdk.stopAsync() } catch { /* destroy still releases the pipeline */ }
    try { await session.sdk.destroy() } catch { /* cleanup is best-effort */ }
  })()
  return session.teardown
}

// Capture ends at the limit, but stable readings wait in memory for the user to save or discard.
async function expireSession(session: Session) {
  session.status = 'stopping'
  await releaseCamera(session)
  if (!session.closing) session.status = 'timed-out'
}

function isSupportedPlatform() {
  return (process.platform === 'darwin' && process.arch === 'arm64')
    || (process.platform === 'linux' && (process.arch === 'x64' || process.arch === 'arm64'))
    || (process.platform === 'win32' && process.arch === 'x64')
}

function toMilliseconds(timestamp: Measurement['timestamp']) {
  if (typeof timestamp === 'number') return timestamp / 1000
  if (timestamp && typeof timestamp.toNumber === 'function') return timestamp.toNumber() / 1000
  return Date.now()
}

function lastMeasurement(items: Measurement[] | undefined) {
  return items?.at(-1)
}

function normalizeSample(metric: MetricName, sample: Measurement | undefined, fallbackTimestampUs: number): SessionMeasurement | null {
  if (!sample) return null
  const rawValue = metric === 'hrv' ? sample.rmssd : sample.value
  if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || rawValue <= 0) return null
  const timestamp = sample.timestamp ?? fallbackTimestampUs
  const measuredAt = new Date(toMilliseconds(timestamp)).toISOString()
  return {
    metric,
    value: rawValue,
    unit: metric === 'pulse' ? 'bpm' : metric === 'hrv' ? 'ms' : 'breaths/min',
    measuredAt,
    stable: sample.stable === true,
    ...(typeof sample.confidence === 'number' && Number.isFinite(sample.confidence)
      ? { confidence: sample.confidence }
      : {}),
  }
}

export function extractSmartSpectraSamples(payload: MetricsPayload, timestampUs: number) {
  return [
    normalizeSample('pulse', lastMeasurement(payload.cardio?.pulseRate), timestampUs),
    normalizeSample('hrv', lastMeasurement(payload.cardio?.hrv), timestampUs),
    normalizeSample('breathing', lastMeasurement(payload.breathing?.rate), timestampUs),
  ].filter((sample): sample is SessionMeasurement => sample !== null)
}

function snapshot(session: Session) {
  return {
    id: session.id,
    status: session.status,
    validationHint: session.validationHint,
    error: session.error,
    measurements: [...session.latest.values()],
  }
}

export const smartSpectraService = {
  consentVersion,

  status() {
    return {
      configured: Boolean(process.env.PRESAGE_API_KEY?.trim()),
      supportedPlatform: isSupportedPlatform(),
      sdkVersion: '3.5.0',
      session: activeSession ? snapshot(activeSession) : null,
    }
  },

  async start(consented: boolean, requestedConsentVersion: unknown) {
    if (!consented || requestedConsentVersion !== consentVersion) {
      throw Object.assign(new Error('Current SmartSpectra consent is required before starting a session.'), { status: 400 })
    }
    if (activeSession?.status === 'timed-out' && !activeSession.closing) activeSession = null
    if (activeSession) {
      throw Object.assign(new Error('A SmartSpectra session is already active.'), { status: 409 })
    }
    const apiKey = process.env.PRESAGE_API_KEY?.trim()
    if (!apiKey) {
      throw Object.assign(new Error('SmartSpectra is not configured. Add PRESAGE_API_KEY to the server environment.'), { status: 503 })
    }
    if (!isSupportedPlatform()) {
      throw Object.assign(new Error('This OS and CPU architecture are not supported by the installed SmartSpectra Node SDK.'), { status: 501 })
    }

    let session: Session | null = null
    try {
      const { SmartSpectraSDK, CameraSelection, ProcessingStatus, breathingMetrics, cardioMetrics, decodeMetrics, SmartSpectraLogLevel } = await import('@smartspectra/node-sdk')
      const sdk = new SmartSpectraSDK({
        apiKey,
        requestedMetrics: [...breathingMetrics, ...cardioMetrics],
        enableTelemetry: false,
        logLevel: SmartSpectraLogLevel.kError,
      })
      session = {
        id: randomUUID(),
        sdk,
        status: 'running',
        validationHint: null,
        error: null,
        latest: new Map(),
        stable: new Map(),
        consentedAt: new Date().toISOString(),
        consentVersion,
        timeout: setTimeout(() => { void expireSession(session!) }, sessionLimitMs),
        teardown: null,
        closing: false,
      }
      activeSession = session
      sdk.on('metrics', (buffer, timestampUs) => {
        try {
          const decoded = decodeMetrics(buffer)
          if (!decoded || Buffer.isBuffer(decoded)) return
          for (const sample of extractSmartSpectraSamples(decoded as MetricsPayload, timestampUs)) {
            session!.latest.set(sample.metric, sample)
            if (sample.stable) session!.stable.set(sample.metric, sample)
          }
        } catch {
          session!.error = 'SmartSpectra returned a reading CycleWise could not decode.'
        }
      })
      sdk.on('validationStatus', (_code, _timestampUs, hint) => { session!.validationHint = hint || null })
      sdk.on('error', (code) => {
        session!.status = 'error'
        session!.error = `SmartSpectra session error (${code}). Check camera access, network connectivity, and API-key permissions.`
      })
      sdk.on('processingStatus', (status) => {
        if (status === ProcessingStatus.kError) {
          session!.status = 'error'
          session!.error ??= 'SmartSpectra stopped unexpectedly. Please try again.'
        }
      })
      sdk.useCamera(CameraSelection.default)
      sdk.start()
      return snapshot(session)
    } catch (error) {
      if (session) {
        clearTimeout(session.timeout)
        try { await session.sdk.destroy() } catch { /* cleanup is best-effort */ }
      }
      activeSession = null
      if (error && typeof error === 'object' && 'status' in error) throw error
      throw Object.assign(new Error('SmartSpectra could not start. Check camera availability, network connectivity, and API-key permissions.'), { status: 503 })
    }
  },

  get(sessionId: string) {
    if (!activeSession || activeSession.id !== sessionId) return null
    return snapshot(activeSession)
  },

  async stop(sessionId: string, save: boolean) {
    const session = activeSession
    if (!session || session.id !== sessionId) {
      throw Object.assign(new Error('SmartSpectra session was not found or has expired.'), { status: 404 })
    }
    if (session.closing) {
      throw Object.assign(new Error('This SmartSpectra session is already finishing.'), { status: 409 })
    }
    session.closing = true
    session.status = 'stopping'
    try {
      await releaseCamera(session)
      const saved: Extract<StoredRecord, { kind: 'measurement' }>[] = []
      if (save) {
        for (const sample of session.stable.values()) {
          const result = createSdkMeasurementRecord({
            ...sample,
            source: 'presage-smartspectra',
            quality: 'stable',
            explanation: 'A camera-based SmartSpectra observation. This is for general wellbeing reflection only.',
            limitations: 'Not a diagnosis or medical measurement. Stability and confidence do not guarantee accuracy for an individual.',
            confidence: sample.confidence,
            stable: sample.stable,
            consentedAt: session.consentedAt,
            consentVersion: session.consentVersion,
          } satisfies RecordData<'measurement'>)
          if (result.record) saved.push(result.record)
        }
      }
      return { sessionId, saved: saved.length, records: saved }
    } finally {
      if (activeSession?.id === sessionId) activeSession = null
    }
  },

  async shutdown() {
    if (activeSession) await releaseCamera(activeSession)
  },
}