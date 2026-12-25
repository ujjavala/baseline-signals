import { afterEach, describe, expect, it, vi } from 'vitest'
import { inferenceService } from './inferenceService'

const originalConfig = {
  baseUrl: process.env.BASELINE_LLM_BASE_URL,
  model: process.env.BASELINE_LLM_MODEL,
  apiKey: process.env.BASELINE_LLM_API_KEY,
}

const correlations = [{
  signal: 'pulse',
  context: 'sleep hours',
  pearsonR: 0.62,
  nominal95PercentInterval: [0.2, 0.82] as [number, number],
  pairedDays: 12,
}]

const suggestionContext = {
  patternKind: 'activated' as const,
  patternSignals: ['pulse', 'hrv'] as const,
  estimatedPhase: 'Luteal' as const,
  correlations: [{
    signal: 'Pulse' as const,
    context: 'stress' as const,
    pearsonR: 0.62,
    nominal95PercentInterval: [0.2, 0.82] as [number, number],
    pairedDays: 12,
  }],
  phaseSignalComparisons: [],
  sameStateContext: { days: 3, averageMood: 2.5, averageEnergy: 2.8, averageStress: 4.2 },
  priorActionFeedback: [{ actionId: 'quiet-pause' as const, helpfulDays: 2, notHelpfulDays: 0, unsureDays: 0 }],
}

afterEach(() => {
  if (originalConfig.baseUrl === undefined) delete process.env.BASELINE_LLM_BASE_URL
  else process.env.BASELINE_LLM_BASE_URL = originalConfig.baseUrl
  if (originalConfig.model === undefined) delete process.env.BASELINE_LLM_MODEL
  else process.env.BASELINE_LLM_MODEL = originalConfig.model
  if (originalConfig.apiKey === undefined) delete process.env.BASELINE_LLM_API_KEY
  else process.env.BASELINE_LLM_API_KEY = originalConfig.apiKey
  vi.unstubAllGlobals()
})

describe('configured inference provider', () => {
  it('is disabled unless both an endpoint and model are configured', () => {
    delete process.env.BASELINE_LLM_BASE_URL
    delete process.env.BASELINE_LLM_MODEL
    expect(inferenceService.status().configured).toBe(false)
  })

  it('sends only aggregate correlation statistics to an OpenAI-compatible endpoint', async () => {
    process.env.BASELINE_LLM_BASE_URL = 'http://127.0.0.1:1234/v1'
    process.env.BASELINE_LLM_MODEL = 'local-model'
    process.env.BASELINE_LLM_API_KEY = 'test-key'
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ summary: 'Pulse tended to move with logged sleep.' }) } }] }),
    } as Response))
    vi.stubGlobal('fetch', fetchMock)

    const result = await inferenceService.explain({ correlations })
    expect(result.summary).toBe('Pulse tended to move with logged sleep.')
    expect(String(fetchMock.mock.calls[0][0])).toBe('http://127.0.0.1:1234/v1/chat/completions')
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer test-key' })
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as { messages: Array<{ content: string }> }
    expect(body.messages[1].content).toContain('sleep hours')
    expect(body.messages[1].content).not.toContain('notes')
  })

  it('rejects invalid requests before contacting a provider', async () => {
    process.env.BASELINE_LLM_BASE_URL = 'http://127.0.0.1:1234/v1'
    process.env.BASELINE_LLM_MODEL = 'local-model'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(inferenceService.explain({ correlations: [{ ...correlations[0], pairedDays: 2 }] })).rejects.toMatchObject({ status: 400 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('requires HTTPS for remote inference endpoints', async () => {
    process.env.BASELINE_LLM_BASE_URL = 'http://remote.example/v1'
    process.env.BASELINE_LLM_MODEL = 'remote-model'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(inferenceService.explain({ correlations })).rejects.toMatchObject({ status: 503 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects unsafe model output', async () => {
    process.env.BASELINE_LLM_BASE_URL = 'http://127.0.0.1:1234/v1'
    process.env.BASELINE_LLM_MODEL = 'local-model'
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ summary: 'This predicts a disease.' }) } }] }),
    } as Response)))

    await expect(inferenceService.explain({ correlations })).rejects.toThrow('Baseline will not display')
  })

  it('selects only an approved action from aggregate wellbeing context', async () => {
    process.env.BASELINE_LLM_BASE_URL = 'http://127.0.0.1:1234/v1'
    process.env.BASELINE_LLM_MODEL = 'local-model'
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ actionId: 'quiet-pause' }) } }] }),
    } as Response)))

    const result = await inferenceService.suggest(suggestionContext)
    expect(result).toEqual({ actionId: 'quiet-pause' })
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as { messages: Array<{ content: string }> }
    const sent = body.messages[1].content
    expect(sent).toContain('Luteal')
    expect(sent).toContain('stress')
    expect(sent).toContain('quiet-pause')
    expect(sent).not.toContain('notes')
    expect(sent).not.toContain('kilograms')
    expect(body.messages[0].content).toContain('weight or body-change goals')
  })

  it('abstains from an action the user previously marked unhelpful more often', async () => {
    process.env.BASELINE_LLM_BASE_URL = 'http://127.0.0.1:1234/v1'
    process.env.BASELINE_LLM_MODEL = 'local-model'
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ actionId: 'quiet-pause' }) } }] }),
    } as Response)))

    const result = await inferenceService.suggest({
      ...suggestionContext,
      priorActionFeedback: [{ actionId: 'quiet-pause', helpfulDays: 1, notHelpfulDays: 2, unsureDays: 0 }],
    })
    expect(result).toEqual({ actionId: 'none' })
  })

  it('rejects weight context and model-invented action IDs', async () => {
    process.env.BASELINE_LLM_BASE_URL = 'http://127.0.0.1:1234/v1'
    process.env.BASELINE_LLM_MODEL = 'local-model'
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ actionId: 'diet-plan' }) } }] }),
    } as Response))
    vi.stubGlobal('fetch', fetchMock)

    await expect(inferenceService.suggest({
      ...suggestionContext,
      correlations: [{ ...suggestionContext.correlations[0], context: 'logged weight' }],
    })).rejects.toMatchObject({ status: 400 })
    expect(fetchMock).not.toHaveBeenCalled()

    await expect(inferenceService.suggest(suggestionContext)).rejects.toThrow('unsupported wellbeing idea')
  })
})
