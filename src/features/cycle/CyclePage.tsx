import { useMemo, useState } from 'react'
import { addDays, format, isSameDay, isWithinInterval, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/layout'
import { EmptyState, SectionCard } from '../../components/content'
import { Badge, Button, Card } from '../../components/ui'
import { averageCycleLength, estimateCycle, orderedPeriods } from '../../lib/cycle'
import { recordSchemas, symptomNames } from '../../lib/schemas'
import { useRecords } from '../../stores/records'
import type { StoredRecord } from '../../types'

const today = () => format(new Date(), 'yyyy-MM-dd')

export function CyclePage() {
  const records = useRecords((state) => state.records)
  const add = useRecords((state) => state.add)
  const remove = useRecords((state) => state.remove)
  const periods = useMemo(() => orderedPeriods(records), [records])
  const symptoms = records.filter((record): record is Extract<StoredRecord, { kind: 'symptom' }> => record.kind === 'symptom').sort((a, b) => b.data.date.localeCompare(a.data.date))
  const estimate = estimateCycle(periods)
  const [month, setMonth] = useState(startOfMonth(new Date()))
  const [periodStart, setPeriodStart] = useState(today())
  const [periodEnd, setPeriodEnd] = useState('')
  const [symptomDate, setSymptomDate] = useState(today())
  const [symptomName, setSymptomName] = useState<(typeof symptomNames)[number]>(symptomNames[0])
  const [intensity, setIntensity] = useState('3')
  const [symptomNotes, setSymptomNotes] = useState('')

  async function savePeriod(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = recordSchemas.period.safeParse({ startDate: periodStart, ...(periodEnd ? { endDate: periodEnd } : {}) })
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message)
    try { await add('period', parsed.data); setPeriodEnd(''); toast.success('Period dates saved') }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save period') }
  }
  async function saveSymptom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = recordSchemas.symptom.safeParse({ date: symptomDate, name: symptomName, intensity: Number(intensity), notes: symptomNotes })
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message)
    try { await add('symptom', parsed.data); setSymptomNotes(''); toast.success('Symptom note saved') }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save symptom') }
  }
  async function deleteRecord(id: string) {
    if (!window.confirm('Delete this entry? This cannot be undone.')) return
    try { await remove(id); toast.success('Entry deleted') } catch { toast.error('Could not delete entry') }
  }

  return <>
    <PageHeader eyebrow="MY CYCLE" title="Your cycle, your way" description="Log period dates and symptoms. Any phase or next-period dates shown are estimates based on your records." />
    <div className="mb-5 grid gap-4 sm:grid-cols-3">
      <Metric title="Current day" value={estimate ? `Day ${estimate.cycleDay}` : '—'} detail={estimate ? 'Based on your latest logged start' : 'Log a period to begin'} />
      <Metric title="Estimated phase" value={estimate?.phase ?? '—'} detail={estimate ? 'A personal estimate, not a confirmed event' : 'Build history over time'} />
      <Metric title="Average cycle" value={averageCycleLength(periods) ? `${averageCycleLength(periods)} days` : '—'} detail={periods.length > 1 ? 'Calculated from your logged starts' : 'Needs at least two start dates'} />
    </div>
    {estimate?.nextPeriod && <div className="mb-5 rounded-2xl bg-[var(--lavender)] px-4 py-3 text-xs leading-5 text-[#6D5879]">Your next period estimate is around <strong>{format(estimate.nextPeriod, 'd MMM yyyy')}</strong>. Actual timing can vary.</div>}
    <div className="grid gap-5 xl:grid-cols-[1.25fr_0.85fr]">
      <SectionCard title="Cycle calendar" description="Recorded dates are solid. Future cycle timing is only an estimate." action={<div className="flex gap-1"><Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))}><ChevronLeft size={17} /></Button><Button variant="ghost" size="icon" aria-label="Next month" onClick={() => setMonth((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))}><ChevronRight size={17} /></Button></div>}>
        <p className="mb-4 text-center font-heading text-sm font-semibold">{format(month, 'MMMM yyyy')}</p>
        <CalendarGrid month={month} periods={periods} />
        <div className="mt-4 flex flex-wrap gap-4 text-[10px] text-[var(--muted)]"><Legend color="bg-[#D98CA6]" text="Logged period" /><div className="flex items-center gap-1.5"><span className="size-2 rounded-full border border-[var(--primary)]" />Today</div><span className="ml-auto">Phase estimates are shown above, not confirmed calendar events.</span></div>
      </SectionCard>
      <SectionCard title="Log period dates" description="Add a start date; add an end date when known.">
        <form className="space-y-4" onSubmit={savePeriod}>
          <label className="field-label">Period started<input required type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} className="field-input" /></label>
          <label className="field-label">Period ended <span className="font-normal text-[var(--muted)]">(optional)</span><input type="date" min={periodStart} value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} className="field-input" /></label>
          <Button type="submit" className="w-full">Save period dates</Button>
        </form>
      </SectionCard>
    </div>
    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <SectionCard title="Log a symptom" description="Choose what you noticed; your notes stay private on this device.">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={saveSymptom}>
          <label className="field-label">Date<input required type="date" value={symptomDate} onChange={(event) => setSymptomDate(event.target.value)} className="field-input" /></label>
          <label className="field-label">Symptom<select value={symptomName} onChange={(event) => setSymptomName(event.target.value as (typeof symptomNames)[number])} className="field-input">{symptomNames.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="field-label sm:col-span-2">Intensity <span className="font-normal text-[var(--muted)]">(1 — light · 5 — strong)</span><input type="range" min="1" max="5" value={intensity} onChange={(event) => setIntensity(event.target.value)} className="mt-3 block w-full accent-[var(--primary)]" /><span className="mt-1 block text-xs text-[var(--muted)]">{intensity} of 5</span></label>
          <label className="field-label sm:col-span-2">Note <span className="font-normal text-[var(--muted)]">(optional)</span><textarea rows={2} maxLength={1000} value={symptomNotes} onChange={(event) => setSymptomNotes(event.target.value)} className="field-input resize-y" placeholder="Anything you want to remember…" /></label>
          <Button type="submit" className="sm:col-span-2">Save symptom</Button>
        </form>
      </SectionCard>
      <SectionCard title="Cycle history" description="Cycle lengths use the days between recorded period starts." action={<Badge>{periods.length} {periods.length === 1 ? 'period' : 'periods'}</Badge>}>
        {periods.length ? <div className="space-y-2">{periods.slice().reverse().map((period, index, list) => {
          const previous = list[index + 1]
          const days = previous ? Math.abs(Math.round((new Date(period.data.startDate).getTime() - new Date(previous.data.startDate).getTime()) / 86400000)) : null
          return <div key={period.id} className="flex items-center justify-between rounded-xl bg-[var(--background)] px-3 py-3"><div><p className="text-sm font-semibold">{format(parseISO(period.data.startDate), 'd MMM yyyy')} {period.isDemo && <Badge className="ml-1 bg-[#FFF2D8] text-[#745C25]">DEMO</Badge>}</p><p className="mt-1 text-[11px] text-[var(--muted)]">{period.data.endDate ? `Ended ${format(parseISO(period.data.endDate), 'd MMM')}` : 'End date not recorded'}</p></div><div className="flex items-center gap-3"><span className="text-xs text-[var(--muted)]">{days ? `${days} day cycle` : 'Most recent'}</span><button aria-label="Delete period record" onClick={() => deleteRecord(period.id)} className="rounded-lg p-2 text-[var(--muted)] hover:bg-white hover:text-[#B7607E]"><Trash2 size={15} /></button></div></div>
        })}</div> : <EmptyState icon={<CalendarDays size={20} />} title="No cycle history yet" description="Your dates will appear here after you log a period." />}
      </SectionCard>
    </div>
    <div className="mt-5"><SectionCard title="Recent symptom notes" description="Intensity is personal and can mean something different to everyone.">{symptoms.length ? <div className="space-y-2">{symptoms.slice(0, 6).map((item) => <div key={item.id} className="flex items-start justify-between gap-4 rounded-xl bg-[var(--background)] px-4 py-3"><div><div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">{item.data.name}</span><Badge className="bg-[var(--rose-soft)] text-[#9F5D75]">{item.data.intensity}/5</Badge>{item.isDemo && <Badge className="bg-[#FFF2D8] text-[#745C25]">DEMO</Badge>}</div><p className="mt-1 text-[11px] text-[var(--muted)]">{format(parseISO(item.data.date), 'd MMM yyyy')}{item.data.notes && ` · ${item.data.notes}`}</p></div><button aria-label={`Delete ${item.data.name} note`} onClick={() => deleteRecord(item.id)} className="rounded-lg p-2 text-[var(--muted)] hover:bg-white hover:text-[#B7607E]"><Trash2 size={15} /></button></div>)}</div> : <EmptyState icon={<CircleHelp size={20} />} title="No symptoms logged" description="Add a note when it feels useful. There is no right or wrong amount to track." />}</SectionCard></div>
    <p className="mt-4 text-[11px] leading-5 text-[var(--muted)]">Cycle phase and period timing are estimates based on logged dates and can be inaccurate, especially when cycles vary. This is general wellbeing information, not medical advice.</p>
  </>
}

function Metric({ title, value, detail }: { title: string; value: string; detail: string }) {
  return <Card className="p-4"><p className="text-xs text-[var(--muted)]">{title}</p><p className="mt-2 font-heading text-xl font-semibold">{value}</p><p className="mt-1 text-[10px] leading-4 text-[var(--muted)]">{detail}</p></Card>
}

function CalendarGrid({ month, periods }: { month: Date; periods: ReturnType<typeof orderedPeriods> }) {
  const monthStart = startOfMonth(month)
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const days = Array.from({ length: 42 }, (_, index) => addDays(gridStart, index))
  return <div className="grid grid-cols-7 gap-y-1 text-center">
    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <span key={`${day}-${index}`} className="pb-2 text-[10px] font-semibold text-[var(--muted)]">{day}</span>)}
    {days.map((day) => {
      const logged = periods.some(({ data }) => {
        const start = parseISO(data.startDate)
        const end = data.endDate ? parseISO(data.endDate) : start
        return isWithinInterval(day, { start, end })
      })
      const todayDate = isSameDay(day, new Date())
      return <div key={day.toISOString()} className="flex h-10 items-center justify-center"><span aria-label={`${format(day, 'd MMMM')}${logged ? ', logged period' : ''}`} className={`flex size-8 items-center justify-center rounded-full text-xs ${day.getMonth() !== month.getMonth() ? 'text-[#c7c2ca]' : 'text-[var(--ink)]'} ${logged ? 'bg-[#D98CA6] font-semibold text-white' : ''} ${todayDate && !logged ? 'border border-[var(--primary)] font-semibold' : ''}`}>{format(day, 'd')}</span></div>
    })}
  </div>
}

function Legend({ color, text }: { color: string; text: string }) {
  return <span className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${color}`} />{text}</span>
}
