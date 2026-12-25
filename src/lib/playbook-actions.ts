export const playbookActions = [
  { id: 'paced-breathing', label: 'Paced breathing', prompt: 'Try a short, comfortable breathing guide. Stop if it does not feel right.' },
  { id: 'quiet-pause', label: 'Take a quiet pause', prompt: 'Take a brief pause somewhere comfortable, if that suits you today.' },
  { id: 'gentle-movement', label: 'Choose gentle movement', prompt: 'Consider a comfortable movement break, if that feels right for you.' },
  { id: 'short-reflection', label: 'Write a short reflection', prompt: 'Jot down what you notice or what you need right now.' },
] as const

export type PlaybookActionId = typeof playbookActions[number]['id']
export type PlaybookHelpfulness = typeof playbookHelpfulness[number]

export const playbookActionIds = playbookActions.map((action) => action.id) as [PlaybookActionId, ...PlaybookActionId[]]
export const playbookHelpfulness = ['helpful', 'not-helpful', 'unsure'] as const

export function getPlaybookAction(id: PlaybookActionId) {
  return playbookActions.find((action) => action.id === id)!
}