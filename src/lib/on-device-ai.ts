import type { SignalContextInsight } from './signal-context'
import { parseSafeAiSummary } from './safe-ai-summary'
import { playbookActionIds, playbookActions } from './playbook-actions'
import { parseSafeAiSuggestion } from './safe-ai-suggestion'
import type { AiSuggestionActionId, WellbeingSuggestionRequest } from './inference-contract'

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

export type OnDeviceModelAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'not-supported' | string

export async function checkOnDeviceModelAvailability(): Promise<OnDeviceModelAvailability> {
  const model = (window as WindowWithBuiltInAI).LanguageModel
  if (!model) return 'not-supported'
  return model.availability(languageOptions)
}

const responseSchema = {
  type: 'object',
  properties: { summary: { type: 'string' } },
  required: ['summary'],
  additionalProperties: false,
}

const suggestionResponseSchema = {
  type: 'object',
  properties: { actionId: { type: 'string', enum: [...playbookActionIds, 'none'] } },
  required: ['actionId'],
  additionalProperties: false,
}

/** Uses Chrome's built-in Gemini Nano only; sends aggregate correlation statistics, never raw records. */
export async function explainCorrelationsOnDevice(
  insights: SignalContextInsight[],
  onStatus?: (status: string) => void,
): Promise<string> {
  const model = (window as WindowWithBuiltInAI).LanguageModel
  if (!model) throw new Error('Chrome built-in AI is not available in this browser.')

  const availability = await checkOnDeviceModelAvailability()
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
    return parseSafeAiSummary(response)
  } finally {
    session.destroy()
  }
}

/** Chooses from Baseline's fixed low-risk actions using aggregate summaries only. */
export async function suggestWellbeingActionOnDevice(
  context: WellbeingSuggestionRequest,
  onStatus?: (status: string) => void,
): Promise<AiSuggestionActionId> {
  const model = (window as WindowWithBuiltInAI).LanguageModel
  if (!model) throw new Error('Chrome built-in AI is not available in this browser.')

  const availability = await checkOnDeviceModelAvailability()
  if (availability === 'unavailable') throw new Error('The on-device model is unavailable on this device or browser.')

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
    onStatus?.('Choosing an idea on this device…')
    const response = await session.prompt(
      `Choose at most one optional, low-risk everyday wellbeing idea from this fixed list: ${JSON.stringify(playbookActions.map(({ id, label, prompt }) => ({ id, label, prompt })))}. Use only these aggregate personal summaries: ${JSON.stringify(context)}. Do not infer causes, diagnoses, medical claims, predictions, weight or body-change goals, treatment, medication, or exercise prescriptions. Do not write new advice or select an action marked notHelpfulDays at least as often as helpfulDays. If nothing fits, return actionId "none". Return JSON matching the required schema.`,
      { responseConstraint: suggestionResponseSchema },
    )
    return parseSafeAiSuggestion(response, context)
  } finally {
    session.destroy()
  }
}
