import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button, Card } from './ui'
import { checkOnDeviceModelAvailability, suggestWellbeingActionOnDevice } from '../lib/on-device-ai'
import { getPlaybookAction, type PlaybookActionId } from '../lib/playbook-actions'
import { isVercelDeployment } from '../lib/storage-mode'
import type { AiSuggestionActionId, WellbeingSuggestionRequest } from '../lib/inference-contract'
import { api } from '../services/api'

type InferenceMode =
  | { kind: 'configured'; provider: string; model?: string }
  | { kind: 'on-device'; availability: string }
  | { kind: 'none' }

export function AiWellbeingIdea({ context, onTry }: { context?: WellbeingSuggestionRequest; onTry: (action: PlaybookActionId) => void }) {
  const [mode, setMode] = useState<InferenceMode | null>(null)
  const [action, setAction] = useState<PlaybookActionId | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    let active = true
    async function detectInference() {
      if (!isVercelDeployment) {
        try {
          const configured = await api.inferenceStatus()
          if (active && configured.configured) {
            setMode({ kind: 'configured', provider: configured.provider, model: configured.model })
            return
          }
        } catch {
          // A local endpoint may be unavailable; try the browser model next.
        }
      }
      try {
        const availability = await checkOnDeviceModelAvailability()
        if (active) setMode(availability === 'unavailable' || availability === 'not-supported'
          ? { kind: 'none' }
          : { kind: 'on-device', availability })
      } catch {
        if (active) setMode({ kind: 'none' })
      }
    }
    void detectInference()
    return () => { active = false }
  }, [])

  async function handleSuggest() {
    if (!context) return
    setBusy(true)
    setAction(null)
    setStatus(mode?.kind === 'configured' ? 'Sending aggregate summaries to the configured model…' : 'Preparing the on-device model…')
    try {
      let actionId: AiSuggestionActionId
      if (mode?.kind === 'configured') {
        try {
          actionId = (await api.suggestWellbeingAction(context)).actionId
        } catch {
          setStatus('The configured model did not return an approved idea. Trying Chrome’s on-device model…')
          const availability = await checkOnDeviceModelAvailability()
          if (availability === 'unavailable' || availability === 'not-supported') {
            setMode({ kind: 'none' })
            throw new Error('No approved AI idea is available. Your existing personal insights still work.')
          }
          try {
            actionId = await suggestWellbeingActionOnDevice(context, setStatus)
          } catch {
            setMode({ kind: 'none' })
            throw new Error('Neither model returned an approved idea. Your existing personal insights still work.')
          }
          setMode({ kind: 'on-device', availability })
        }
      } else {
        actionId = await suggestWellbeingActionOnDevice(context, setStatus)
      }

      if (actionId === 'none') {
        setStatus('No suitable idea from Baseline’s gentle action list yet. Your existing personal insights still work.')
        return
      }
      setAction(actionId)
      setStatus('')
    } catch (error) {
      if (mode?.kind === 'on-device') setMode({ kind: 'none' })
      setStatus(error instanceof Error ? error.message : 'AI ideas are unavailable. Your existing personal insights still work.')
    } finally {
      setBusy(false)
    }
  }

  return <Card className="mt-3 border-[#DAD0E3] bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} />Optional AI wellbeing idea</h3>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--muted)]">When enough context is logged, AI can choose one idea from Baseline’s gentle action list. It sees aggregate signal/context stats and feedback only—not raw readings, dates, notes or weight values. Weight is not used to select an idea.</p>
      </div>
      <Button type="button" size="sm" variant="outline" disabled={busy || !context || !mode || mode.kind === 'none'} onClick={() => void handleSuggest()}>
        {busy ? 'Thinking…' : mode?.kind === 'none' ? 'AI unavailable' : context ? 'Get an AI idea' : 'More context needed'}
      </Button>
    </div>
    {mode?.kind === 'configured' && <p className="mt-2 text-xs text-[var(--muted)]">Using {mode.provider}{mode.model ? ` · ${mode.model}` : ''}. The configured endpoint may be remote; review its data policy.</p>}
    {mode?.kind === 'on-device' && mode.availability !== 'available' && <p className="mt-2 text-xs text-[var(--muted)]">Chrome’s on-device model may need to download when you request an idea.</p>}
    {mode?.kind === 'none' && <p className="mt-2 text-xs text-[var(--muted)]" role="status">No configured local model or supported Chrome model is available. Your deterministic insights and personal playbook still work.</p>}
    {!context && <p className="mt-2 text-xs text-[var(--muted)]">Log wellbeing, activity or cycle context on days with readings to give this optional feature more to work with.</p>}
    {status && <p className="mt-2 text-xs text-[var(--muted)]" role="status">{status}</p>}
    {action && <div className="mt-3 rounded-lg bg-[#F8F5FA] p-3">
      <p className="text-sm font-semibold">{getPlaybookAction(action).label}</p>
      <p className="mt-1 text-sm leading-6">{getPlaybookAction(action).prompt}</p>
      <p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">AI selected this optional idea from Baseline’s fixed list. It is not a prediction or medical advice; only try it if it feels right for you.</p>
      <Button className="mt-3" type="button" size="sm" variant="outline" onClick={() => onTry(action)}>Try this idea</Button>
    </div>}
  </Card>
}
