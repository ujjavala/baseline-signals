import type { SignalContextInsight } from './signal-context'

type ModelSession = {
  prompt: (input: string, options: { responseConstraint: Record<string, unknown> }) => Promise<string>
  destroy: () => void
}

type DownloadMonitor = {
  addEventListener: (type: 'downloadprogress', listener: (event: Event & { loaded: number }) => void) => void
}

type LanguageOptions = {
  expectedInputs: Array<{ type: 'text'; languages: string[] }>
  expectedOutputs: Array<{ type: 'text'; languages: string[] }>
}

type BuiltInLanguageModel = {
  availability: (options: LanguageOptions) => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable' | string>
  create: (options: LanguageOptions & { monitor?: (monitor: DownloadMonitor) => void }) => Promise<ModelSession>
}

type WindowWithBuiltInAI = Window & { LanguageModel?: BuiltInLanguageModel }

const languageOptions: LanguageOptions = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
}

const responseSchema = {
  type: 'object',
  properties: { summary: { type: 'string' } },
  required: ['summary'],
  additionalProperties: false,
}

/** Uses Chrome's built-in Gemini Nano only; sends aggregate correlation statistics, never raw records. */
export async function explainCorrelationsOnDevice(
  insights: SignalContextInsight[],
  onStatus?: (status: string) => void,
): Promise<string> {
  const model = (window as WindowWithBuiltInAI).LanguageModel
  if (!model) throw new Error('Chrome built-in AI is not available in this browser.')

  const availability = await model.availability(languageOptions)
  if (availability === 'unavailable') throw new Error('The on-device model is unavailable on this device or browser.')

  const statistics = insights
    .filter((insight) => insight.correlation !== undefined && insight.confidenceInterval)
    .map((insight) => ({
      signal: insight.metric,
      context: insight.context,
      pearsonR: Number(insight.correlation!.toFixed(2)),
      nominal95PercentInterval: [
        Number(insight.confidenceInterval!.lower.toFixed(2)),
        Number(insight.confidenceInterval!.upper.toFixed(2)),
      ],
      pairedDays: insight.sampleSize,
    }))

  if (!statistics.length) throw new Error('There are no eligible correlations to explain yet.')

  const session = await model.create({
    ...languageOptions,
    monitor(monitor) {
      monitor.addEventListener('downloadprogress', (event) => {
        const percent = Math.round(Math.max(0, Math.min(1, event.loaded)) * 100)
        onStatus?.(`Downloading the on-device model: ${percent}%`)
      })
    },
  })

  try {
    onStatus?.('Generating a local explanation…')
    const response = await session.prompt(
      `Explain these personal, descriptive correlations in no more than two short sentences. Describe only the directions and relative strengths present in the supplied statistics. Do not include numbers, new facts, medical terms, health-risk claims, causes, predictions, or advice. Return JSON matching the required schema. Statistics: ${JSON.stringify(statistics)}`,
      { responseConstraint: responseSchema },
    )
    const parsed: unknown = JSON.parse(response)
    if (!parsed || typeof parsed !== 'object' || !('summary' in parsed) || typeof parsed.summary !== 'string') {
      throw new Error('The on-device model returned an invalid response.')
    }
    const summary = parsed.summary.trim()
    if (!summary || summary.length > 420) throw new Error('The on-device model returned an invalid response.')
    if (/\d|\b(?:diagnos\w*|obes\w*|disease|disorder|body composition|health risk|treatment|medication|medical advice|should|recommend\w*|predict\w*|caus\w*|because|therefore)\b/i.test(summary)) {
      throw new Error('The on-device model returned wording that CycleWise will not display. Review the deterministic statistics above instead.')
    }
    return summary
  } finally {
    session.destroy()
  }
}
