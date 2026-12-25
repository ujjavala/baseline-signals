import { useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Activity, Moon, Trash2 } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart, Bar } from 'recharts'
import { toast } from 'sonner'
import { PageHeader } from '../../components/layout'
import { EmptyState, Notice, SectionCard } from '../../components/content'
import { Button } from '../../components/ui'
import { phaseAtDate, orderedPeriods } from '../../lib/cycle'
import { activityNames, recordSchemas } from '../../lib/schemas'
import { getPlaybookAction } from '../../lib/playbook-actions'
import { bodyStateLabels } from '../../lib/signals'
import { useRecords } from '../../stores/records'
import type { StoredRecord } from '../../types'

const today = () => format(new Date(), 'yyyy-MM-dd')

export function WellbeingPage() {
  const records = useRecords((state) => state.records)
  const add = useRecords((state) => state.add)
  const remove = useRecords((state) => state.remove)
  const periods = useMemo(() => orderedPeriods(records), [records])
  const dailies = records.filter((record): record is Extract<StoredRecord, { kind: 'daily' }> => record.kind === 'daily').sort((a, b) => a.data.date.localeCompare(b.data.date))
  const activities = records.filter((record): record is Extract<StoredRecord, { kind: 'activity' }> => record.kind === 'activity').sort((a, b) => b.data.date.localeCompare(a.data.date))
  const weights = records.filter((record): record is Extract<StoredRecord, { kind: 'weight' }> => record.kind === 'weight').sort((a, b) => a.data.date.localeCompare(b.data.date))
  const playbookFeedback = records.filter((record): record is Extract<StoredRecord, { kind: 'playbookFeedback' }> => record.kind === 'playbookFeedback').sort((a, b) => b.data.date.localeCompare(a.data.date) || b.createdAt.localeCompare(a.createdAt))
  const [date, setDate] = useState(today())
  const [energy, setEnergy] = useState('3')
  const [mood, setMood] = useState('3')
  const [sleepHours, setSleepHours] = useState('')
  const [sleepQuality, setSleepQuality] = useState('3')
  const [stress, setStress] = useState('3')
  const [dailyNotes, setDailyNotes] = useState('')
  const [activityDate, setActivityDate] = useState(today())
  const [activityType, setActivityType] = useState<(typeof activityNames)[number]>(activityNames[0])
  const [duration, setDuration] = useState('30')
  const [intensity, setIntensity] = useState<'gentle' | 'moderate' | 'vigorous'>('moderate')
  const [distance, setDistance] = useState('')
  const [activityNotes, setActivityNotes] = useState('')
  const [weightDate, setWeightDate] = useState(today())
  const [kilograms, setKilograms] = useState('')

  async function submit<T extends 'daily' | 'activity' | 'weight'>(event: React.FormEvent<HTMLFormElement>, kind: T, data: unknown, reset: () => void) {
    event.preventDefault()
    const parsed = recordSchemas[kind].safeParse(data)
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message)
    try { await add(kind, parsed.data as never); reset(); toast.success('Saved to your wellbeing log') }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save entry') }
  }
  async function deleteEntry(id: string) {
    if (!window.confirm('Delete this entry? This cannot be undone.')) return
    try { await remove(id); toast.success('Entry deleted') } catch { toast.error('Could not delete entry') }
  }

  const dailyChart = dailies.slice(-14).map(({ data }) => ({ date: format(parseISO(data.date), 'd MMM'), energy: data.energy, sleep: data.sleepHours ?? null }))
  const phaseTotals = new Map<string, number>()
  for (const activity of activities) {
    const phase = phaseAtDate(activity.data.date, periods)
    if (phase) phaseTotals.set(phase, (phaseTotals.get(phase) ?? 0) + activity.data.durationMinutes)
  }
  const phaseChart = ['Menstrual', 'Follicular', 'Ovulation estimate', 'Luteal'].map((phase) => ({ phase: phase.replace(' estimate', ''), minutes: phaseTotals.get(phase) ?? 0 }))
  const weightChart = weights.slice(-12).map(({ data }) => ({ date: format(parseISO(data.date), 'd MMM'), kg: data.kilograms }))

  return <>
    <PageHeader eyebrow="YOUR SIGNAL CONTEXT" title="Notice what matters to you" description="Add cycle, wellbeing, movement and optional weight context around your core SmartSpectra signals. These entries are personal records, not scores." />
    <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
      <SectionCard title="Daily check-in" description="A small snapshot, with no right answers.">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => submit(event, 'daily', { date, energy: Number(energy), mood: Number(mood), sleepHours: sleepHours ? Number(sleepHours) : undefined, sleepQuality: Number(sleepQuality), stress: Number(stress), notes: dailyNotes }, () => setDailyNotes(''))}>
          <label className="field-label sm:col-span-2">Date<input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className="field-input" /></label>
          <ScoreSelect label="Energy" value={energy} onChange={setEnergy} low="Low" high="High" />
          <ScoreSelect label="Mood" value={mood} onChange={setMood} low="Low" high="Good" />
          <label className="field-label">Sleep duration (hours)<input type="number" min="0" max="24" step="0.25" value={sleepHours} onChange={(event) => setSleepHours(event.target.value)} className="field-input" placeholder="Optional" /></label>
          <ScoreSelect label="Sleep quality" value={sleepQuality} onChange={setSleepQuality} low="Restless" high="Restful" />
          <ScoreSelect label="Stress" value={stress} onChange={setStress} low="Low" high="High" />
          <label className="field-label">Note <span className="font-normal text-[var(--muted)]">(optional)</span><input maxLength={1000} value={dailyNotes} onChange={(event) => setDailyNotes(event.target.value)} className="field-input" placeholder="A detail for future you" /></label>
          <Button type="submit" className="sm:col-span-2">Save daily check-in</Button>
        </form>
      </SectionCard>
      <SectionCard title="Log movement" description="Any activity counts. Add only what feels useful.">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => submit(event, 'activity', { date: activityDate, type: activityType, durationMinutes: Number(duration), intensity, distanceKm: distance ? Number(distance) : undefined, notes: activityNotes }, () => { setActivityNotes(''); setDistance('') })}>
          <label className="field-label">Date<input required type="date" value={activityDate} onChange={(event) => setActivityDate(event.target.value)} className="field-input" /></label>
          <label className="field-label">Activity<select value={activityType} onChange={(event) => setActivityType(event.target.value as (typeof activityNames)[number])} className="field-input">{activityNames.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="field-label">Duration (minutes)<input required type="number" min="1" max="1440" value={duration} onChange={(event) => setDuration(event.target.value)} className="field-input" /></label>
          <label className="field-label">Intensity<select value={intensity} onChange={(event) => setIntensity(event.target.value as typeof intensity)} className="field-input"><option value="gentle">Gentle</option><option value="moderate">Moderate</option><option value="vigorous">Vigorous</option></select></label>
          <label className="field-label">Distance (km) <span className="font-normal text-[var(--muted)]">(optional)</span><input type="number" min="0.01" step="0.1" value={distance} onChange={(event) => setDistance(event.target.value)} className="field-input" /></label>
          <label className="field-label">Note <span className="font-normal text-[var(--muted)]">(optional)</span><input maxLength={1000} value={activityNotes} onChange={(event) => setActivityNotes(event.target.value)} className="field-input" /></label>
          <Button type="submit" className="sm:col-span-2">Save activity</Button>
        </form>
      </SectionCard>
    </div>

    <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <SectionCard title="Your daily trends" description="Recent self-reported energy and sleep. No interpretation is applied." >
        {dailyChart.length ? <div className="h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={dailyChart} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}><CartesianGrid stroke="#eee9ef" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis yAxisId="score" domain={[0, 5]} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis yAxisId="sleep" orientation="right" domain={[0, 12]} hide /><Tooltip /><Line yAxisId="score" type="monotone" dataKey="energy" name="Energy (1–5)" stroke="#8D6BA8" strokeWidth={2.5} dot={{ r: 3 }} connectNulls /><Line yAxisId="sleep" type="monotone" dataKey="sleep" name="Sleep (hours)" stroke="#8EAFC9" strokeWidth={2} dot={{ r: 3 }} connectNulls /></LineChart></ResponsiveContainer></div> : <EmptyState icon={<Moon size={20} />} title="Your trends will appear here" description="Log a few daily check-ins to see your own history." />}
      </SectionCard>
      <SectionCard title="Activity across estimated phases" description="Minutes from your activity log, grouped by calendar-based phase estimates. No workout advice is given.">
        {phaseTotals.size ? <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={phaseChart} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#eee9ef" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="phase" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="minutes" name="Activity minutes" fill="#A6B9A1" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState icon={<Activity size={20} />} title="No phase comparison yet" description="Log activity and period dates to explore how your own records line up." />}
      </SectionCard>
    </div>

    <SectionCard className="mt-5" title="Your check-ins" description="Every daily check-in you have saved, newest first.">{dailies.length ? <div className="max-h-80 space-y-2 overflow-y-auto">{dailies.slice().reverse().map((item) => <RecordRow key={item.id} title={`Check-in · ${format(parseISO(item.data.date), 'd MMM yyyy')}`} subtitle={[`Energy ${item.data.energy}/5`, `Mood ${item.data.mood}/5`, item.data.sleepHours === undefined ? '' : `Sleep ${item.data.sleepHours}h`, item.data.stress === undefined ? '' : `Stress ${item.data.stress}/5`, item.data.notes].filter(Boolean).join(' · ')} demo={item.isDemo} onDelete={() => deleteEntry(item.id)} />)}</div> : <EmptyState icon={<Moon size={20} />} title="No check-ins yet" description="Your saved daily check-ins will show here." />}</SectionCard>

    <SectionCard className="mt-5" title="Your personal playbook" description="Actions you chose and how helpful they felt. Suggestions use this feedback only for a matching signal pattern.">{playbookFeedback.length ? <div className="max-h-72 space-y-2 overflow-y-auto">{playbookFeedback.map((item) => <RecordRow key={item.id} title={`${getPlaybookAction(item.data.action).label} · ${item.data.helpfulness === 'helpful' ? 'helpful' : item.data.helpfulness === 'not-helpful' ? 'not helpful' : 'not sure'}`} subtitle={`${format(parseISO(item.data.date), 'd MMM yyyy')} · ${bodyStateLabels[item.data.patternKind]}`} demo={item.isDemo} onDelete={() => deleteEntry(item.id)} />)}</div> : <EmptyState icon={<Activity size={20} />} title="No action feedback yet" description="After a check-in shows a repeated signal pattern, record an action you chose and how it felt." />}</SectionCard>

    <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
      <SectionCard title="Recent activity" description="Your movement log, without judgement.">{activities.length ? <div className="space-y-2">{activities.slice(0, 8).map((item) => <RecordRow key={item.id} title={item.data.type} subtitle={`${format(parseISO(item.data.date), 'd MMM yyyy')} · ${item.data.durationMinutes} min · ${item.data.intensity}`} demo={item.isDemo} onDelete={() => deleteEntry(item.id)} />)}</div> : <EmptyState icon={<Activity size={20} />} title="No activity logged" description="Your activity history will show here." />}</SectionCard>
      <SectionCard title="Optional weight log" description="Self-entered context for your SmartSpectra and estimated-cycle views. No diagnosis, body labels or targets.">
        <form className="mb-4 grid grid-cols-2 gap-3" onSubmit={(event) => submit(event, 'weight', { date: weightDate, kilograms: Number(kilograms) }, () => setKilograms(''))}>
          <label className="field-label">Date<input type="date" required value={weightDate} onChange={(event) => setWeightDate(event.target.value)} className="field-input" /></label>
          <label className="field-label">Weight (kg)<input type="number" min="0.1" max="500" step="0.1" required value={kilograms} onChange={(event) => setKilograms(event.target.value)} className="field-input" /></label>
          <Button type="submit" variant="outline" className="col-span-2">Add weight entry</Button>
        </form>
        {weightChart.length ? <div className="h-40"><ResponsiveContainer width="100%" height="100%"><LineChart data={weightChart}><CartesianGrid stroke="#eee9ef" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis domain={['dataMin - 2', 'dataMax + 2']} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="kg" name="Weight (kg)" stroke="#8D6BA8" strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div> : <p className="text-[11px] leading-5 text-[var(--muted)]">No weight entries yet. The app does not infer a condition or recommend a target.</p>}
        {weights.length > 0 && <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">{weights.slice().reverse().map((item) => <RecordRow key={item.id} title={`${item.data.kilograms} kg`} subtitle={format(parseISO(item.data.date), 'd MMM yyyy')} demo={item.isDemo} onDelete={() => deleteEntry(item.id)} />)}</div>}
      </SectionCard>
    </div>
    <div className="mt-4"><Notice>Menstrual health, sleep, activity, weight and cardiovascular wellbeing can relate in complex, individual ways. These records cannot identify PCOS, insulin resistance or a cause. Baseline does not set weight targets or prescribe exercise by phase.</Notice></div>
  </>
}

function ScoreSelect({ label, value, onChange, low, high }: { label: string; value: string; onChange: (value: string) => void; low: string; high: string }) {
  return <label className="field-label">{label}<select value={value} onChange={(event) => onChange(event.target.value)} className="field-input">{[1, 2, 3, 4, 5].map((score) => <option value={score} key={score}>{score} — {score === 1 ? low : score === 5 ? high : 'In between'}</option>)}</select></label>
}

function RecordRow({ title, subtitle, demo, onDelete }: { title: string; subtitle: string; demo: boolean; onDelete: () => void }) {
  return <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--background)] px-3 py-2.5"><div className="min-w-0"><p className="truncate text-xs font-semibold">{title} {demo && <span className="ml-1 rounded-full bg-[#FFF2D8] px-2 py-0.5 text-[9px] text-[#8A6B27]">DEMO</span>}</p><p className="mt-1 text-[10px] text-[var(--muted)]">{subtitle}</p></div><button aria-label={`Delete ${title}`} onClick={onDelete} className="rounded-lg p-2 text-[var(--muted)] hover:bg-white hover:text-[#B7607E]"><Trash2 size={14} /></button></div>
}
