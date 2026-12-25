import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button, Card } from '../../components/ui'
import { explainCorrelationsOnDevice } from '../../lib/on-device-ai'
import type { SignalContextInsight } from '../../lib/signal-context'

export function OnDeviceSummary({ insights }: { insights: SignalContextInsight[] }) {
  const [summary, setSummary] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const correlations = insights.filter((insight) => insight.correlation !== undefined && insight.confidenceInterval)

  async function handleExplain() {
    setBusy(true)
    setSummary('')
    setStatus('Checking on-device model availability…')
    try {
      const explanation = await explainCorrelationsOnDevice(correlations, setStatus)
      setSummary(explanation)
      setStatus('')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'On-device explanation could not be generated.')
    } finally {
      setBusy(false)
    }
  }

  return <Card className="mt-4 border-[#DAD0E3] bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} />Optional on-device explanation</h3>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--muted)]">Google Gemini Nano can explain the aggregate correlation results in supported Chrome browsers. This optional step runs locally; no raw records or prompts are sent to CycleWise or a cloud AI service.</p>
      </div>
      <Button type="button" size="sm" variant="outline" disabled={busy || correlations.length === 0} onClick={handleExplain}>
        {busy ? 'Working…' : 'Explain correlations'}
      </Button>
    </div>
    {correlations.length === 0 && <p className="mt-2 text-xs text-[var(--muted)]">No correlations currently meet the minimum data and interval criteria.</p>}
    {status && <p className="mt-2 text-xs text-[var(--muted)]" role="status">{status}</p>}
    {summary && <div className="mt-3 rounded-lg bg-[#F8F5FA] p-3"><p className="text-sm leading-6">{summary}</p><p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">AI-generated wording based only on the displayed statistics. Review the numbers and limitations above; this is not medical advice.</p></div>}
  </Card>
}
