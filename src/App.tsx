import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { Activity, ArrowUpRight, CalendarHeart, Camera, Heart, HeartPulse, LoaderCircle, Moon, Wind, Zap, type LucideIcon } from 'lucide-react'
import { format } from 'date-fns'
import { Toaster } from 'sonner'
import { AppLayout, PageHeader } from './components/layout'
import { EmptyState, MetricCard, Notice, SectionCard, TextLink } from './components/content'
import { Badge, Button } from './components/ui'
import { estimateCycle, orderedPeriods } from './lib/cycle'
import { formatReading } from './lib/readings'
import { generateCycleWeightSignalInsights, generateSignalContextInsights } from './lib/signal-context'
import { useRecords } from './stores/records'

const CyclePage = lazy(() => import('./features/cycle/CyclePage').then((module) => ({ default: module.CyclePage })))
const WellbeingPage = lazy(() => import('./features/wellbeing/WellbeingPage').then((module) => ({ default: module.WellbeingPage })))
const HeartPage = lazy(() => import('./features/heart/HeartPage').then((module) => ({ default: module.HeartPage })))
const InsightsPage = lazy(() => import('./features/insights/InsightsPage').then((module) => ({ default: module.InsightsPage })))
const CheckInPage = lazy(() => import('./features/check-in/CheckInPage').then((module) => ({ default: module.CheckInPage })))
const SettingsPage = lazy(() => import('./features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const ReportsPage = lazy(() => import('./features/reports/ReportsPage').then((module) => ({ default: module.ReportsPage })))

function Overview() {
  const records = useRecords((state) => state.records)
  const today = format(new Date(), 'yyyy-MM-dd')
  const periods = orderedPeriods(records)
  const cycle = estimateCycle(periods)
  const daily = records.find((item): item is Extract<typeof item, { kind: 'daily' }> => item.kind === 'daily' && item.data.date === today)
  const latestActivity = records.filter((item): item is Extract<typeof item, { kind: 'activity' }> => item.kind === 'activity').sort((a, b) => b.data.date.localeCompare(a.data.date))[0]
  const measurements = records.filter((item): item is Extract<typeof item, { kind: 'measurement' }> => item.kind === 'measurement' && !item.isDemo).sort((a, b) => b.data.measuredAt.localeCompare(a.data.measuredAt))
  const signalInsights = [...generateCycleWeightSignalInsights(records), ...generateSignalContextInsights(records)]
  return <>
    <PageHeader eyebrow="SMARTSPECTRA · CYCLE · WELLBEING" title="Signals, in context" description="SmartSpectra is CycleWise's core signal engine. Your cycle, weight, sleep and activity add personal context—not predictions or prescriptions." action={<Button asChild><Link to="/check-in"><Camera size={16} />Start SmartSpectra</Link></Button>} />
    <section className="relative mb-6 overflow-hidden rounded-[28px] bg-[#EEE8F2] px-6 py-7 sm:px-9 sm:py-9">
      <div className="relative z-10 max-w-[560px]">
        <Badge className="bg-white/70 text-[var(--primary)]"><HeartPulse size={13} className="mr-1.5" />PRESAGE SMARTSPECTRA · CORE SIGNALS</Badge>
        <h2 className="mt-5 max-w-lg font-heading text-2xl font-semibold leading-tight tracking-[-0.04em] text-[var(--ink)] sm:text-[2rem]">A signal is more meaningful with your story around it.</h2>
        <p className="mt-3 max-w-md text-sm leading-6 text-[#716879]">SmartSpectra is the starting point: real supported camera signals, interpreted alongside your cycle phase, symptoms, weight, sleep and movement—not treated as a verdict.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Button asChild><Link to="/check-in">Start a SmartSpectra check-in<ArrowUpRight size={16} /></Link></Button><Button asChild variant="ghost" className="text-[var(--primary)]"><Link to="/heart-health">View signal context</Link></Button></div>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 hidden size-[370px] items-center justify-center sm:flex"><div className="absolute size-[300px] rounded-full border border-white/70" /><div className="absolute size-[230px] rounded-full border border-white/80" /><div className="absolute size-[158px] rounded-full bg-[#D8C9E1]" /><div className="absolute flex size-[112px] items-center justify-center rounded-full bg-[#8D6BA8] text-white shadow-xl shadow-[#80639A]/20"><HeartPulse size={45} strokeWidth={1.3} /></div><span className="absolute right-8 top-[92px] size-3 rounded-full bg-[#D98CA6]" /><span className="absolute bottom-[76px] left-6 size-4 rounded-full bg-[#A6B9A1]" /></div>
    </section>
    <SmartSpectraHub measurements={measurements} />
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Estimated cycle phase" value={cycle?.phase ?? '—'} detail={cycle ? `Cycle day ${cycle.cycleDay} · estimate` : 'Log a period start to begin'} icon={<CalendarHeart size={17} />} />
      <MetricCard label="Energy today" value={daily ? `${daily.data.energy}/5` : '—'} detail={daily ? 'Your self-reported entry' : 'Not yet recorded'} icon={<Zap size={17} />} tone="rose" />
      <MetricCard label="Sleep" value={daily?.data.sleepHours ? `${daily.data.sleepHours}h` : '—'} detail={daily?.data.sleepHours ? 'Your self-reported entry' : 'Not yet recorded'} icon={<Moon size={17} />} tone="sage" />
      <MetricCard label="Recent movement" value={latestActivity ? `${latestActivity.data.durationMinutes}m` : '—'} detail={latestActivity ? latestActivity.data.type : 'Not yet recorded'} icon={<Activity size={17} />} tone="blue" />
    </div>
    <div className="grid gap-5 xl:grid-cols-[1.4fr_0.9fr]">
      <SectionCard title="Your cycle at a glance" description="Recorded dates and personal estimates." action={<TextLink to="/my-cycle">My cycle</TextLink>}>
        {cycle ? <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--background)] p-5"><div><p className="text-xs text-[var(--muted)]">Current cycle</p><p className="mt-1 font-heading text-2xl font-semibold">Day {cycle.cycleDay}</p><p className="mt-1 text-xs text-[var(--muted)]">Estimated {cycle.phase.toLowerCase()}</p></div>{cycle.nextPeriod && <div className="rounded-2xl bg-white px-4 py-3"><p className="text-[10px] text-[var(--muted)]">Next period estimate</p><p className="mt-1 text-sm font-semibold">{format(cycle.nextPeriod, 'd MMM')}</p></div>}</div> : <EmptyState icon={<CalendarHeart size={20} />} title="Make this space yours" description="Log a period date to begin seeing your cycle history and personal estimates." action={<Button asChild variant="secondary" size="sm"><Link to="/my-cycle">Add a period date</Link></Button>} />}
      </SectionCard>
      <SectionCard title="A daily check-in" description="Small notes can make patterns easier to spot." action={<TextLink to="/wellbeing">Wellbeing</TextLink>}>
        <div className="grid grid-cols-3 gap-2.5">{([
          { label: 'Energy', Icon: Zap, value: daily?.data.energy, tone: 'rose' },
          { label: 'Mood', Icon: Heart, value: daily?.data.mood, tone: 'lavender' },
          { label: 'Sleep', Icon: Moon, value: daily?.data.sleepHours, tone: 'sage' },
        ] satisfies { label: string; Icon: LucideIcon; value?: number; tone: string }[]).map(({ label, Icon, value, tone }) => <div key={label} className="rounded-2xl bg-[var(--background)] px-3 py-4 text-center"><span className={`mx-auto mb-2 flex size-9 items-center justify-center rounded-xl ${tone === 'rose' ? 'bg-[var(--rose-soft)] text-[#B7607E]' : tone === 'sage' ? 'bg-[var(--sage-soft)] text-[#698264]' : 'bg-[var(--lavender)] text-[var(--primary)]'}`}><Icon size={16} /></span><span className="text-[11px] font-medium text-[var(--muted)]">{label}</span><p className="mt-1 text-sm font-semibold">{value ? String(value) : '—'}</p></div>)}</div>
        <Button asChild variant="outline" className="mt-4 w-full"><Link to="/wellbeing">{daily ? 'Update today’s check-in' : 'Add today’s check-in'}<ArrowUpRight size={15} /></Link></Button>
      </SectionCard>
    </div>
    <div className="mt-5 grid gap-5 lg:grid-cols-2">
      <SectionCard title="Recent activity" description="Movement that feels good to you." action={<TextLink to="/wellbeing">View activity</TextLink>}>
        {latestActivity ? <div className="flex items-center gap-3 rounded-2xl bg-[var(--background)] p-4"><Activity size={18} className="text-[var(--sage)]" /><div><p className="text-sm font-semibold">{latestActivity.data.type} · {latestActivity.data.durationMinutes} min</p><p className="mt-1 text-xs text-[var(--muted)]">{latestActivity.data.date}{latestActivity.isDemo && ' · fictional demo entry'}</p></div></div> : <EmptyState icon={<Activity size={20} />} title="Your activity, your pace" description="Log movement to explore how it fits alongside your wellbeing." />}
      </SectionCard>
      <SectionCard title="SmartSpectra × your context" description="The signature CycleWise view: actual signals alongside your own records." action={<TextLink to="/insights">Explore patterns</TextLink>}>
        {signalInsights.length ? <div className="space-y-3">{signalInsights.slice(0, 2).map((insight) => <div key={insight.id} className="rounded-2xl bg-[var(--surface-soft)] p-4"><div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold">{insight.metric} × {insight.context}</span><Badge>{insight.sampleSize} pairs</Badge></div><p className="mt-2 text-xs leading-5 text-[var(--muted)]">{insight.summary}</p></div>)}</div> : <div className="rounded-2xl bg-[var(--surface-soft)] p-4"><p className="text-sm font-semibold">Your personal signal context starts with real readings</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">After SmartSpectra readings and same-day logs, this view compares stable real signals with energy, mood, sleep, activity, symptoms and user-entered weight. Cycle-phase and weight summaries need repeated records across multiple cycles. Demo records are excluded.</p></div>}
        <Button asChild variant="outline" className="mt-4 w-full"><Link to="/insights">See the correlation approach<ArrowUpRight size={15} /></Link></Button>
      </SectionCard>
    </div>
    <div className="mt-5"><Notice>Cycle phase and wellbeing patterns are personal and can vary from month to month. CycleWise offers information for general wellbeing, not medical advice.</Notice></div>
  </>
}

type MeasurementRecord = Extract<import('./types').StoredRecord, { kind: 'measurement' }>
function SmartSpectraHub({ measurements }: { measurements: MeasurementRecord[] }) {
  const signalDefinitions = [
    { metric: 'pulse', label: 'Pulse', icon: HeartPulse },
    { metric: 'hrv', label: 'HRV', icon: Activity },
    { metric: 'breathing', label: 'Breathing', icon: Wind },
  ] as const
  return <SectionCard className="mb-6 border-[#DAD0E3]" title="Your SmartSpectra signals" description="CycleWise is built around these real SDK measurements. Capture starts only after you review the notice and consent." action={<Badge className="bg-[#F3EEF6] text-[var(--primary)]">{measurements.length ? `${measurements.length} real observations` : 'Ready for your first reading'}</Badge>}>
    <div className="grid gap-3 sm:grid-cols-3">{signalDefinitions.map(({ metric, label, icon: Icon }) => {
      const latest = measurements.find((record) => record.data.metric === metric)
      return <div key={metric} className="rounded-2xl bg-[var(--background)] p-4"><div className="flex items-center justify-between"><span className="text-[var(--primary)]"><Icon size={18} /></span><span className="text-[9px] font-semibold uppercase tracking-wide text-[var(--muted)]">{latest ? 'SDK reading' : 'No reading'}</span></div><p className="mt-4 text-xs font-medium text-[var(--muted)]">{label}</p><p className="mt-1 font-heading text-2xl font-semibold">{latest ? `${formatReading(latest.data.value)} ${latest.data.unit}` : '—'}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{latest ? format(new Date(latest.data.measuredAt), 'd MMM · h:mm a') : 'Start a check-in to measure'}</p></div>
    })}</div>
    {!measurements.length && <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-dashed border-[#DAD0E3] p-4 sm:flex-row sm:items-center"><p className="text-xs leading-5 text-[var(--muted)]">SmartSpectra powers the core experience. Camera access begins only after consent; the local API host needs a supported camera and server-side Presage API key.</p><Button asChild variant="outline" size="sm"><Link to="/check-in"><Camera size={14} />Begin SmartSpectra check-in</Link></Button></div>}
  </SectionCard>
}

function AppRoutes() {
  const refresh = useRecords((state) => state.refresh)
  const error = useRecords((state) => state.error)
  const loading = useRecords((state) => state.loading)
  useEffect(() => { void refresh() }, [refresh])
  return <><Toaster position="top-right" richColors />{error && <div role="alert" className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-[#EBCFD7] bg-white p-4 text-xs shadow-xl"><span className="text-[#A34F6C]">Local database unavailable: {error}</span><Button variant="outline" size="sm" disabled={loading} onClick={() => void refresh()}>{loading && <LoaderCircle size={14} className="animate-spin" />}Retry</Button></div>}<Suspense fallback={<div role="status" className="p-8 text-sm text-[var(--muted)]">Loading your space…</div>}><Routes><Route element={<AppLayout />}><Route index element={<Overview />} /><Route path="my-cycle" element={<CyclePage />} /><Route path="wellbeing" element={<WellbeingPage />} /><Route path="heart-health" element={<HeartPage />} /><Route path="insights" element={<InsightsPage />} /><Route path="check-in" element={<CheckInPage />} /><Route path="settings" element={<SettingsPage />} /><Route path="reports" element={<ReportsPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Route></Routes></Suspense></>
}
export default function App() { return <BrowserRouter><AppRoutes /></BrowserRouter> }
