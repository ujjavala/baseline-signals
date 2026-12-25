import { useMemo } from 'react'
import { format, parseISO } from 'date-fns'
import { Activity, HeartPulse, ShieldCheck, Trash2, Wind } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { PageHeader } from '../../components/layout'
import { EmptyState, SectionCard } from '../../components/content'
import { Badge, Button, Card } from '../../components/ui'
import { formatReading } from '../../lib/readings'
import { contextForDate, localDay } from '../../lib/signals'
import { useRecords } from '../../stores/records'
import type { StoredRecord } from '../../types'

export function HeartPage() {
  const records = useRecords((state) => state.records)
  const measurements = useMemo(() => records.filter((record): record is Extract<StoredRecord, { kind: 'measurement' }> => record.kind === 'measurement').sort((a, b) => a.data.measuredAt.localeCompare(b.data.measuredAt)), [records])
  const remove = useRecords((state) => state.remove)
  async function deleteReading(id: string) {
    if (!window.confirm('Delete this reading? This cannot be undone.')) return
    try { await remove(id); toast.success('Reading deleted') } catch { toast.error('Could not delete reading') }
  }
  return <>
    <PageHeader eyebrow="PRESAGE SMARTSPECTRA" title="Signal history" description="SmartSpectra is the core Baseline signal source. Explore real camera-based observations alongside cycle, weight and wellbeing records—not as isolated scores." />
    <Card className="mb-5 border-[#DAD0E3] bg-[#F3EEF6] p-5 sm:p-6"><div className="flex flex-col justify-between gap-5 md:flex-row md:items-center"><div className="flex items-start gap-4"><span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[var(--primary)]"><ShieldCheck size={21} /></span><div><h2 className="font-heading text-sm font-semibold">Live observations use the Presage SDK</h2><p className="mt-1 max-w-3xl text-xs leading-5 text-[var(--muted)]">Start a consented local camera session to collect real pulse, HRV (RMSSD) and breathing-rate samples. Only stable SDK readings are saved; manual or fabricated measurement writes are rejected.</p><Badge className="mt-3 bg-white text-[var(--primary)]">SmartSpectra SDK v3.5.0</Badge></div></div><Button asChild><Link to="/check-in">Start a check-in</Link></Button></div></Card>
    <div className="mb-5 grid gap-3 sm:grid-cols-3">{[[HeartPulse, 'Pulse', 'beats per minute'], [Activity, 'HRV', 'RMSSD in milliseconds'], [Wind, 'Breathing', 'breaths per minute']].map(([Icon, label, detail]) => <Card key={String(label)} className="p-4"><div className="flex items-center justify-between"><span className="text-[var(--primary)]"><Icon size={19} /></span><Badge className="bg-[var(--surface-soft)] text-[var(--muted)]">SDK metric</Badge></div><p className="mt-4 font-heading text-lg font-semibold">{String(label)}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{String(detail)}</p></Card>)}</div>
    <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
      <SectionCard title="Your observations" description="Only completed SDK-returned measurements can appear here.">
        {measurements.length ? <div className="space-y-4">{measurements.map((item) => <MeasurementCard key={item.id} record={item} onDelete={() => deleteReading(item.id)} />)}</div> : <EmptyState icon={<HeartPulse size={22} />} title="Start with a real SmartSpectra reading" description="These signals power Baseline's personal context features. Read the notice and consent before capture; sample values are never invented." />}
      </SectionCard>
      <SectionCard title="Understand the signals" description="General information, not diagnosis.">
        <div className="space-y-3"><Education icon={<HeartPulse size={17} />} title="Pulse rate" text="A count of heartbeats over time. A single reading can vary with activity, stress, sleep and many other factors." /><Education icon={<Activity size={17} />} title="Heart-rate variability" text="Variation in timing between heartbeats. It can fluctuate and is not a standalone measure of health or risk." /><Education icon={<Wind size={17} />} title="Breathing rate" text="An estimate of breaths per minute when supported by the SDK. It is not a clinical respiratory assessment." /></div>
      </SectionCard>
    </div>
    <SectionCard className="mt-5" title="Personal trends" description="A personal baseline needs repeated, comparable measurements. It is not a medical reference range.">
      {measurements.length >= 5 ? <div className="grid gap-5 md:grid-cols-3">{(['pulse', 'hrv', 'breathing'] as const).map((metric) => {
        const points = measurements.filter((item) => item.data.metric === metric).map((item) => ({ date: format(parseISO(item.data.measuredAt), 'd MMM'), value: item.data.value }))
        if (points.length < 5) return <div key={metric} className="rounded-2xl bg-[var(--background)] p-4 text-xs text-[var(--muted)]">{metric}: needs five comparable readings for a personal summary; {points.length} available.</div>
        const baseline = points.reduce((sum, point) => sum + point.value, 0) / points.length
        return <div key={metric} className="rounded-2xl bg-[var(--background)] p-4"><p className="text-xs font-semibold capitalize">{metric} · {baseline.toFixed(1)} personal mean</p><div className="mt-2 h-36"><ResponsiveContainer width="100%" height="100%"><LineChart data={points}><CartesianGrid stroke="#eee9ef" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis hide /><Tooltip formatter={(value) => formatReading(Number(value))} /><Line dataKey="value" stroke="#8D6BA8" strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div></div>
      })}</div> : <EmptyState icon={<HeartPulse size={20} />} title="More observations needed" description="At least five comparable completed readings are needed before showing a personal summary." />}
    </SectionCard>
    <p className="mt-4 rounded-xl bg-[#F8ECE5] p-3 text-xs leading-5 text-[#785541]">If you have chest pain, severe breathlessness or fainting, call emergency services. In Australia, call 000. Baseline is not for urgent or medical decisions.</p>
  </>
}

function MeasurementCard({ record, onDelete }: { record: Extract<StoredRecord, { kind: 'measurement' }>; onDelete: () => void }) {
  const metricNames = { pulse: 'Pulse rate', hrv: 'Heart-rate variability', breathing: 'Breathing rate' }
  return <div className="rounded-2xl border border-[var(--line)] p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">{metricNames[record.data.metric]}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{format(parseISO(record.data.measuredAt), 'd MMM yyyy, h:mm a')} · {record.data.source}</p></div><div className="flex items-center gap-2"><Badge>{record.data.stable ? `Stable${record.data.confidence === undefined ? '' : ` · ${record.data.confidence.toFixed(0)}% confidence`}` : record.data.quality ?? 'Quality not provided'}</Badge><button aria-label={`Delete ${metricNames[record.data.metric]} reading from ${format(parseISO(record.data.measuredAt), 'd MMM yyyy, h:mm a')}`} onClick={onDelete} className="rounded-lg p-2 text-[var(--muted)] hover:bg-[var(--background)] hover:text-[#B7607E]"><Trash2 size={14} /></button></div></div><p className="mt-3 font-heading text-2xl font-semibold">{formatReading(record.data.value)} <span className="text-xs font-medium text-[var(--muted)]">{record.data.unit}</span></p><p className="mt-2 text-xs leading-5 text-[var(--muted)]">{record.data.explanation}</p><p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">Limitations: {record.data.limitations}</p><SameDayContext day={localDay(record.data.measuredAt)} /></div>
}
function SameDayContext({ day }: { day: string }) {
  const records = useRecords((state) => state.records)
  const tags = contextForDate(day, records)
  return <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] pt-3">{tags.length ? tags.map((tag, index) => <Badge key={index}>{tag}</Badge>) : <Link to="/wellbeing" className="text-[11px] font-semibold text-[var(--primary)] underline">Add context for this day</Link>}</div>
}
function Education({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="flex gap-3 rounded-xl bg-[var(--background)] p-3"><span className="text-[var(--primary)]">{icon}</span><div><p className="text-xs font-semibold">{title}</p><p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{text}</p></div></div> }
