import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from './ui'
import { AiWellbeingIdea } from './ai-wellbeing-idea'
import { bodyState, bodyStateLabels, latestReadingDay } from '../lib/signals'
import { minimumHelpfulDays, recommendPlaybookAction } from '../lib/playbook'
import { buildWellbeingSuggestionRequest } from '../lib/wellbeing-suggestion'
import { getPlaybookAction, playbookActions, playbookHelpfulness, type PlaybookActionId, type PlaybookHelpfulness } from '../lib/playbook-actions'
import type { MeasurementRecord } from '../lib/readings'
import { useRecords } from '../stores/records'

export function PersonalPlaybook({ readings }: { readings: MeasurementRecord[] }) {
  const records = useRecords((state) => state.records)
  const add = useRecords((state) => state.add)
  const state = useMemo(() => bodyState(readings, records), [readings, records])
  const recommendation = useMemo(() => recommendPlaybookAction(readings, records), [readings, records])
  const suggestionContext = useMemo(() => buildWellbeingSuggestionRequest(readings, records), [readings, records])
  const pattern: { patternKey: string; kind: 'activated' | 'calmer' } | undefined = state?.patternKey && (state.kind === 'activated' || state.kind === 'calmer')
    ? { patternKey: state.patternKey, kind: state.kind }
    : undefined
  const patternDate = latestReadingDay(readings) ?? ''
  const [selectedAction, setSelectedAction] = useState<PlaybookActionId | ''>('')
  const [helpfulness, setHelpfulness] = useState<PlaybookHelpfulness | ''>('')
  const [activeAction, setActiveAction] = useState<PlaybookActionId | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (recommendation && !selectedAction && !dismissed) setSelectedAction(recommendation.action.id)
  }, [dismissed, recommendation, selectedAction])

  async function saveFeedback(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!pattern || !selectedAction || !helpfulness) return
    setSaving(true)
    try {
      await add('playbookFeedback', {
        date: patternDate,
        patternKey: pattern.patternKey,
        patternKind: pattern.kind,
        action: selectedAction,
        helpfulness,
      })
      setHelpfulness('')
      setActiveAction(null)
      toast.success('Reflection saved on this device')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save your reflection')
    } finally {
      setSaving(false)
    }
  }

  if (!pattern) return <section className="mt-4 rounded-2xl border border-[var(--line)] p-4">
    <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">Personal playbook</p>
    <p className="mt-1 text-xs leading-5">A suggestion appears only for a repeated, aligned signal pattern—not for mixed signals or readings near your usual range.</p>
    <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">When Baseline has enough stable history to identify a pattern, you can record an action you chose and whether it felt helpful.</p>
  </section>

  return <section className="mt-4 rounded-2xl border border-[var(--line)] p-4">
    <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">Personal playbook</p>
    <p className="mt-1 text-xs leading-5">A saved playbook idea appears after you mark an action helpful on at least {minimumHelpfulDays} different earlier days with this same pattern. Optional AI ideas below use aggregate context and choose only from Baseline’s gentle action list.</p>

    {recommendation && !dismissed
      ? <div className="mt-3 rounded-xl bg-[var(--surface-soft)] p-3">
        <p className="text-xs font-semibold">On {recommendation.helpfulDays} earlier days with this pattern, you marked {recommendation.action.label.toLowerCase()} helpful.</p>
        <p className="mt-1 text-[11px] leading-5">{recommendation.action.prompt}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => { setSelectedAction(recommendation.action.id); setActiveAction(recommendation.action.id) }}>Try this idea</Button>
          <Button size="sm" variant="ghost" onClick={() => { setActiveAction(null); setDismissed(true); setSelectedAction('') }}>Not now</Button>
        </div>
      </div>
      : <p className="mt-3 rounded-xl bg-[var(--surface-soft)] p-3 text-[11px] leading-5">{recommendation ? 'Suggestion dismissed for this check-in. You can still record an action you tried below.' : `No personal suggestion for this pattern yet. After you record an action as helpful on ${minimumHelpfulDays} different days with the same pattern, it can appear here.`}</p>}

    {activeAction && <div className="mt-3 rounded-xl border border-[var(--line)] p-3">
      <p className="text-xs font-semibold">{getPlaybookAction(activeAction).label}</p>
      <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{getPlaybookAction(activeAction).prompt}</p>
      {activeAction === 'paced-breathing' && <PacedBreathingGuide />}
      {activeAction !== 'paced-breathing' && <Button className="mt-3" size="sm" variant="outline" onClick={() => setActiveAction(null)}>Done</Button>}
    </div>}

    <form onSubmit={(event) => void saveFeedback(event)} className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="field-label">Action you tried
        <select required value={selectedAction} onChange={(event) => setSelectedAction(event.target.value as PlaybookActionId)} className="field-input">
          <option value="" disabled>Choose an action</option>
          {playbookActions.map((action) => <option key={action.id} value={action.id}>{action.label}</option>)}
        </select>
      </label>
      <label className="field-label">How did it feel?
        <select required value={helpfulness} onChange={(event) => setHelpfulness(event.target.value as PlaybookHelpfulness)} className="field-input">
          <option value="" disabled>Choose one</option>
          {playbookHelpfulness.map((value) => <option key={value} value={value}>{value === 'helpful' ? 'Helpful' : value === 'not-helpful' ? 'Not helpful' : 'Not sure'}</option>)}
        </select>
      </label>
      <p className="text-[10px] leading-4 text-[var(--muted)] sm:col-span-2">Record this only after you have tried the action. Your choice and response stay in Baseline’s local database and are not sent to Presage or Gemini Nano.</p>
      <Button type="submit" size="sm" variant="outline" disabled={!selectedAction || !helpfulness || saving} className="sm:col-span-2">{saving ? 'Saving…' : 'Save action reflection'}</Button>
    </form>
    <p className="mt-3 text-[10px] leading-4 text-[var(--muted)]">Current pattern: {bodyStateLabels[pattern.kind].toLowerCase()}. It compares stable pulse, HRV and breathing with your own earlier range.</p>
    <AiWellbeingIdea
      context={suggestionContext}
      onTry={(action) => {
        setSelectedAction(action)
        setActiveAction(action)
        setDismissed(true)
      }}
    />
  </section>
}

function PacedBreathingGuide() {
  const [running, setRunning] = useState(false)
  const [inhale, setInhale] = useState(true)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  useEffect(() => {
    if (!running || elapsedSeconds >= 60) {
      if (elapsedSeconds >= 60) setRunning(false)
      return
    }
    const timer = window.setTimeout(() => setElapsedSeconds((value) => value + 1), 1000)
    return () => window.clearTimeout(timer)
  }, [elapsedSeconds, running])

  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => setInhale((value) => !value), inhale ? 4_000 : 6_000)
    return () => window.clearTimeout(timer)
  }, [inhale, running])

  return <div className="mt-3 flex flex-col items-center gap-2 rounded-xl bg-[var(--background)] p-3">
    <div aria-hidden="true" className="size-20 rounded-full bg-[var(--primary)] opacity-30 transition-transform ease-in-out motion-reduce:transition-none" style={{ transform: `scale(${running && inhale ? 1 : 0.55})`, transitionDuration: inhale ? '4s' : '6s' }} />
    <p role="status" className="text-xs font-semibold">{elapsedSeconds >= 60 ? 'Guide complete' : running ? (inhale ? 'Breathe in gently' : 'Breathe out gently') : 'Go at a comfortable pace'}</p>
    <p className="text-[10px] text-[var(--muted)]">{elapsedSeconds >= 60 ? 'Notice how it felt, then record your response if you wish.' : 'One minute · stop if uncomfortable.'}</p>
    {elapsedSeconds < 60 && <Button type="button" size="sm" variant="outline" onClick={() => setRunning((value) => !value)}>{running ? 'Pause guide' : elapsedSeconds ? 'Continue guide' : 'Start one-minute guide'}</Button>}
  </div>
}