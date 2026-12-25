const unsafeSummaryPattern = /\d|\b(?:diagnos\w*|obes\w*|disease|disorder|body composition|health risk|treatment|medication|medical advice|should|recommend\w*|predict\w*|caus\w*|because|therefore)\b/i

export function parseSafeAiSummary(response: string): string {
  const content = response.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let summary = content
  let parsedJson = false
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
    parsedJson = true
  } catch {
    // Some compatible endpoints ignore the JSON-only instruction; plain text is still validated below.
  }
  if (parsedJson) {
    if (!parsed || typeof parsed !== 'object' || !('summary' in parsed) || typeof parsed.summary !== 'string') {
      throw new Error('The model returned an invalid explanation.')
    }
    summary = parsed.summary.trim()
  }
  if (!summary || summary.length > 420) throw new Error('The model returned an invalid explanation.')
  if (unsafeSummaryPattern.test(summary)) throw new Error('The model returned wording Baseline will not display. Review the deterministic statistics instead.')
  return summary
}