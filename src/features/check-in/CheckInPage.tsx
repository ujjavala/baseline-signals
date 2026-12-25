import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, Camera, Check, CircleHelp, LockKeyhole, ShieldCheck, Wind } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { PageHeader } from '../../components/layout'
import { SectionCard } from '../../components/content'
import { Button, Card } from '../../components/ui'
import { compareWithPersonalMean, formatReading, minimumBaselineReadings, type MeasurementRecord } from '../../lib/readings'
import { api } from '../../services/api'
import { useRecords } from '../../stores/records'

const consentVersion = '2026-12-18'
type FlowStep = 'introduction' | 'consent' | 'session' | 'complete'
type LiveMeasurement = { metric: string; value: number; unit: string; stable: boolean; confidence?: number }
const metricLabels = { pulse: 'Pulse', hrv: 'HRV · RMSSD', breathing: 'Breathing rate' } as const
const metrics = ['pulse', 'hrv', 'breathing'] as const

function isMissingSession(error: unknown) {
  return error instanceof Error && 'status' in error && error.status === 404
}

export function CheckInPage() {
  const [step, setStep] = useState<FlowStep>('introduction')
  const [consented, setConsented] = useState(false)
  const [adultConfirmed, setAdultConfirmed] = useState(false)
  const [availability, setAvailability] = useState<{ configured: boolean; supportedPlatform: boolean } | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [measurements, setMeasurements] = useState<LiveMeasurement[]>([])
  const [validationHint, setValidationHint] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sessionStatus, setSessionStatus] = useState('running')
  const [savedReadings, setSavedReadings] = useState<MeasurementRecord[]>([])
  const [busy, setBusy] = useState(false)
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
    setStep('introduction')
  }

  async function startSession() {
    setBusy(true)
    setError(null)
    try {
      const session = await api.startSmartSpectra(consentVersion)
      if (!mounted.current) {
        void api.cancelSmartSpectra(session.id).catch(() => undefined)
        return
      }
      openSessionId.current = session.id
      setSessionId(session.id)
      setSessionStatus('running')
      setValidationHint(null)
      setMeasurements([])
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
        <div className="space-y-2 rounded-2xl bg-[var(--surface-soft)] p-4 text-xs leading-5 text-[var(--muted)]"><p>• The local Node SDK captures camera frames. Presage's published SDK privacy policy says images/video and face-derived signals stay on-device and are not sent to Presage.</p><p>• During each session, the SDK automatically sends derived vitals and session metadata to Presage for AI Insights. Presage says it uses Anthropic to generate Insights. This automatic processing cannot be disabled; Baseline does not show or use the generated Insight responses.</p><p>• SDK telemetry summaries are disabled, but that does not disable authentication, model delivery or automatic Insights. No cycle, symptom, mood, sleep or activity history is sent by Baseline.</p><p>• Baseline saves only stable SDK readings, with confidence, timestamp and this consent version. Saved records remain in this local database until you delete them.</p><p>• These are general-wellbeing observations, not medical measurements or advice.</p></div>
        {error && <p role="alert" className="mt-3 rounded-xl bg-[#F8ECE5] p-3 text-xs text-[#785541]">{error}</p>}
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={adultConfirmed} onChange={(event) => setAdultConfirmed(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5">I confirm that I am 18 years of age or older. SmartSpectra must not be used by anyone under 18.</span></label>
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-4"><input type="checkbox" checked={consented} onChange={(event) => setConsented(event.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" /><span className="text-xs leading-5">I have read this notice and consent to camera capture, sending derived measurements to Presage for automatic AI Insights involving Anthropic, and saving stable readings in this local Baseline database for this session.</span></label>
        <div className="mt-5 flex justify-between"><Button variant="ghost" onClick={() => setStep('introduction')}>Back</Button><Button disabled={!adultConfirmed || !consented || !canStart || busy} onClick={() => void startSession()}>{busy ? 'Starting…' : 'Start real check-in'}</Button></div>
      </SectionCard>}
      {step === 'session' && <SectionCard title={sessionStatus === 'timed-out' ? 'Time limit reached' : sessionStatus === 'lost' ? 'Session ended' : 'SmartSpectra is measuring'} description={sessionStatus === 'timed-out' ? 'The camera has stopped. Save the stable readings from this session or discard them.' : sessionStatus === 'lost' ? 'Baseline can no longer reach this session.' : 'Stay still and follow the positioning guidance while the SDK validates the signal.'}>
        {validationHint && sessionStatus !== 'timed-out' && <p role="status" className="mb-3 rounded-xl bg-[var(--surface-soft)] p-3 text-xs leading-5">{validationHint}</p>}
        {error && <p role="alert" className="mb-3 rounded-xl bg-[#F8ECE5] p-3 text-xs text-[#785541]">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-3">{metrics.map((metric) => {
          const sample = measurements.find((item) => item.metric === metric)
          const label = metricLabels[metric]
          const Icon = metric === 'pulse' ? Camera : metric === 'hrv' ? Activity : Wind
          return <div key={metric} className="rounded-2xl bg-[var(--background)] p-4"><Icon size={17} className="text-[var(--primary)]" /><p className="mt-2 text-xs font-semibold">{label}</p><p className="mt-1 font-heading text-2xl font-semibold">{sample ? `${formatReading(sample.value)} ${sample.unit}` : 'Waiting…'}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{sample ? `${sample.stable ? 'Stable' : 'Still validating'}${sample.confidence === undefined ? '' : ` · ${sample.confidence.toFixed(0)}% confidence`}` : 'No SDK reading yet'}</p></div>
        })}</div>
        <p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">Only stable SDK readings are saved when you finish. Unstable samples are displayed for feedback but not persisted. The camera stops after two minutes, and leaving this page cancels the session without saving.</p>
        {sessionStatus === 'lost' ? <div className="mt-5 flex justify-end"><Button onClick={resetFlow}>Start over</Button></div> : <div className="mt-5 flex justify-between"><Button variant="ghost" disabled={busy} onClick={() => void cancelSession()}>{sessionStatus === 'timed-out' ? 'Discard' : 'Cancel without saving'}</Button><Button disabled={busy} onClick={() => void stopSession()}>{busy ? 'Finishing…' : sessionStatus === 'timed-out' ? 'Save stable readings' : 'Stop and save stable readings'}</Button></div>}
      </SectionCard>}
      {step === 'complete' && <CheckInResults readings={savedReadings} onRestart={resetFlow} />}
      <Card className="mt-4 p-4"><p className="text-[11px] leading-5 text-[var(--muted)]">Status: {availability === null ? 'checking local SDK configuration…' : !availability.configured ? 'add the server-side Presage API key to enable live capture' : !availability.supportedPlatform ? 'unsupported capture host' : 'real SDK integration ready'}. Sample/demo records are never generated automatically.</p></Card>
    </div>
  </>
}

function CheckInResults({ readings, onRestart }: { readings: MeasurementRecord[]; onRestart: () => void }) {
  const records = useRecords((state) => state.records)
  if (!readings.length) return <SectionCard title="No stable readings this time" description="Nothing was saved."><p className="rounded-2xl bg-[var(--surface-soft)] p-4 text-sm">SmartSpectra did not reach a stable reading. Try again with steady positioning and good lighting.</p><div className="mt-5 flex justify-end"><Button onClick={onRestart}>Try again</Button></div></SectionCard>
  const missing = metrics.filter((metric) => !readings.some((reading) => reading.data.metric === metric))
  return <SectionCard title="Your SmartSpectra readings" description="Stable readings saved to your local records.">
    <div className="grid gap-3 sm:grid-cols-3">{readings.map((reading) => {
      const comparison = compareWithPersonalMean(reading, records)
      return <div key={reading.id} className="rounded-2xl bg-[var(--background)] p-4"><p className="text-xs font-semibold">{metricLabels[reading.data.metric]}</p><p className="mt-1 font-heading text-2xl font-semibold">{formatReading(reading.data.value)} <span className="text-xs font-medium text-[var(--muted)]">{reading.data.unit}</span></p><p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">{comparison.mean === undefined ? `A personal comparison needs ${minimumBaselineReadings} earlier readings; you have ${comparison.earlierCount}.` : `${formatReading(Math.abs(comparison.difference))} ${reading.data.unit} ${comparison.difference >= 0 ? 'above' : 'below'} your mean of ${formatReading(comparison.mean)} from ${comparison.earlierCount} earlier readings.`}</p></div>
    })}</div>
    {missing.length > 0 && <p className="mt-3 text-[11px] leading-5 text-[var(--muted)]">No stable reading for: {missing.map((metric) => metricLabels[metric]).join(', ')}.</p>}
    <QuickContext />
    <p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">Differences from your mean are descriptive, not good or bad results. Logging how you feel today lets Baseline compare these signals with your context.</p>
    <div className="mt-5 flex flex-wrap justify-end gap-3"><Button variant="ghost" onClick={onRestart}>New check-in</Button><Button asChild variant="outline"><Link to="/insights">See insights</Link></Button><Button asChild><Link to="/wellbeing">Log today's context</Link></Button></div>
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
    <p className="text-xs font-semibold">What was going on? Tag today's signals.</p>
    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {(['energy', 'mood', 'stress'] as const).map((name) => <label key={name} className="field-label capitalize">{name}<select name={name} required defaultValue="" className="field-input"><option value="" disabled>1–5</option>{[1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}</select></label>)}
      <label className="field-label">Sleep hours<input name="sleepHours" type="number" min="0" max="24" step="0.5" className="field-input" /></label>
    </div>
    <div className="mt-3 flex justify-end"><Button type="submit" size="sm" variant="outline">Save context</Button></div>
  </form>
}

function Step({ active, done, children }: { active: boolean; done: boolean; children: React.ReactNode }) { return <span className={`flex items-center gap-1.5 ${active ? 'text-[var(--primary)]' : ''}`}>{done && <Check size={13} />}{children}</span> }
function Info({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="flex gap-3 rounded-2xl bg-[var(--background)] p-4"><span className="text-[var(--primary)]">{icon}</span><div><p className="text-xs font-semibold">{title}</p><p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{text}</p></div></div> }
