import { Camera, Lightbulb, ShieldCheck } from 'lucide-react'
import { EmptyState, SectionCard } from '../../components/content'
import { Badge, Card } from '../../components/ui'
import { generateInsights } from '../../lib/insights'
import { generateCycleWeightSignalInsights, generateSignalContextInsights } from '../../lib/signal-context'
import { orderedPeriods } from '../../lib/cycle'
import type { StoredRecord } from '../../types'
import { OnDeviceSummary } from '../insights/OnDeviceSummary'

export function SignalPatternsPanel({ records }: { records: StoredRecord[] }) {
  const insights = generateInsights(records)
  const personalRecords = records.filter((record) => !record.isDemo)
  const signalInsights = [...generateCycleWeightSignalInsights(records), ...generateSignalContextInsights(records)]
  const correlationInsights = signalInsights.filter((insight) => insight.correlation !== undefined && insight.confidenceInterval)
  const periods = orderedPeriods(personalRecords)
  const enoughCycles = periods.length >= 4

  return <div className="space-y-5">
    <SectionCard className="border-[#DAD0E3]" title="Signal patterns with your context" description="Compare saved readings with estimated cycle phase and self-entered wellbeing, activity, symptoms and weight. Correlations require at least ten paired days and show a nominal 95% interval.">
      {signalInsights.length ? <div className="grid gap-3 md:grid-cols-2">{signalInsights.map((insight) => <Card key={insight.id} className="border-[#E8DFF0] bg-[#F8F5FA] p-4"><div className="flex flex-wrap items-center gap-2"><Badge><ShieldCheck size={12} className="mr-1" />{insight.metric}</Badge><span className="text-[10px] font-semibold text-[var(--muted)]">× {insight.context} · {insight.sampleSize} paired observations</span>{insight.confidenceInterval && <span className="text-[10px] font-semibold text-[var(--muted)]">r={insight.correlation?.toFixed(2)} · nominal 95% CI [{insight.confidenceInterval.lower.toFixed(2)}, {insight.confidenceInterval.upper.toFixed(2)}]</span>}</div><p className="mt-3 text-sm font-medium leading-6">{insight.summary}</p><p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">{insight.limitation}</p></Card>)}</div> : <EmptyState icon={<Camera size={20} />} title="More signal and context history needed" description="With enough real readings and days of context, this view can show associations between your personal records. It does not infer a cause." />}
      <OnDeviceSummary insights={correlationInsights} />
    </SectionCard>

    <div className="grid gap-4 sm:grid-cols-3"><Stat label="Signal readings" value={String(personalRecords.filter((item) => item.kind === 'measurement').length)} detail="Saved SmartSpectra measurements" /><Stat label="Wellbeing notes" value={String(personalRecords.filter((item) => item.kind === 'daily').length)} detail="Your self-reported daily entries" /><Stat label="Activity entries" value={String(personalRecords.filter((item) => item.kind === 'activity').length)} detail="All activity types, any intensity" /></div>

    <SectionCard title="Cycle and context observations" description="These appear only when enough history exists, and always include limitations.">
      {insights.length ? <div className="grid gap-4 md:grid-cols-2">{insights.map((insight) => <Card key={insight.title} className="border-[#E8DFF0] bg-[#F8F5FA] p-5"><Badge><Lightbulb size={13} className="mr-1.5" />Your records</Badge><h3 className="mt-4 font-heading text-lg font-semibold">{insight.title}</h3><p className="mt-2 text-sm leading-6">{insight.detail}</p><p className="mt-3 border-t border-[#E8DFF0] pt-3 text-xs leading-5 text-[var(--muted)]">{insight.limitation}</p></Card>)}</div> : <EmptyState icon={<Lightbulb size={21} />} title={enoughCycles ? 'No clear pattern yet' : 'More cycle history needed'} description={enoughCycles ? 'Your current records do not show a repeated pattern under the simple rules used here. That is okay.' : 'Cycle observations need at least four recorded period starts (three completed cycles) before we look for a pattern.'} />}
    </SectionCard>

    <Card className="flex items-start gap-3 bg-white p-4"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-[var(--primary)]" /><p className="text-xs leading-5 text-[var(--muted)]">These observations describe logged entries only. Missing or irregular records can change what appears. They do not identify a cause, forecast symptoms, diagnose obesity or body composition, or replace professional advice. Weight logs are always user-entered context.</p></Card>
  </div>
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <Card className="p-4"><p className="text-xs text-[var(--muted)]">{label}</p><p className="mt-2 font-heading text-2xl font-semibold">{value}</p><p className="mt-1 text-[10px] leading-4 text-[var(--muted)]">{detail}</p></Card>
}
