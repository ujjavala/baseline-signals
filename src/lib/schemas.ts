import { z } from 'zod'
import { playbookActionIds, playbookHelpfulness } from './playbook-actions'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date').refine((value) => {
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
}, 'Use a real calendar date')
const notes = z.string().trim().max(1000).optional()
const smartSpectraSessionReading = z.object({
  measuredAt: z.string().datetime(),
  metric: z.enum(['pulse', 'hrv', 'breathing', 'eda']),
  value: z.number().finite(),
  unit: z.string().min(1).max(20),
  stable: z.boolean(),
  confidence: z.number().min(0).max(100).optional(),
  hrvDetails: z.object({ meanNn: z.number().positive().optional(), sdnn: z.number().positive().optional(), baevsky: z.number().positive().optional() }).optional(),
}).refine((value) => value.metric === 'eda' || value.value > 0, 'Vital measurements must be positive')

export const symptomNames = ['Cramps', 'Headache', 'Bloating', 'Fatigue', 'Mood changes', 'Irritability', 'Breast tenderness', 'Acne', 'Nausea', 'Back pain', 'Food cravings', 'Sleep disturbance'] as const
export const activityNames = ['Walking', 'Running', 'Strength training', 'Yoga', 'Pilates', 'Cycling', 'Swimming', 'Other'] as const

export const recordSchemas = {
  period: z.object({ startDate: date, endDate: date.optional() }).refine((value) => !value.endDate || value.endDate >= value.startDate, 'End date cannot be before start date'),
  symptom: z.object({ date, name: z.enum(symptomNames), intensity: z.number().int().min(1).max(5), notes }),
  daily: z.object({ date, energy: z.number().int().min(1).max(5), mood: z.number().int().min(1).max(5), sleepHours: z.number().min(0).max(24).optional(), sleepQuality: z.number().int().min(1).max(5).optional(), stress: z.number().int().min(1).max(5).optional(), notes }),
  activity: z.object({ date, type: z.enum(activityNames), durationMinutes: z.number().int().min(1).max(1440), intensity: z.enum(['gentle', 'moderate', 'vigorous']), distanceKm: z.number().positive().max(1000).optional(), notes }),
  weight: z.object({ date, kilograms: z.number().positive().max(500), notes }),
  measurement: z.object({ measuredAt: z.string().datetime(), metric: z.enum(['pulse', 'hrv', 'breathing', 'eda']), value: z.number(), unit: z.string().min(1).max(20), source: z.literal('presage-smartspectra'), quality: z.string().max(80).optional(), stable: z.boolean().optional(), confidence: z.number().min(0).max(100).optional(), hrvDetails: z.object({ meanNn: z.number().positive().optional(), sdnn: z.number().positive().optional(), baevsky: z.number().positive().optional() }).optional(), consentedAt: z.string().datetime().optional(), consentVersion: z.string().max(40).optional(), explanation: z.string().max(300), limitations: z.string().max(500) }).refine((value) => value.metric === 'eda' || value.value > 0, 'Vital measurements must be positive'),
  breathingSession: z.object({
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime(),
    consentedAt: z.string().datetime(),
    consentVersion: z.string().min(1).max(40),
    validationHint: z.string().max(200).optional(),
    readings: z.array(smartSpectraSessionReading).max(4).refine((readings) => new Set(readings.map((reading) => reading.metric)).size === readings.length, 'Use one latest reading per signal'),
  }),
  playbookFeedback: z.object({ date, patternKey: z.string().regex(/^v1\|(?:pulse|hrv|breathing):(?:-1|0|1)(?:\|(?:pulse|hrv|breathing):(?:-1|0|1)){1,2}$/, 'Use a supported signal pattern'), patternKind: z.enum(['activated', 'calmer']), action: z.enum(playbookActionIds), helpfulness: z.enum(playbookHelpfulness) }),
} as const

export const recordKinds = Object.keys(recordSchemas) as (keyof typeof recordSchemas)[]
