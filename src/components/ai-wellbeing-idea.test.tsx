// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AiWellbeingIdea } from './ai-wellbeing-idea'
import type { WellbeingSuggestionRequest } from '../lib/inference-contract'

const context: WellbeingSuggestionRequest = {
  patternKind: 'activated',
  patternSignals: ['pulse', 'hrv'],
  correlations: [{
    signal: 'Pulse',
    context: 'stress',
    pearsonR: 0.62,
    nominal95PercentInterval: [0.2, 0.82],
    pairedDays: 12,
  }],
  phaseSignalComparisons: [],
  priorActionFeedback: [],
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('waits for a user request, shows an approved idea, and lets the user choose it', async () => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/inference/status')) {
      return { ok: true, status: 200, json: async () => ({ configured: true, provider: 'OpenAI-compatible endpoint', model: 'local-model' }) } as Response
    }
    if (String(input).endsWith('/inference/suggest')) {
      return { ok: true, status: 200, json: async () => ({ actionId: 'quiet-pause' }) } as Response
    }
    throw new Error(`Unexpected request: ${String(input)}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  const onTry = vi.fn()

  render(<AiWellbeingIdea context={context} onTry={onTry} />)
  const requestButton = await screen.findByRole('button', { name: 'Get an AI idea' })
  expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/inference/suggest'))).toBe(false)
  fireEvent.click(requestButton)
  expect(await screen.findByText('Take a quiet pause')).toBeTruthy()
  expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/inference/suggest'))).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Try this idea' }))
  expect(onTry).toHaveBeenCalledWith('quiet-pause')
})

it('falls back to Chrome on-device AI when the configured endpoint fails', async () => {
  const prompt = vi.fn(async () => JSON.stringify({ actionId: 'paced-breathing' }))
  const destroy = vi.fn()
  vi.stubGlobal('LanguageModel', {
    availability: vi.fn(async () => 'available' as const),
    create: vi.fn(async () => ({ prompt, destroy })),
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/inference/status')) {
      return { ok: true, status: 200, json: async () => ({ configured: true, provider: 'OpenAI-compatible endpoint', model: 'local-model' }) } as Response
    }
    if (String(input).endsWith('/inference/suggest')) return { ok: false, status: 502, json: async () => ({ error: 'Unavailable.' }) } as Response
    throw new Error(`Unexpected request: ${String(input)}`)
  }))

  render(<AiWellbeingIdea context={context} onTry={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Get an AI idea' }))
  expect(await screen.findByText('Paced breathing')).toBeTruthy()
  expect(prompt).toHaveBeenCalledOnce()
  expect(destroy).toHaveBeenCalledOnce()
})
