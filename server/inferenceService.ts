import { z } from 'zod'
import { correlationForInferenceSchema, inferenceRequestSchema } from '../src/lib/inference-contract'
import { parseSafeAiSummary } from '../src/lib/safe-ai-summary'

const providerName = 'OpenAI-compatible endpoint'

function configuration() {
  return {
    baseUrl: process.env.BASELINE_LLM_BASE_URL?.trim() ?? '',
    model: process.env.BASELINE_LLM_MODEL?.trim() ?? '',
    apiKey: process.env.BASELINE_LLM_API_KEY?.trim() ?? '',
  }
}

function chatCompletionsUrl(baseUrl: string) {
  let url: URL
  try {
    url = new URL(baseUrl)
  } catch {
    throw Object.assign(new Error('The configured inference endpoint is invalid.'), { status: 503 })
  }
  const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'host.docker.internal'])
  if (!['http:', 'https:'].includes(url.protocol)
    || url.username
    || url.password
    || url.search
    || url.hash
    || (url.protocol === 'http:' && !localHosts.has(url.hostname))) {
    throw Object.assign(new Error('The configured inference endpoint is invalid.'), { status: 503 })
  }
  const path = url.pathname.replace(/\/+$/, '')
  url.pathname = path.endsWith('/chat/completions') ? path : `${path}/chat/completions`
  return url
}

function extractText(body: unknown): string {
  const responseSchema = z.object({ choices: z.array(z.object({ message: z.object({ content: z.union([z.string(), z.array(z.object({ text: z.string().optional() }).passthrough())]) }) })).min(1) })
  const parsed = responseSchema.safeParse(body)
  if (!parsed.success) throw Object.assign(new Error('The configured inference provider returned an unsupported response.'), { status: 502 })
  const content = parsed.data.choices[0].message.content
  return typeof content === 'string' ? content : content.map((part) => part.text ?? '').join('\n')
}

export const inferenceService = {
  status() {
    const config = configuration()
    return {
      configured: Boolean(config.baseUrl && config.model),
      provider: providerName,
      model: config.model || undefined,
    }
  },

  async explain(input: unknown) {
    const parsed = inferenceRequestSchema.safeParse(input)
    if (!parsed.success) {
      throw Object.assign(new Error(parsed.error.issues[0]?.message ?? 'Invalid inference request.'), { status: 400 })
    }
    const correlations = z.array(correlationForInferenceSchema).min(1).safeParse(parsed.data.correlations)
    if (!correlations.success) {
      throw Object.assign(new Error('No eligible aggregate correlations were supplied.'), { status: 400 })
    }
    const config = configuration()
    if (!config.baseUrl || !config.model) {
      throw Object.assign(new Error('No local inference provider is configured.'), { status: 503 })
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`
    const endpoint = chatCompletionsUrl(config.baseUrl)
    let response: Response
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(30_000),
        body: JSON.stringify({
          model: config.model,
          temperature: 0.1,
          max_tokens: 180,
          messages: [
            { role: 'system', content: 'You paraphrase aggregate personal correlation statistics for a general-wellbeing app. Return one JSON object with a summary string. Use no more than two short sentences. Describe only directions and relative strengths in the supplied statistics. Do not include numbers, causes, predictions, medical terms, diagnosis, risk claims, or advice.' },
            { role: 'user', content: JSON.stringify(correlations.data) },
          ],
        }),
      })
    } catch {
      throw Object.assign(new Error('The configured inference provider could not be reached.'), { status: 502 })
    }
    if (!response.ok) {
      throw Object.assign(new Error('The configured inference provider could not complete the request.'), { status: 502 })
    }
    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw Object.assign(new Error('The configured inference provider returned an invalid response.'), { status: 502 })
    }
    return { summary: parseSafeAiSummary(extractText(body)) }
  },
}