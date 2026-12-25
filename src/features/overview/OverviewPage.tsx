import { format, parseISO } from 'date-fns'
import { Activity, Camera, HeartPulse, Wind } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts'
import { BodyStateCard } from '../../components/body-state'
import { Notice, SectionCard, TextLink } from '../../components/content'
import { Badge, Button, Card } from '../../components/ui'
import { formatReading, minimumBaselineReadings } from '../../lib/readings'
import { generateCycleWeightSignalInsights, generateSignalContextInsights } from '../../lib/signal-context'
import { contextForDate, countPairedDays, latestReadings, signalMetrics, signalsByPhase, summariseSignal } from '../../lib/signals'
import { estimateCycle, orderedPeriods } from '../../lib/cycle'
import { useRecords } from '../../stores/records'

const display = { pulse: { label: 'Pulse', Icon: HeartPulse }, hrv: { label: 'HRV · RMSSD', Icon: Activity }, breathing: { label: 'Breathing rate', Icon: Wind }, eda: { label: 'EDA proxy', Icon: Activity } }
const heroSignals = [{ label: 'Pulse', Icon: HeartPulse }, { label: 'HRV', Icon: Activity }, { label: 'Breathing', Icon: Wind }] as const

export function OverviewPage() {
  const records = useRecords((state) => state.records)
  const insights = [...generateCycleWeightSignalInsights(records), ...generateSignalContextInsights(records)]
  const paired = countPairedDays(records)
  const today = contextForDate(format(new Date(), 'yyyy-MM-dd'), records)
  const cycle = estimateCycle(orderedPeriods(records.filter((record) => !record.isDemo)))
  return <>
    <section className="relative mb-8 overflow-hidden rounded-[2rem] border border-[#DAD0E3] bg-white">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 size-96 rounded-full bg-[#F3EEF6] blur-3xl" />
      <div className="relative grid gap-8 p-6 sm:p-9 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)] lg:items-center lg:p-10">
        <div>
          <Badge className="bg-[var(--surface-soft)] text-[var(--primary)]"><HeartPulse size={13} className="mr-1.5" />Your personal signal space</Badge>
          <h1 className="mt-4 max-w-2xl font-heading text-4xl font-semibold leading-tight tracking-[-0.04em] sm:text-5xl">Your signals across your cycle.</h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-[var(--muted)]">Explore pulse, HRV and breathing alongside the context you choose to log. Baseline helps you notice your own patterns over time—without diagnosing or telling you what to do.</p>
          <div className="mt-6 flex flex-wrap items-center gap-4"><Button asChild><Link to="/check-in"><Camera size={16} />Start a check-in</Link></Button><TextLink to="/heart-health?view=history">View signal history</TextLink></div>
          <p className="mt-5 text-[10px] leading-4 text-[var(--muted)]">General wellbeing only · Camera capture starts after consent · Your Baseline records stay on this device</p>
        </div>
        <div className="relative mx-auto flex min-h-64 w-full max-w-sm items-center justify-center overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-[#F5F1F8] via-[#FBF9FC] to-[#EEF3F1] p-6">
          <div aria-hidden="true" className="absolute size-48 rounded-full border border-[#DAD0E3]" />
          <div aria-hidden="true" className="absolute size-36 rounded-full border border-[#DAD0E3]" />
          <div className="relative z-10 flex size-28 flex-col items-center justify-center rounded-3xl bg-white text-[var(--primary)] shadow-lg shadow-[#DAD0E3]/40"><HeartPulse size={34} strokeWidth={1.6} /><span className="mt-2 text-[9px] font-semibold uppercase tracking-[0.16em]">SmartSpectra</span></div>
          <div className="absolute bottom-4 left-4 right-4 flex justify-center gap-2">{heroSignals.map(({ label, Icon }) => <span key={label} className="flex items-center gap-1.5 rounded-full border border-white bg-white/90 px-2.5 py-1.5 text-[9px] font-semibold text-[var(--muted)] shadow-sm"><Icon size={12} />{label}</span>)}</div>
        </div>
      </div>
    </section>
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-4">{signalMetrics.map((metric) => {
      const { latest, comparison, points } = summariseSignal(metric, records)
      const { label, Icon } = display[metric]
      return <Card key={metric} className="border-[#DAD0E3] p-5">
        <div className="flex items-center gap-2 text-[var(--primary)]"><Icon size={18} /><h2 className="text-xs font-semibold">{label}</h2></div>
        <p className="mt-3 font-heading text-4xl font-semibold">{latest ? formatReading(latest.data.value) : '—'}<span className="ml-1.5 text-xs font-medium text-[var(--muted)]">{latest?.data.unit}</span></p>
        <p className="mt-1 text-[11px] text-[var(--muted)]">{latest ? format(parseISO(latest.data.measuredAt), 'd MMM · h:mm a') : 'No reading yet'}</p>
        <div className="mt-3 h-16" aria-hidden="true">{points.length > 1 ? <ResponsiveContainer width="100%" height="100%"><LineChart data={points}><YAxis hide domain={['dataMin', 'dataMax']} /><Line dataKey="value" stroke="#8D6BA8" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer> : <div className="mt-8 border-t border-dashed border-[#DAD0E3]" />}</div>
        <p className="mt-3 text-[11px] leading-5 text-[var(--muted)]">{comparison?.mean === undefined ? `Personal mean after ${minimumBaselineReadings} earlier readings (${comparison?.earlierCount ?? 0} so far).` : `${formatReading(Math.abs(comparison.difference))} ${comparison.difference >= 0 ? 'above' : 'below'} your mean of ${formatReading(comparison.mean)}.`}</p>
      </Card>
    })}</div>
    <BodyStateCard readings={latestReadings(records)} />
    <SectionCard className="mt-5" title="Across your cycle" description={cycle ? `Today is cycle day ${cycle.cycleDay}, estimated ${cycle.phase.toLowerCase()}. An average needs three readings in a phase.` : 'Log a period start to group your readings by estimated phase.'} action={<TextLink to="/my-cycle">Log period</TextLink>}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{signalsByPhase(records).map(({ phase, averages }) => <div key={phase} className={`rounded-2xl border p-4 ${cycle?.phase === phase ? 'border-[var(--primary)] bg-[var(--lavender)]' : 'border-transparent bg-[var(--background)]'}`}><p className="text-xs font-semibold">{phase}</p>{averages.map(({ metric, mean }) => <p key={metric} className="mt-2 flex justify-between gap-2 text-[11px] text-[var(--muted)]"><span>{display[metric].label}</span><span className="font-semibold text-[var(--ink)]">{mean === undefined ? '—' : formatReading(mean)}</span></p>)}</div>)}</div>
    </SectionCard>
    <SectionCard className="mt-5" title="What moves with your signals" description="Patterns need at least ten days that pair a reading with the same kind of log." action={<TextLink to="/heart-health?view=patterns">All patterns</TextLink>}>
      {insights.length ? <div className="grid gap-3 md:grid-cols-2">{insights.slice(0, 4).map((insight) => <div key={insight.id} className="rounded-2xl bg-[var(--surface-soft)] p-4"><p className="text-xs font-semibold">{insight.metric} × {insight.context}</p><p className="mt-2 text-xs leading-5 text-[var(--muted)]">{insight.summary}</p></div>)}</div> : <div className="rounded-2xl bg-[var(--surface-soft)] p-4"><p className="text-sm font-semibold">{paired} {paired === 1 ? 'day' : 'days'} with a signal and context</p><div role="progressbar" aria-label="Paired days towards ten" aria-valuemin={0} aria-valuemax={10} aria-valuenow={Math.min(paired, 10)} className="mt-3 h-2 overflow-hidden rounded-full bg-white"><div className="h-full bg-[var(--primary)]" style={{ width: `${Math.min(paired, 10) * 10}%` }} /></div></div>}
    </SectionCard>
    <SectionCard className="mt-5" title="Today's context" description="Optional logs that help explain your signals." action={<TextLink to="/wellbeing">Add context</TextLink>}>
      {today.length ? <div className="flex flex-wrap gap-2">{today.map((tag, index) => <Badge key={index}>{tag}</Badge>)}</div> : <p className="text-xs text-[var(--muted)]">Nothing logged today.</p>}
    </SectionCard>
    <div className="mt-5"><Notice>Signals and patterns are for general wellbeing, not medical advice.</Notice></div>
  </>
}
