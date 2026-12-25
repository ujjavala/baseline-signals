import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Camera, Check, CircleHelp, LockKeyhole, ShieldCheck, Wind } from 'lucide-react'
import { format } from 'date-fns'
import { Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { BodyStateCard } from '../../components/body-state'
import { PageHeader } from '../../components/layout'
import { SectionCard } from '../../components/content'
import { Button, Card } from '../../components/ui'
import { compareWithPersonalMean, formatReading, minimumBaselineReadings, type MeasurementRecord } from '../../lib/readings'
import { api } from '../../services/api'
import { useRecords } from '../../stores/records'

const consentVersion = '2026-12-25'
type FlowStep = 'introduction' | 'consent' | 'session' | 'complete'
type LiveMeasurement = { metric: 'pulse' | 'hrv' | 'breathing' | 'eda'; value: number; unit: string; stable: boolean; confidence?: number; hrvDetails?: { meanNn?: number; sdnn?: number; baevsky?: number } }
type BreathingTracePoint = { at: string; chest?: number; abdomen?: number }
type PressureTracePoint = { at: string; value: number }
type LiveExpression = { at: string; stable: boolean; scores: Array<{ label: string; score: number }> }
const metricLabels = { pulse: 'Pulse', hrv: 'HRV · RMSSD', breathing: 'Breathing rate', eda: 'EDA proxy' } as const
const coreMetrics = ['pulse', 'hrv', 'breathing'] as const

function isMissingSession(error: unknown) {
  return error instanceof Error && 'status' in error && error.status === 404
}

export function CheckInPage() {
  const [step, setStep] = useState<FlowStep>('introduction')
  const [consented, setConsented] = useState(false)
  const [adultConfirmed, setAdultConfirmed] = useState(false)
  const [includeEda, setIncludeEda] = useState(false)
  const [includeExpressions, setIncludeExpressions] = useState(false)
  const [includePressureTrace, setIncludePressureTrace] = useState(false)
  const [availability, setAvailability] = useState<{ configured: boolean; supportedPlatform: boolean } | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [measurements, setMeasurements] = useState<LiveMeasurement[]>([])
  const [breathingTrace, setBreathingTrace] = useState<BreathingTracePoint[]>([])
  const [pressureTrace, setPressureTrace] = useState<PressureTracePoint[]>([])
  const [expression, setExpression] = useState<LiveExpression | null>(null)
  const [validationHint, setValidationHint] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sessionStatus, setSessionStatus] = useState('running')
  const [savedReadings, setSavedReadings] = useState<MeasurementRecord[]>([])
  const [busy, setBusy] = useState(false)
  const [breathingGuide, setBreathingGuide] = useState(false)
  const refreshRecords = useRecords((state) => state.refresh)
  const mounted = useRef(false)
  const openSessionId = useRef<string | null>(null)

  useEffect(() => {
    mounted.current = true
    const releaseSession = () => {
      const id = openSessionId.current
      openSessionId.current = null
      if (id) void api.cancelSmartSpectra(id).catch(() => undefined)
    }
    window.addEventListener('pagehide', releaseSession)
    return () => {
      mounted.current = false
      window.removeEventListener('pagehide', releaseSession)
      releaseSession()
    }
  }, [])

  useEffect(() => {
    let active = true
    void api.smartSpectraStatus().then((status) => {
      if (active) setAvailability(status)
    }).catch(() => {
      if (active) setAvailability({ configured: false, supportedPlatform: false })
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (step !== 'session' || !sessionId || sessionStatus === 'timed-out' || sessionStatus === 'lost') return
    let active = true
    const poll = async () => {
      try {
        const status = await api.getSmartSpectraSession(sessionId)
        if (active) {
          setMeasurements(status.measurements)
          setBreathingTrace(status.breathingTrace ?? [])
          setPressureTrace(status.pressureTrace ?? [])
          setExpression(status.expression ?? null)
          setValidationHint(status.validationHint)
          setError(status.error)
          setSessionStatus(status.status)
        }
      } catch (pollError) {
        if (!active) return
        if (isMissingSession(pollError)) loseSession()
        else setError(pollError instanceof Error ? pollError.message : 'Could not read the active session.')
      }
    }
    void poll()
    const timer = window.setInterval(() => { void poll() }, 1000)
    return () => { active = false; window.clearInterval(timer) }
  }, [sessionId, sessionStatus, step])

  function loseSession() {
    openSessionId.current = null
    setBreathingTrace([])
    setPressureTrace([])
    setExpression(null)
    setValidationHint(null)
    setError('This session is no longer available, so nothing from it was saved. You can start a new check-in.')
    setSessionStatus('lost')
  }

  function resetFlow() {
    openSessionId.current = null
    setSessionId(null)
    setMeasurements([])
    setValidationHint(null)
    setError(null)
    setConsented(false)
    setAdultConfirmed(false)
    setIncludeEda(false)
    setIncludeExpressions(false)
    setIncludePressureTrace(false)
    setBreathingGuide(false)
    setBreathingTrace([])
    setPressureTrace([])
    setExpression(null)
    setStep('introduction')
  }

  async function startSession() {
    setBusy(true)
    setError(null)
    try {
      const session = await api.startSmartSpectra(consentVersion, { includeEda, includeExpressions, includePressureTrace })
      if (!mounted.current) {
        void api.cancelSmartSpectra(session.id).catch(() => undefined)
        return
      }
      openSessionId.current = session.id
      setSessionId(session.id)
      setSessionStatus('running')
      setValidationHint(null)
      setMeasurements([])
      setBreathingTrace([])
      setPressureTrace([])
      setExpression(null)
      setStep('session')
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Could not start SmartSpectra.')
    } finally { setBusy(false) }
  }

  async function stopSession() {
    if (!sessionId) return
    setBusy(true)
    openSessionId.current = null
    try {
      const result = await api.stopSmartSpectra(sessionId)
      setSavedReadings(result.records)
      setMeasurements([])
      setBreathingTrace([])
      setPressureTrace([])
      setExpression(null)
      await refreshRecords()
      setSessionId(null)
      setStep('complete')
    } catch (stopError) {
      if (isMissingSession(stopError)) loseSession()
      else {
        if (mounted.current) openSessionId.current = sessionId
        setError(stopError instanceof Error ? stopError.message : 'Could not save this session.')
      }
    } finally { setBusy(false) }
  }

  async function cancelSession() {
    if (!sessionId) return
    setBusy(true)
    try {
      await api.cancelSmartSpectra(sessionId)
      resetFlow()
    } catch (cancelError) {
      if (isMissingSession(cancelError)) resetFlow()
      else setError(cancelError instanceof Error ? cancelError.message : 'Could not cancel this session.')
    } finally { setBusy(false) }
  }

  const canStart = Boolean(availability?.configured && availability.supportedPlatform)
  return <>
    <PageHeader eyebrow="SMARTSPECTRA · CORE SIGNALS" title="Your SmartSpectra check-in" description="SmartSpectra is the core signal source for Baseline. Start a real SDK reading after reviewing the data notice and giving consent; no readings are simulated." />
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]"><Step active={step === 'introduction'} done={['consent', 'session', 'complete'].includes(step)}>1 · About</Step><span className="h-px flex-1 bg-[var(--line)]" /><Step active={step === 'consent'} done={['session', 'complete'].includes(step)}>2 · Consent</Step><span className="h-px flex-1 bg-[var(--line)]" /><Step active={step === 'session'} done={step === 'complete'}>3 · Measure</Step></div>
      {step === 'introduction' && <SectionCard title="Before you begin" description="Starting a check-in is the only point at which the local SDK will request camera access.">
        <div className="grid gap-3 sm:grid-cols-2"><Info icon={<Camera size={18} />} title="Camera use" text="The Node SDK captures from the machine running Baseline's local API. Presage's SDK privacy policy says camera images and video are processed on-device and are not sent to Presage." /><Info icon={<CircleHelp size={18} />} title="Purpose" text="Pulse, HRV and breathing-rate observations are for general wellbeing reflection only — never diagnosis, treatment or prediction." /><Info icon={<LockKeyhole size={18} />} title="Data sharing" text="Presage automatically sends derived measurements and session metadata for AI Insights; its policy says Anthropic helps generate them. This automatic processing cannot be disabled in the SDK." /><Info icon={<ShieldCheck size={18} />} title="Consent before capture" text="SmartSpectra is central to Baseline, and camera capture remains user-controlled. SDK telemetry summaries are disabled, but this does not disable AI Insights. Cancel stops capture without saving readings in Baseline." /></div>
        <p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">Baseline does not send your cycle, symptoms or wellbeing logs to Presage and does not display the SDK's generated AI Insights. Presage says it stores Insights requests/responses while the developer account is active and deletes them within 60 days after account closure; U.S. processing and other vendor terms may apply. Review <a className="underline" href="https://presagetech.com/legal/privacy-policy" target="_blank" rel="noreferrer">Presage's SmartSpectra SDK privacy policy</a>, <a className="underline" href="https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy" target="_blank" rel="noreferrer">telemetry documentation</a> and terms before proceeding.</p>
        <div className="mt-5 flex justify-end"><Button onClick={() => setStep('consent')}>Review consent</Button></div>
      </SectionCard>}
      {step === 'consent' && <SectionCard title="Consent and data notice" description="Starting begins an actual SDK session and may consume your Presage account allowance.">
        {!availability?.configured && <div className="mb-3 rounded-2xl bg-[#F8ECE5] p-4 text-xs leading-5 text-[#785541]">PRESAGE_API_KEY is not configured in the server environment. Add it to the ignored local .env file, then restart Baseline.</div>}
        {availability?.configured && !availability.supportedPlatform && <div className="mb-3 rounded-2xl bg-[#F8ECE5] p-4 text-xs leading-5 text-[#785541]">This operating system and CPU architecture are not supported by the installed SmartSpectra Node SDK.</div>}
        <div className="space-y-2 rounded-2xl bg-[var(--surface-soft)] p-4 text-xs leading-5 text-[var(--muted)]"><p>• The local Node SDK captures camera frames. Presage's published SDK privacy policy says images/video and face-derived signals stay on-device and are not sent to Presage.</p><p>• During each session, the SDK automatically sends requested derived measurements and session metadata to Presage for AI Insights involving Anthropic. This cannot be disabled; Baseline does not show the generated Insight responses.</p><p>• SDK telemetry summaries are disabled, but that does not disable authentication, model delivery or automatic Insights. No cycle, symptom, mood, sleep or activity history is sent by Baseline.</p><p>• Baseline saves only stable requested readings, with timestamp and consent version. Breathing/arterial traces and expression scores are session-only. Saved records remain in this local database until you delete them.</p><p>• HRV typically needs a 60-second window; breathing rate needs 30 seconds; EDA Proxy may take over 35 seconds to produce its first sample. These are general-wellbeing observations, not medical measurements or advice. Starting a session may use your Presage account allowance.</p></div>
        {error && <p role="alert" className="mt-3 rounded-xl bg-[#F8ECE5] p-3 text-xs text-[#785541]">{error}</p>}
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5">I confirm that I am 18 years of age or older. SmartSpectra must not be used by anyone under 18.</span></label>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={consented} onChange={(event) => setConsented(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5">I have read this notice and consent to camera capture, sending derived measurements to Presage for automatic AI Insights involving Anthropic, and saving stable readings in this local Baseline database for this session.</span></label>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={includeEda} onChange={(event) => setIncludeEda(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5"><strong>Optional EDA Proxy:</strong> request this additional camera-derived autonomic signal. Its unit is not documented; the first sample may take over 35 seconds. This requested signal may be included in automatic Presage Insights; stable readings are also saved locally. It cannot identify an emotion or its cause.</span></label>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={includeExpressions} onChange={(event) => setIncludeExpressions(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5"><strong>Optional facial-expression estimates:</strong> request only the SDK’s expression categories (unspecified, angry, contempt, disgust, fear, happy, neutral, sad and surprise). Scores remain on this device, appear only during this session and are not saved or sent to Presage. They describe visible expression, not mood or mental state; “frown” is not an SDK category.</span></label>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={includePressureTrace} onChange={(event) => setIncludePressureTrace(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5"><strong>Optional relative arterial waveform:</strong> show a unitless relative trace for this session only. It is not a blood-pressure reading or a calibrated measurement; requested data may be sent for automatic Presage Insights.</span></label>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={breathingGuide} onChange={(event) => setBreathingGuide(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5">Optional paced breathing: follow a guide while watching your breathing rate. Nothing is saved in Baseline, so paced readings do not change your usual.</span></label>
        <div className="mt-5 flex justify-between"><Button variant="ghost" onClick={() => setStep('introduction')}>Back</Button><Button disabled={!adultConfirmed || !consented || !canStart || busy} onClick={() => void startSession()}>{busy ? 'Starting…' : breathingGuide ? 'Start breathing session' : 'Start real check-in'}</Button></div>
      </SectionCard>}
      {step === 'session' && <SectionCard title={sessionStatus === 'timed-out' ? 'Time limit reached' : sessionStatus === 'lost' ? 'Session ended' : 'SmartSpectra is measuring'} description={sessionStatus === 'timed-out' ? 'The camera has stopped. Save the stable readings from this session or discard them.' : sessionStatus === 'lost' ? 'Baseline can no longer reach this session.' : 'Stay still and follow the positioning guidance while the SDK validates the signal.'}>
        {validationHint && sessionStatus !== 'timed-out' && <p role="status" className="mb-3 rounded-xl bg-[var(--surface-soft)] p-3 text-xs leading-5">{validationHint}</p>}
        {error && <p role="alert" className="mb-3 rounded-xl bg-[#F8ECE5] p-3 text-xs text-[#785541]">{error}</p>}
        {breathingGuide && sessionStatus === 'running' && <BreathingGuide />}
        <div className="grid gap-3 sm:grid-cols-3">{(includeEda ? [...coreMetrics, 'eda' as const] : coreMetrics).map((metric) => {
          const sample = measurements.find((item) => item.metric === metric)
          const label = metricLabels[metric]
          const Icon = metric === 'pulse' ? Camera : metric === 'hrv' || metric === 'eda' ? Activity : Wind
          return <div key={metric} className="rounded-2xl bg-[var(--background)] p-4"><Icon size={17} className="text-[var(--primary)]" /><p className="mt-2 text-xs font-semibold">{label}</p><p className="mt-1 font-heading text-2xl font-semibold">{sample ? `${formatReading(sample.value)} ${sample.unit}` : 'Waiting…'}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{sample ? `${sample.stable ? 'Stable' : 'Still validating'}${sample.confidence === undefined ? '' : ` · ${sample.confidence.toFixed(0)}% confidence`}` : 'No SDK reading yet'}</p>{sample?.hrvDetails && <p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">Mean NN {sample.hrvDetails.meanNn?.toFixed(1) ?? '—'} ms · SDNN {sample.hrvDetails.sdnn?.toFixed(1) ?? '—'} ms · Baevsky index {sample.hrvDetails.baevsky?.toFixed(1) ?? '—'}</p>}</div>
        })}</div>
        <BreathingTraceChart points={breathingTrace} />
        {includePressureTrace && <PressureTraceChart points={pressureTrace} />}
        {includeExpressions && <ExpressionReadout expression={expression} />}
        <p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">{breathingGuide ? 'Nothing from this breathing session is saved in Baseline.' : 'Only stable SDK readings are saved when you finish. Unstable samples are displayed for feedback but not persisted.'} The camera stops after two minutes, and leaving this page cancels the session without saving.</p>
        {sessionStatus === 'lost' ? <div className="mt-5 flex justify-end"><Button onClick={resetFlow}>Start over</Button></div> : breathingGuide ? <div className="mt-5 flex justify-end"><Button disabled={busy} onClick={() => void cancelSession()}>Finish breathing</Button></div> : <div className="mt-5 flex justify-between"><Button variant="ghost" disabled={busy} onClick={() => void cancelSession()}>{sessionStatus === 'timed-out' ? 'Discard' : 'Cancel without saving'}</Button><Button disabled={busy} onClick={() => void stopSession()}>{busy ? 'Finishing…' : sessionStatus === 'timed-out' ? 'Save stable readings' : 'Stop and save stable readings'}</Button></div>}
      </SectionCard>}
      {step === 'complete' && <CheckInResults readings={savedReadings} onRestart={() => { setBreathingGuide(false); resetFlow() }} onBreathe={() => { resetFlow(); setBreathingGuide(true); setStep('consent') }} />}
      <Card className="mt-4 p-4"><p className="text-[11px] leading-5 text-[var(--muted)]">Status: {availability === null ? 'checking local SDK configuration…' : !availability.configured ? 'add the server-side Presage API key to enable live capture' : !availability.supportedPlatform ? 'unsupported capture host' : 'real SDK integration ready'}. Sample/demo records are never generated automatically.</p></Card>
    </div>
  </>
}

function BreathingGuide() {
  const [inhale, setInhale] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setInhale((value) => !value), inhale ? 4000 : 6000)
    return () => window.clearTimeout(timer)
  }, [inhale])
  return <div className="mb-4 flex flex-col items-center gap-3 py-3">
    <div aria-hidden="true" className="size-28 rounded-full bg-[var(--primary)] opacity-30 transition-transform ease-in-out motion-reduce:transition-none" style={{ transform: `scale(${inhale ? 1 : 0.55})`, transitionDuration: inhale ? '4s' : '6s' }} />
    <p className="text-sm font-semibold">{inhale ? 'Breathe in' : 'Breathe out'}</p>
    <p className="text-[11px] text-[var(--muted)]">Go at a comfortable pace. Stop if you feel dizzy.</p>
  </div>
}

function CheckInResults({ readings, onRestart, onBreathe }: { readings: MeasurementRecord[]; onRestart: () => void; onBreathe: () => void }) {
  const records = useRecords((state) => state.records)
  if (!readings.length) return <SectionCard title="No stable readings this time" description="Nothing was saved."><p className="rounded-2xl bg-[var(--surface-soft)] p-4 text-sm">SmartSpectra did not reach a stable reading. Try again with steady positioning and good lighting.</p><div className="mt-5 flex justify-end"><Button onClick={onRestart}>Try again</Button></div></SectionCard>
  const missing = coreMetrics.filter((metric) => !readings.some((reading) => reading.data.metric === metric))
  return <SectionCard title="Your SmartSpectra readings" description="Stable readings saved to your local records.">
    <div className="grid gap-3 sm:grid-cols-3">{readings.map((reading) => {
      const comparison = compareWithPersonalMean(reading, records)
      return <div key={reading.id} className="rounded-2xl bg-[var(--background)] p-4"><p className="text-xs font-semibold">{metricLabels[reading.data.metric]}</p><p className="mt-1 font-heading text-2xl font-semibold">{formatReading(reading.data.value)} <span className="text-xs font-medium text-[var(--muted)]">{reading.data.unit}</span></p><p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">{comparison.mean === undefined ? `A personal comparison needs ${minimumBaselineReadings} earlier readings; you have ${comparison.earlierCount}.` : `${formatReading(Math.abs(comparison.difference))} ${reading.data.unit} ${comparison.difference >= 0 ? 'above' : 'below'} your mean of ${formatReading(comparison.mean)} from ${comparison.earlierCount} earlier readings.`}</p>{reading.data.hrvDetails && <p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">Additional HRV details: {reading.data.hrvDetails.meanNn === undefined ? '' : `mean NN ${formatReading(reading.data.hrvDetails.meanNn)} ms · `}{reading.data.hrvDetails.sdnn === undefined ? '' : `SDNN ${formatReading(reading.data.hrvDetails.sdnn)} ms · `}{reading.data.hrvDetails.baevsky === undefined ? '' : `Baevsky index ${formatReading(reading.data.hrvDetails.baevsky)}`}</p>}</div>
    })}</div>
    {missing.length > 0 && <p className="mt-3 text-[11px] leading-5 text-[var(--muted)]">No stable reading for: {missing.map((metric) => metricLabels[metric]).join(', ')}.</p>}
    <BodyStateCard readings={readings} />
    <QuickContext />
    <p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">Differences from your mean are descriptive, not good or bad results. Logging how you feel today lets Baseline compare these signals with your context.</p>
    <div className="mt-5 flex flex-wrap justify-end gap-3"><Button variant="ghost" onClick={onRestart}>New check-in</Button><Button variant="outline" onClick={onBreathe}>Try paced breathing</Button><Button asChild variant="outline"><Link to="/insights">See insights</Link></Button><Button asChild><Link to="/wellbeing">Log today's context</Link></Button></div>
  </SectionCard>
}

function QuickContext() {
  const today = format(new Date(), 'yyyy-MM-dd')
  const logged = useRecords((state) => state.records.some((record) => record.kind === 'daily' && !record.isDemo && record.data.date === today))
  const add = useRecords((state) => state.add)
  if (logged) return <p role="status" className="mt-4 rounded-xl bg-[var(--surface-soft)] p-3 text-xs">Today's context is saved alongside these signals.</p>
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const sleep = form.get('sleepHours')
    try {
      await add('daily', { date: today, energy: Number(form.get('energy')), mood: Number(form.get('mood')), stress: Number(form.get('stress')), sleepHours: sleep ? Number(sleep) : undefined })
    } catch { toast.error('Could not save context') }
  }
  return <form onSubmit={(event) => void save(event)} className="mt-4 rounded-2xl border border-[var(--line)] p-4">
    <p className="text-xs font-semibold">How do you feel? Tag today's signals.</p>
    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {(['energy', 'mood', 'stress'] as const).map((name) => <label key={name} className="field-label capitalize">{name}<select name={name} required defaultValue="" className="field-input"><option value="" disabled>1–5</option>{[1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}</select></label>)}
      <label className="field-label">Sleep hours<input name="sleepHours" type="number" min="0" max="24" step="0.5" className="field-input" /></label>
    </div>
    <div className="mt-3 flex justify-end"><Button type="submit" size="sm" variant="outline">Save context</Button></div>
  </form>
}

function BreathingTraceChart({ points }: { points: BreathingTracePoint[] }) {
  return <section className="mt-4 rounded-2xl border border-[var(--line)] p-4" aria-label="Breathing movement traces">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-xs font-semibold">Live chest and abdomen movement</p><p className="text-[10px] text-[var(--muted)]">Relative units, not breathing depth</p></div>
    {points.length < 2 ? <p className="mt-3 text-[11px] text-[var(--muted)]">Waiting for breathing trace samples…</p> : <div className="mt-3 h-28" role="img" aria-label="Recent SmartSpectra chest and abdomen breathing movement traces"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} accessibilityLayer={false}><XAxis dataKey="at" hide /><YAxis hide /><Line dataKey="chest" stroke="#8D6BA8" strokeWidth={2} dot={false} connectNulls /><Line dataKey="abdomen" stroke="#D18A6D" strokeWidth={2} dot={false} connectNulls /></LineChart></ResponsiveContainer></div>}
    <div className="mt-2 flex gap-4 text-[10px] text-[var(--muted)]"><span><i className="mr-1 inline-block size-2 rounded-full bg-[#8D6BA8]" />Chest</span><span><i className="mr-1 inline-block size-2 rounded-full bg-[#D18A6D]" />Abdomen</span></div>
  </section>
}

function PressureTraceChart({ points }: { points: PressureTracePoint[] }) {
  return <section className="mt-4 rounded-2xl border border-[var(--line)] p-4" aria-label="Relative arterial waveform">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-xs font-semibold">Relative arterial waveform · live only</p><p className="text-[10px] text-[var(--muted)]">Unitless and uncalibrated — not blood pressure</p></div>
    {points.length < 2 ? <p className="mt-3 text-[11px] text-[var(--muted)]">Waiting for waveform samples…</p> : <div className="mt-3 h-24" role="img" aria-label="Recent relative arterial waveform, not a blood-pressure reading"><ResponsiveContainer width="100%" height="100%"><LineChart data={points} accessibilityLayer={false}><XAxis dataKey="at" hide /><YAxis hide /><Line dataKey="value" stroke="#587A86" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>}
  </section>
}

function ExpressionReadout({ expression }: { expression: LiveExpression | null }) {
  return <section className="mt-4 rounded-2xl border border-[var(--line)] p-4" aria-label="Optional face-expression signal">
    <p className="text-xs font-semibold">Face-expression signal · live only</p>
    {!expression?.scores.length ? <p className="mt-2 text-[11px] text-[var(--muted)]">Waiting for an expression sample…</p> : <>
      <p className="mt-2 text-sm font-semibold">{expression.stable ? expression.scores[0].label : 'Expression estimate still validating'}</p>
      {expression.stable && <p className="mt-1 text-[10px] text-[var(--muted)]">Highest model score: {expression.scores[0].score.toFixed(0)}% · not a probability of how you feel</p>}
      <ul className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-2">{expression.scores.map(({ label, score }) => <li key={label} className="flex items-center gap-2 text-[10px]"><span className="w-16 shrink-0">{label}</span><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-soft)]"><div className="h-full rounded-full bg-[var(--primary)]" style={{ width: `${score}%` }} /></div><span className="w-8 text-right text-[var(--muted)]">{score.toFixed(0)}%</span></li>)}</ul>
    </>}
    <p className="mt-3 text-[10px] leading-4 text-[var(--muted)]">This estimates visible expression categories, not emotion, mood or psychological state. It is not saved. “Frown” is not one of the SDK’s categories.</p>
  </section>
}

function Step({ active, done, children }: { active: boolean; done: boolean; children: React.ReactNode }) { return <span className={`flex items-center gap-1.5 ${active ? 'text-[var(--primary)]' : ''}`}>{done && <Check size={13} />}{children}</span> }
function Info({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="flex gap-3 rounded-2xl bg-[var(--background)] p-4"><span className="text-[var(--primary)]">{icon}</span><div><p className="text-xs font-semibold">{title}</p><p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{text}</p></div></div> }
