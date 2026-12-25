// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { suggestWellbeingActionOnDevice } from './on-device-ai'
import type { WellbeingSuggestionRequest } from './inference-contract'

const context: WellbeingSuggestionRequest = {
  patternKind: 'activated',
  patternSignals: ['pulse', 'hrv'],
  estimatedPhase: 'Luteal',
  correlations: [{
    signal: 'Pulse',
    context: 'stress',
    pearsonR: 0.62,
    nominal95PercentInterval: [0.2, 0.82],
    pairedDays: 12,
  }],
  phaseSignalComparisons: [],
  priorActionFeedback: [{ actionId: 'quiet-pause', helpfulDays: 2, notHelpfulDays: 0, unsureDays: 0 }],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('returns only an approved action ID and destroys the on-device model session', async () => {
  const prompt = vi.fn(async (input: string, options: { responseConstraint: Record<string, unknown> }) => {
    expect(input).toContain('Use only these aggregate personal summaries')
    expect(options.responseConstraint).toBeDefined()
    return JSON.stringify({ actionId: 'quiet-pause' })
  })
  const destroy = vi.fn()
  const languageModel = {
    availability: vi.fn(async () => 'available' as const),
    create: vi.fn(async () => ({ prompt, destroy })),
  }
  vi.stubGlobal('LanguageModel', languageModel)

  await expect(suggestWellbeingActionOnDevice(context)).resolves.toBe('quiet-pause')
  expect(prompt.mock.calls[0][0]).toContain('Luteal')
  expect(prompt.mock.calls[0][0]).not.toContain('notes')
  expect(destroy).toHaveBeenCalledOnce()
})

it('rejects invented action IDs while still destroying the model session', async () => {
  const prompt = vi.fn(async (input: string, options: { responseConstraint: Record<string, unknown> }) => {
    expect(input).toContain('Use only these aggregate personal summaries')
    expect(options.responseConstraint).toBeDefined()
    return JSON.stringify({ actionId: 'diet-plan' })
  })
  const destroy = vi.fn()
  vi.stubGlobal('LanguageModel', {
    availability: vi.fn(async () => 'available' as const),
    create: vi.fn(async () => ({ prompt, destroy })),
  })

  await expect(suggestWellbeingActionOnDevice(context)).rejects.toThrow('unsupported wellbeing idea')
  expect(destroy).toHaveBeenCalledOnce()
})

it('abstains when prior feedback says an action was unhelpful more often', async () => {
  const prompt = vi.fn(async (input: string, options: { responseConstraint: Record<string, unknown> }) => {
    expect(input).toContain('Use only these aggregate personal summaries')
    expect(options.responseConstraint).toBeDefined()
    return JSON.stringify({ actionId: 'quiet-pause' })
  })
  const destroy = vi.fn()
  vi.stubGlobal('LanguageModel', {
    availability: vi.fn(async () => 'available' as const),
    create: vi.fn(async () => ({ prompt, destroy })),
  })
  const withNegativeFeedback: WellbeingSuggestionRequest = {
    ...context,
    priorActionFeedback: [{ actionId: 'quiet-pause', helpfulDays: 1, notHelpfulDays: 2, unsureDays: 0 }],
  }

  await expect(suggestWellbeingActionOnDevice(withNegativeFeedback)).resolves.toBe('none')
  expect(destroy).toHaveBeenCalledOnce()
})
