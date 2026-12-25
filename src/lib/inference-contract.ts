import { z } from 'zod'

export const correlationForInferenceSchema = z.object({
  signal: z.string().min(1).max(80),
  context: z.string().min(1).max(80),
  pearsonR: z.number().min(-1).max(1),
  nominal95PercentInterval: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]),
  pairedDays: z.number().int().min(10).max(100_000),
}).strict()

export const inferenceRequestSchema = z.object({ correlations: z.array(correlationForInferenceSchema).min(1).max(40) }).strict()

export type CorrelationForInference = z.infer<typeof correlationForInferenceSchema>
export type InferenceProviderStatus = { configured: boolean; provider: string; model?: string }