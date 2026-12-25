import { randomUUID } from 'node:crypto'
import type { RecordData, StoredRecord } from '../src/types'
import { encodeCameraPreviewBmp } from './cameraPreview'
import { createSdkMeasurementRecord, createSmartSpectraBreathingSessionRecord } from './recordsService'

type MetricName = 'pulse' | 'hrv' | 'breathing' | 'eda'
type HrvDetails = { meanNn?: number; sdnn?: number; baevsky?: number }
type Measurement = {
  value?: number
  stable?: boolean
  confidence?: number
  timestamp?: number | { toNumber: () => number }
  rmssd?: number
  meanNn?: number
  sdnn?: number
  baevsky?: number
}
type MetricsPayload = {
  cardio?: { pulseRate?: Measurement[]; arterialPressureTrace?: Measurement[]; hrv?: Measurement[] }
  breathing?: { rate?: Measurement[]; upperTrace?: Measurement[]; lowerTrace?: Measurement[] }
  eda?: { trace?: Measurement[] }
  face?: { expression?: Array<{ stable?: boolean; timestamp?: Measurement['timestamp']; scores?: Array<{ type?: number; confidence?: number }> }> }
}
type SessionMeasurement = {
  metric: MetricName
  value: number
  unit: string
  measuredAt: string
  stable: boolean
  confidence?: number
  hrvDetails?: HrvDetails
}
type BreathingTracePoint = { at: string; chest?: number; abdomen?: number }
type ExpressionScore = { label: string; score: number }
type LiveExpression = { at: string; stable: boolean; scores: ExpressionScore[] }
type Session = {
  id: string
  sdk: InstanceType<typeof import('@smartspectra/node-sdk').SmartSpectraSDK>
  status: 'running' | 'stopping' | 'error' | 'timed-out'
  validationHint: string | null
  error: string | null
  preview: Buffer | null
  lastPreviewAt: number
  latest: Map<MetricName, SessionMeasurement>
  stable: Map<MetricName, SessionMeasurement>
  breathingTrace: Map<string, BreathingTracePoint>
  pressureTrace: Map<string, { at: string; value: number }>
  expression: LiveExpression | null
  includeEda: boolean
  includeExpressions: boolean
  includePressureTrace: boolean
  startedAt: string
  consentedAt: string
  consentVersion: string
  timeout: ReturnType<typeof setTimeout>
  teardown: Promise<void> | null
  closing: boolean
}

const consentVersion = '2026-12-25-v2'
const sessionLimitMs = 120_000
const previewIntervalMs = 500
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
  session.preview = null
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
  if (typeof rawValue !== 'number' || !Number.isFinite(rawValue) || (metric !== 'eda' && rawValue <= 0)) return null
  const timestamp = sample.timestamp ?? fallbackTimestampUs
  const measuredAt = new Date(toMilliseconds(timestamp)).toISOString()
  const hrvDetails: HrvDetails = {}
  if (metric === 'hrv') {
    if (typeof sample.meanNn === 'number' && Number.isFinite(sample.meanNn) && sample.meanNn > 0) hrvDetails.meanNn = sample.meanNn
    if (typeof sample.sdnn === 'number' && Number.isFinite(sample.sdnn) && sample.sdnn > 0) hrvDetails.sdnn = sample.sdnn
    if (typeof sample.baevsky === 'number' && Number.isFinite(sample.baevsky) && sample.baevsky > 0) hrvDetails.baevsky = sample.baevsky
  }
  return {
    metric,
    value: rawValue,
    unit: metric === 'pulse' ? 'bpm' : metric === 'hrv' ? 'ms' : metric === 'breathing' ? 'breaths/min' : 'not documented',
    measuredAt,
    stable: sample.stable === true,
    ...(typeof sample.confidence === 'number' && Number.isFinite(sample.confidence)
      ? { confidence: sample.confidence }
      : {}),
    ...(Object.keys(hrvDetails).length ? { hrvDetails } : {}),
  }
}

export function extractSmartSpectraSamples(payload: MetricsPayload, timestampUs: number, includeEda = false) {
  return [
    normalizeSample('pulse', lastMeasurement(payload.cardio?.pulseRate), timestampUs),
    normalizeSample('hrv', lastMeasurement(payload.cardio?.hrv), timestampUs),
    normalizeSample('breathing', lastMeasurement(payload.breathing?.rate), timestampUs),
    ...(includeEda ? [normalizeSample('eda', lastMeasurement(payload.eda?.trace), timestampUs)] : []),
  ].filter((sample): sample is SessionMeasurement => sample !== null)
}

export function extractBreathingTrace(payload: MetricsPayload, timestampUs: number) {
  const points = new Map<string, BreathingTracePoint>()
  for (const [samples, field] of [[payload.breathing?.upperTrace, 'chest'], [payload.breathing?.lowerTrace, 'abdomen']] as const) {
    for (const sample of samples ?? []) {
      if (typeof sample.value !== 'number' || !Number.isFinite(sample.value)) continue
      const at = new Date(toMilliseconds(sample.timestamp ?? timestampUs)).toISOString()
      const point = points.get(at) ?? { at }
      points.set(at, { ...point, [field]: sample.value })
    }
  }
  return [...points.values()]
}

export function extractPressureTrace(payload: MetricsPayload, timestampUs: number) {
  return (payload.cardio?.arterialPressureTrace ?? []).flatMap((sample) => {
    if (typeof sample.value !== 'number' || !Number.isFinite(sample.value)) return []
    return [{ at: new Date(toMilliseconds(sample.timestamp ?? timestampUs)).toISOString(), value: sample.value }]
  })
}

const expressionLabels: Record<number, string> = {
  0: 'Unspecified', 1: 'Angry', 2: 'Contempt', 3: 'Disgust',
  4: 'Fear', 5: 'Happy', 6: 'Neutral', 7: 'Sad', 8: 'Surprise',
}

function normalizeExpression(expression: (NonNullable<MetricsPayload['face']>['expression'] extends Array<infer T> | undefined ? T : never) | undefined, fallbackTimestampUs: number): LiveExpression | null {
  if (!expression) return null
  const at = new Date(toMilliseconds(expression.timestamp ?? fallbackTimestampUs)).toISOString()
  const scores = (expression.scores ?? []).flatMap((item) => {
    const label = typeof item.type === 'number' ? expressionLabels[item.type] : undefined
    return label && typeof item.confidence === 'number' && Number.isFinite(item.confidence) && item.confidence >= 0 && item.confidence <= 100
      ? [{ label, score: item.confidence }]
      : []
  }).sort((a, b) => b.score - a.score)
  return { at, stable: expression.stable === true, scores }
}

function snapshot(session: Session) {
  return {
    id: session.id,
    status: session.status,
    validationHint: session.validationHint,
    error: session.error,
    measurements: [...session.latest.values()],
    breathingTrace: [...session.breathingTrace.values()],
    pressureTrace: session.includePressureTrace ? [...session.pressureTrace.values()] : [],
    expression: session.includeExpressions ? session.expression : null,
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

  async start(consented: boolean, requestedConsentVersion: unknown, options: { includeEda?: boolean; includeExpressions?: boolean; includePressureTrace?: boolean } = {}) {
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
    const includeEda = options.includeEda === true
    const includeExpressions = options.includeExpressions === true
    const includePressureTrace = options.includePressureTrace === true

    let session: Session | null = null
    try {
      const { SmartSpectraSDK, CameraSelection, ProcessingStatus, MetricType, breathingMetrics, edaMetrics, decodeMetrics, SmartSpectraLogLevel } = await import('@smartspectra/node-sdk')
      const sdk = new SmartSpectraSDK({
        apiKey,
        requestedMetrics: [
          ...breathingMetrics,
          MetricType.PULSE_RATE,
          MetricType.HRV,
          ...(includeEda ? edaMetrics : []),
          ...(includeExpressions ? [MetricType.EXPRESSIONS] : []),
          ...(includePressureTrace ? [MetricType.ARTERIAL_PRESSURE_TRACE] : []),
        ],
        enableTelemetry: false,
        logLevel: SmartSpectraLogLevel.kError,
      })
      session = {
        id: randomUUID(),
        sdk,
        status: 'running',
        validationHint: null,
        error: null,
        preview: null,
        lastPreviewAt: 0,
        latest: new Map(),
        stable: new Map(),
        breathingTrace: new Map(),
        pressureTrace: new Map(),
        expression: null,
        includeEda,
        includeExpressions,
        includePressureTrace,
        startedAt: new Date().toISOString(),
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
          const payload = decoded as MetricsPayload
          for (const sample of extractSmartSpectraSamples(payload, timestampUs, session!.includeEda)) {
            session!.latest.set(sample.metric, sample)
            if (sample.stable) session!.stable.set(sample.metric, sample)
          }
          for (const point of extractBreathingTrace(payload, timestampUs)) {
            const existing = session!.breathingTrace.get(point.at)
            session!.breathingTrace.set(point.at, { ...existing, ...point })
            if (session!.breathingTrace.size > 120) {
              const oldest = session!.breathingTrace.keys().next().value
              if (oldest) session!.breathingTrace.delete(oldest)
            }
          }
          if (session!.includePressureTrace) {
            for (const point of extractPressureTrace(payload, timestampUs)) {
              session!.pressureTrace.set(point.at, point)
              if (session!.pressureTrace.size > 120) {
                const oldest = session!.pressureTrace.keys().next().value
                if (oldest) session!.pressureTrace.delete(oldest)
              }
            }
          }
          if (session!.includeExpressions) {
            const expression = normalizeExpression(payload.face?.expression?.at(-1), timestampUs)
            if (expression) session!.expression = expression
          }
        } catch {
          session!.error = 'SmartSpectra returned a reading Baseline could not decode.'
        }
      })
      sdk.on('validationStatus', (_code, _timestampUs, hint) => { session!.validationHint = hint || null })
      sdk.on('videoOutput', (buffer, width, height, stride, pixelFormat) => {
        const now = Date.now()
        if (now - session!.lastPreviewAt < previewIntervalMs) return
        session!.lastPreviewAt = now
        try {
          session!.preview = encodeCameraPreviewBmp({ buffer, width, height, stride, pixelFormat })
        } catch {
          session!.preview = null
        }
      })
      sdk.on('error', (code, message, retryable) => {
        session!.status = 'error'
        session!.error = message
          ? `SmartSpectra session error (${code}): ${message}${retryable ? ' You can start a fresh session after checking the camera setup.' : ''}`
          : `SmartSpectra session error (${code}). Check camera access, network connectivity, and API-key permissions.`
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

  preview(sessionId: string) {
    if (!activeSession || activeSession.id !== sessionId || !['running', 'error'].includes(activeSession.status)) return null
    return activeSession.preview ? Buffer.from(activeSession.preview) : null
  },

  async stop(sessionId: string, save: boolean | 'breathingSession', persist = true) {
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
      let sessionRecord: Extract<StoredRecord, { kind: 'breathingSession' }> | undefined
      if (save === 'breathingSession') {
        const sessionInput = {
          startedAt: session.startedAt,
          finishedAt: new Date().toISOString(),
          consentedAt: session.consentedAt,
          consentVersion: session.consentVersion,
          ...(session.validationHint ? { validationHint: session.validationHint.slice(0, 200) } : {}),
          readings: [...session.latest.values()].map(({ metric, value, unit, measuredAt, stable, confidence, hrvDetails }) => ({
            metric,
            value,
            unit,
            measuredAt,
            stable,
            ...(confidence === undefined ? {} : { confidence }),
            ...(hrvDetails ? { hrvDetails } : {}),
          })),
        }
        const result = persist
          ? createSmartSpectraBreathingSessionRecord(sessionInput)
          : createSmartSpectraBreathingSessionRecord(sessionInput, false)
        if ('error' in result) throw new Error(result.error)
        sessionRecord = result.record
      } else if (save) {
        for (const sample of session.stable.values()) {
          const explanation = sample.metric === 'eda'
            ? 'An EDA Proxy value returned by SmartSpectra. The SDK documentation does not specify a unit.'
            : sample.metric === 'hrv'
              ? 'A SmartSpectra HRV observation. RMSSD is shown as the primary value; additional SDK HRV fields are retained.'
              : sample.metric === 'breathing'
                ? 'A camera-based SmartSpectra breathing-rate observation.'
                : 'A camera-based SmartSpectra pulse-rate observation.'
          const limitations = sample.metric === 'eda'
            ? 'EDA Proxy relates to autonomic activity; it cannot identify emotion or cause, and its unit is not documented.'
            : sample.metric === 'hrv'
              ? 'Not a diagnosis or psychological stress measure. HRV generally needs a 60-second window; stability/confidence do not guarantee individual accuracy.'
              : sample.metric === 'breathing'
                ? 'Not a clinical respiratory assessment. Breathing rate generally needs a 30-second window; stability/confidence do not guarantee individual accuracy.'
                : 'Not a diagnosis or medical measurement. Stability and confidence do not guarantee accuracy for an individual.'
          const measurementInput = {
            ...sample,
            source: 'presage-smartspectra',
            quality: 'stable',
            explanation,
            limitations,
            confidence: sample.confidence,
            stable: sample.stable,
            hrvDetails: sample.hrvDetails,
            consentedAt: session.consentedAt,
            consentVersion: session.consentVersion,
          } satisfies RecordData<'measurement'>
          const result = persist ? createSdkMeasurementRecord(measurementInput) : createSdkMeasurementRecord(measurementInput, false)
          if (result.record) saved.push(result.record)
        }
      }
      return { sessionId, saved: sessionRecord?.data.readings.length ?? saved.length, records: saved, ...(sessionRecord ? { sessionRecord } : {}) }
    } finally {
      if (activeSession?.id === sessionId) activeSession = null
    }
  },

  async shutdown() {
    if (activeSession) await releaseCamera(activeSession)
  },
}