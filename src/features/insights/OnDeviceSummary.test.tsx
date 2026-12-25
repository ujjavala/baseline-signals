// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OnDeviceSummary } from './OnDeviceSummary'
import type { SignalContextInsight } from '../../lib/signal-context'

const insights: SignalContextInsight[] = [{
  id: 'pulse-sleep',
  metric: 'Pulse',
  context: 'sleep duration',
  summary: 'An example aggregate association.',
  sampleSize: 12,
  limitation: 'Descriptive only.',
  correlation: 0.62,
  confidenceInterval: { level: 95, lower: 0.2, upper: 0.82 },
}]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('falls back from a failed configured model API to Chrome on-device AI', async () => {
  const prompt = vi.fn(async () => JSON.stringify({ summary: 'Pulse tended to move with logged sleep.' }))
  const destroy = vi.fn()
  const languageModel = {
    availability: vi.fn(async () => 'available' as const),
    create: vi.fn(async () => ({ prompt, destroy })),
  }
  vi.stubGlobal('LanguageModel', languageModel)
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/inference/status')) {
      return { ok: true, status: 200, json: async () => ({ configured: true, provider: 'OpenAI-compatible endpoint', model: 'local-model' }) } as Response
    }
    if (String(input).endsWith('/inference/explain')) {
      return { ok: false, status: 502, json: async () => ({ error: 'Provider unavailable.' }) } as Response
    }
    throw new Error(`Unexpected request: ${String(input)}`)
  })
  vi.stubGlobal('fetch', fetchMock)

  render(<OnDeviceSummary insights={insights} />)
  fireEvent.click(await screen.findByRole('button', { name: 'Explain with configured model' }))

  expect(await screen.findByText('Pulse tended to move with logged sleep.')).toBeTruthy()
  expect(prompt).toHaveBeenCalledOnce()
  expect(destroy).toHaveBeenCalledOnce()
})

it('disables inference when neither the endpoint nor Chrome model is available', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ configured: false, provider: 'OpenAI-compatible endpoint' }),
  } as Response)))

  render(<OnDeviceSummary insights={insights} />)
  expect(await screen.findByText(/Inference is off/)).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Inference unavailable' }) as HTMLButtonElement).disabled).toBe(true)
})
