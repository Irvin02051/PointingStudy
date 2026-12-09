export const actions = ['Preview', 'Star', 'Duplicate', 'Archive'] as const
export type Action = typeof actions[number]
export const files = [
  { name: 'proposal.pdf', type: 'PDF document', size: '248 KB', content: 'Project proposal\nAdaptive Target Sizing Based on Pointing Difficulty\nExploring assistance for small interface targets.' },
  { name: 'budget.xlsx', type: 'Spreadsheet', size: '18 KB', content: 'Study budget\nPrinting: $20\nParticipant compensation: to be determined' },
  { name: 'meeting-notes.txt', type: 'Text document', size: '3 KB', content: 'Team meeting notes\nPrepare the prototype demonstration.\nReview the study protocol before recruitment.' },
  { name: 'draft-outline.md', type: 'Markdown', size: '5 KB', content: '# Study outline\nIntroduction\nMethod\nEvaluation plan\nLimitations' },
]
export const tasks: { id: string; file: number; action: Action }[] = [
  { id: 'file-01', file: 0, action: 'Preview' }, { id: 'file-02', file: 1, action: 'Star' },
  { id: 'file-03', file: 2, action: 'Duplicate' }, { id: 'file-04', file: 3, action: 'Archive' },
  { id: 'file-05', file: 1, action: 'Preview' }, { id: 'file-06', file: 0, action: 'Duplicate' },
  { id: 'file-07', file: 2, action: 'Archive' }, { id: 'file-08', file: 3, action: 'Star' },
]
