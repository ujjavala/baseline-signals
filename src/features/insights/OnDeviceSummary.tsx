import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button, Card } from '../../components/ui'
import { checkOnDeviceModelAvailability, explainCorrelationsOnDevice } from '../../lib/on-device-ai'
import { isVercelDeployment } from '../../lib/storage-mode'
import { api } from '../../services/api'
import type { SignalContextInsight } from '../../lib/signal-context'

type InferenceMode =
  | { kind: 'configured'; provider: string; model?: string }
  | { kind: 'on-device'; availability: string }
  | { kind: 'none' }

export function OnDeviceSummary({ insights }: { insights: SignalContextInsight[] }) {
  const [summary, setSummary] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<InferenceMode | null>(null)
  const correlations = insights.filter((insight) => insight.correlation !== undefined && insight.confidenceInterval)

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
          // A local endpoint may be unavailable; try only the browser's built-in model next.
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

  async function handleExplain() {
    setBusy(true)
    setSummary('')
    setStatus(mode?.kind === 'configured' ? 'Sending aggregate statistics to the configured model…' : 'Preparing the on-device model…')
    try {
      const aggregate = correlations.map((insight) => ({
          signal: insight.metric,
          context: insight.context,
          pearsonR: Number(insight.correlation!.toFixed(2)),
          nominal95PercentInterval: [Number(insight.confidenceInterval!.lower.toFixed(2)), Number(insight.confidenceInterval!.upper.toFixed(2))] as [number, number],
          pairedDays: insight.sampleSize,
      }))
      let explanation: string
      if (mode?.kind === 'configured') {
        try {
          explanation = (await api.explainCorrelations(aggregate)).summary
        } catch {
          setStatus('The configured model did not respond safely. Checking Chrome’s on-device model…')
          let availability: string
          try {
            availability = await checkOnDeviceModelAvailability()
          } catch {
            setMode({ kind: 'none' })
            throw new Error('The configured model failed and Chrome’s on-device model is unavailable. No inference was generated.')
          }
          if (availability === 'unavailable' || availability === 'not-supported') {
            setMode({ kind: 'none' })
            throw new Error('The configured model failed and Chrome’s on-device model is unavailable. No inference was generated.')
          }
          try {
            explanation = await explainCorrelationsOnDevice(correlations, setStatus)
          } catch {
            setMode({ kind: 'none' })
            throw new Error('Both the configured model and Chrome’s on-device model failed. No inference was generated.')
          }
          setMode({ kind: 'on-device', availability })
        }
      } else {
        explanation = await explainCorrelationsOnDevice(correlations, setStatus)
      }
      setSummary(explanation)
      setStatus('')
    } catch (error) {
      if (mode?.kind === 'on-device') setMode({ kind: 'none' })
      setStatus(error instanceof Error ? error.message : 'Inference is unavailable. Deterministic statistics remain available.')
    } finally {
      setBusy(false)
    }
  }

  return <Card className="mt-4 border-[#DAD0E3] bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} />Optional AI explanation</h3>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--muted)]">On Vercel, Baseline uses Chrome’s built-in model only; if it is unavailable, inference stays off. Local runs prefer a configured OpenAI-compatible model endpoint, then Chrome’s on-device model. Only aggregate correlation statistics are sent to the selected model, never raw records or notes.</p>
      </div>
      <Button type="button" size="sm" variant="outline" disabled={busy || correlations.length === 0 || !mode || mode.kind === 'none'} onClick={handleExplain}>
        {busy ? 'Working…' : mode?.kind === 'configured' ? 'Explain with configured model' : mode?.kind === 'none' ? 'Inference unavailable' : 'Explain on this device'}
      </Button>
    </div>
    {mode?.kind === 'configured' && <p className="mt-2 text-xs text-[var(--muted)]">Using {mode.provider}{mode.model ? ` · ${mode.model}` : ''}. The configured endpoint may be remote; review its data policy.</p>}
    {mode?.kind === 'on-device' && mode.availability !== 'available' && <p className="mt-2 text-xs text-[var(--muted)]">Chrome’s on-device model is available and may need to download when you request an explanation.</p>}
    {mode?.kind === 'none' && <p className="mt-2 text-xs text-[var(--muted)]" role="status">Inference is off: no local model is configured and Chrome’s built-in model is unavailable. The deterministic statistics remain available.</p>}
    {mode === null && <p className="mt-2 text-xs text-[var(--muted)]" role="status">Checking available inference options…</p>}
    {correlations.length === 0 && <p className="mt-2 text-xs text-[var(--muted)]">No correlations currently meet the minimum data and interval criteria.</p>}
    {status && <p className="mt-2 text-xs text-[var(--muted)]" role="status">{status}</p>}
    {summary && <div className="mt-3 rounded-lg bg-[#F8F5FA] p-3"><p className="text-sm leading-6">{summary}</p><p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">AI-generated wording based only on the displayed statistics. Review the numbers and limitations above; this is not medical advice.</p></div>}
  </Card>
}
