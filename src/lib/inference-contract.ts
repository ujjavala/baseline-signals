import { z } from 'zod'
import { playbookActionIds } from './playbook-actions'

export const correlationForInferenceSchema = z.object({
  signal: z.string().min(1).max(80),
  context: z.string().min(1).max(80),
  pearsonR: z.number().min(-1).max(1),
  nominal95PercentInterval: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]),
  pairedDays: z.number().int().min(10).max(100_000),
}).strict()

export const inferenceRequestSchema = z.object({ correlations: z.array(correlationForInferenceSchema).min(1).max(40) }).strict()

const coreSignalSchema = z.enum(['pulse', 'hrv', 'breathing'])
const cyclePhaseSchema = z.enum(['Menstrual', 'Follicular', 'Ovulation estimate', 'Luteal'])
const suggestionCorrelationSchema = z.object({
  signal: z.enum(['Pulse', 'HRV', 'Breathing rate']),
  context: z.enum(['energy', 'mood', 'sleep duration', 'stress', 'activity minutes', 'symptom intensity']),
  pearsonR: z.number().min(-1).max(1),
  nominal95PercentInterval: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]),
  pairedDays: z.number().int().min(10).max(100_000),
}).strict()

const phaseSignalComparisonSchema = z.object({
  signal: coreSignalSchema,
  lowerSignalPhase: cyclePhaseSchema,
  higherSignalPhase: cyclePhaseSchema,
  lowerPhaseDays: z.number().int().min(3).max(100_000),
  higherPhaseDays: z.number().int().min(3).max(100_000),
}).strict().refine((value) => value.lowerSignalPhase !== value.higherSignalPhase)

const sameStateContextSchema = z.object({
  days: z.number().int().min(3).max(100_000),
  averageMood: z.number().min(1).max(5),
  averageEnergy: z.number().min(1).max(5),
  averageStress: z.number().min(1).max(5).optional(),
}).strict()

const priorActionFeedbackSchema = z.object({
  actionId: z.enum(playbookActionIds),
  helpfulDays: z.number().int().min(0).max(100_000),
  notHelpfulDays: z.number().int().min(0).max(100_000),
  unsureDays: z.number().int().min(0).max(100_000),
}).strict()

export const wellbeingSuggestionRequestSchema = z.object({
  patternKind: z.enum(['activated', 'calmer']),
  patternSignals: z.array(coreSignalSchema).min(2).max(3),
  estimatedPhase: cyclePhaseSchema.optional(),
  correlations: z.array(suggestionCorrelationSchema).max(18),
  phaseSignalComparisons: z.array(phaseSignalComparisonSchema).max(3),
  sameStateContext: sameStateContextSchema.optional(),
  priorActionFeedback: z.array(priorActionFeedbackSchema).max(playbookActionIds.length),
}).strict()

export const aiSuggestionResponseSchema = z.object({
  actionId: z.union([z.enum(playbookActionIds), z.literal('none')]),
}).strict()

export type CorrelationForInference = z.infer<typeof correlationForInferenceSchema>
export type WellbeingSuggestionRequest = z.infer<typeof wellbeingSuggestionRequestSchema>
export type AiSuggestionActionId = z.infer<typeof aiSuggestionResponseSchema>['actionId']
export type InferenceProviderStatus = { configured: boolean; provider: string; model?: string }