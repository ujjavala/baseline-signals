import { aiSuggestionResponseSchema, type AiSuggestionActionId, type WellbeingSuggestionRequest } from './inference-contract'

/** Accepts only an allowlisted action ID (or a deliberate abstention), never model-generated advice text. */
export function parseSafeAiSuggestion(response: string, context?: WellbeingSuggestionRequest): AiSuggestionActionId {
  const content = response.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('The model returned an invalid wellbeing idea.')
  }
  const result = aiSuggestionResponseSchema.safeParse(parsed)
  if (!result.success) throw new Error('The model selected an unsupported wellbeing idea.')
  const actionId = result.data.actionId
  if (actionId === 'none' || !context) return actionId
  const feedback = context.priorActionFeedback.find((item) => item.actionId === actionId)
  return feedback && feedback.notHelpfulDays > 0 && feedback.notHelpfulDays >= feedback.helpfulDays ? 'none' : actionId
}
