import type { FileClick, FileRun, FileTrial } from './engine'
import { inferCandidate } from './policy'
import { actions } from './tasks'
import { insideToolbar } from './geometry'

// Only evidence is accepted here: the instruction is deliberately not an input.
export function replayDecisions(pair: FileClick[]) {
  const geometry = pair.map(click => {
    if (!Number.isFinite(click.x) || !Number.isFinite(click.y) || !Array.isArray(click.buttons) || click.buttons.length !== actions.length) return null
    const ordered = actions.map(action => click.buttons.find(button => button.action === action))
    if (!ordered.every(button => button && Number.isFinite(button.x) && Number.isFinite(button.y) && Number.isFinite(button.size) && button.size > 0)) return null
    return ordered as FileClick['buttons']
  })
  if (pair.length !== 2 || geometry.some(buttons => !buttons)) return null
  // Stable distance sorting in inferCandidate breaks ties in canonical toolbar order.
  const nearest = inferCandidate(pair[1], geometry[1]!, 'nearest').candidate!
  const selective = pair.map((click,i) => inferCandidate(click, geometry[i]!, 'selective'))
  const qualifies = selective.every(result => !result.proximityRejected && !result.ambiguityRejected)
    && selective[0].candidate === selective[1].candidate
  return { nearest, selective: qualifies ? selective[1].candidate! : 'Wait' as const }
}
export function replayTask(task: FileTrial) {
  const clicks = task.clicks ?? []
  const second = clicks.findIndex((click,i) => i>0 && click.outcome==='miss' && clicks[i-1].outcome==='miss' && insideToolbar(click) && insideToolbar(clicks[i-1]))
  const pair = second<0 ? [] : clicks.slice(second-1,second+1)
  const decisions = pair.length ? replayDecisions(pair) : null
  const score = (decision: string) => decision==='Wait' ? 'waited' : decision===task.instructedAction ? 'matched' : 'other'
  return { taskId:task.taskId, requestedAction:task.instructedAction, status:second<0?'No consecutive misses':decisions?'Compared':'Geometry unavailable', supportingClickIds:pair.map(c=>c.eventId ?? null), supportingClickIndices:second<0?[]:[second-1,second], decisions,
    scores:decisions?{nearest:score(decisions.nearest),selective:score(decisions.selective)}:null }
}
export function replaySummary(runs: FileRun[]) {
  const tasks=runs.filter(run=>run.status==='complete').flatMap(run=>run.trials).map(replayTask)
  const compared=tasks.filter(task=>task.scores)
  const count=(rule:'nearest'|'selective',score:string)=>compared.filter(task=>task.scores![rule]===score).length
  return { completedTasks:tasks.length, qualifyingPairs:tasks.filter(task=>task.status!=='No consecutive misses').length, comparablePairs:compared.length,
    nearestMatched:count('nearest','matched'),nearestOther:count('nearest','other'),nearestWaited:count('nearest','waited'),
    selectiveMatched:count('selective','matched'),selectiveOther:count('selective','other'),selectiveWaited:count('selective','waited'),
    nearestOtherSelectiveWaited:compared.filter(t=>t.scores!.nearest==='other' && t.scores!.selective==='waited').length,
    nearestMatchedSelectiveWaited:compared.filter(t=>t.scores!.nearest==='matched' && t.scores!.selective==='waited').length }
}
