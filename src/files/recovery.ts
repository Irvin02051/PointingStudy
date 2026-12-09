import { locationWidth } from './engine'
import type { FileRun, FileTrial } from './engine'
import { boundaryDistance } from './geometry'
import type { ButtonGeometry } from './geometry'
import { fixedStepWidth, inferCandidate } from './policy'
import type { Point } from '../study'
export function coverage(point: Point, center: Point, fixedWidth: number, locationSize: number) {
  const inside = (size: number) => boundaryDistance(point, { ...center, size, action: 'Preview' }) === 0
  return inside(fixedWidth) ? inside(locationSize) ? 'both' : 'fixed-only' : inside(locationSize) ? 'locations-only' : 'neither'
}
function valid(b: ButtonGeometry | undefined): b is ButtonGeometry { return !!b && [b.x,b.y,b.size].every(Number.isFinite) && b.size>0 }
export function analyzeTask(task: FileTrial) {
  const growths = (task.enlargements ?? []).filter(e=>e.newSize>e.previousSize)
  const firstRequested = growths.findIndex(e=>e.action===task.instructedAction)
  return growths.map((event, eventIndex)=>{
    const matches = (task.decisions ?? []).filter(d=>d.action===event.action && d.elapsedMs===event.elapsedMs && d.previousWidth===event.previousSize && d.resultingWidth===event.newSize)
    const decision = matches.length===1 ? matches[0] : undefined
    const ids = decision?.supportingEventIds ?? []
    const indices = ids.map(id=>task.clicks.findIndex(c=>c.eventId===id))
    const timestampMatches = task.clicks.map((c,i)=>c.elapsedMs===event.elapsedMs && c.outcome==='miss'?i:-1).filter(i=>i>=0)
    const trigger = ids.length===2 ? indices[1] : timestampMatches.length===1 ? timestampMatches[0] : -1
    const next = trigger>=0 ? task.clicks[trigger+1] : undefined
    const before = trigger>=0 ? task.clicks[trigger].buttons?.find(b=>b.action===event.action) : undefined
    const pre = valid(before) && before.size===event.previousSize ? before : null
    const post = pre ? {...pre,size:event.newSize} : null
    const requestedGrew = event.action===task.instructedAction
    const recovery = next ? next.outcome==='correct' : null
    const region = requestedGrew && recovery && pre && post && Number.isFinite(next!.x) && Number.isFinite(next!.y) && boundaryDistance(next!,post)===0 ? boundaryDistance(next!,pre)===0 ? 'old area' : 'added area' : null
    let comparison: { fixedWidth:number; locationWidth:number; displayedWidth:number; coverage:ReturnType<typeof coverage> | null } | null = null
    if (eventIndex===firstRequested && event.previousSize===24 && pre && ids.length===2 && indices[0]>=0 && indices[1]===indices[0]+1) {
      const pair = indices.map(i=>task.clicks[i])
      const qualifies = pair.every(c=>{
        const b=c.buttons?.find(b=>b.action===event.action)
        if(c.outcome!=='miss' || !valid(b) || b.size!==24 || b.x!==pre.x || b.y!==pre.y || !c.buttons || c.buttons.length<2 || !c.buttons.every(valid)) return false
        if(c.buttons.some(b=>boundaryDistance(c,b)===0)) return false
        const inference=inferCandidate(c,c.buttons,'selective')
        return inference.candidate===event.action && !inference.proximityRejected && !inference.ambiguityRejected
      })
      if(qualifies) {
        const fixedWidth=fixedStepWidth(24), size=locationWidth(pair,pre).selectedWidth
        comparison={fixedWidth,locationWidth:size,displayedWidth:event.newSize,coverage:next && Number.isFinite(next.x) && Number.isFinite(next.y)?coverage(next,pre,fixedWidth,size):null}
      }
    }
    return { requestedAction:task.instructedAction, enlargedAction:event.action, previousWidth:event.previousSize, resultingWidth:event.newSize, preGeometry:pre, postGeometry:post, triggerEventId:trigger>=0?task.clicks[trigger].eventId ?? null:null, triggerIndex:trigger>=0?trigger:null, nextEventId:next?.eventId ?? null, nextOutcome:next?.outcome ?? null, requestedGrew, immediateRecovery:recovery, region, comparison }
  })
}
export function recoverySummary(runs: FileRun[]) {
  return (['selective','locations'] as const).map(condition=>{
    const tasks=runs.filter(r=>r.condition===condition).flatMap(r=>r.trials)
    const events=tasks.flatMap(analyzeTask)
    const observed=events.filter(e=>e.immediateRecovery!==null)
    const other=observed.filter(e=>!e.requestedGrew)
    const classifiable=events.filter(e=>e.region!==null)
    const comparisons=events.flatMap(e=>e.comparison?.coverage?[e.comparison.coverage]:[])
    return { condition, completedTasks:tasks.length, enlargedTasks:tasks.filter(t=>analyzeTask(t).length>0).length, enlargements:events.length, observedNext:observed.length, recoveries:observed.filter(e=>e.immediateRecovery).length, otherObserved:other.length, otherRecoveries:other.filter(e=>e.immediateRecovery).length, classifiableSuccesses:classifiable.length, addedAreaSuccesses:classifiable.filter(e=>e.region==='added area').length, comparisons:comparisons.length, both:comparisons.filter(c=>c==='both').length, fixedOnly:comparisons.filter(c=>c==='fixed-only').length, locationsOnly:comparisons.filter(c=>c==='locations-only').length, neither:comparisons.filter(c=>c==='neither').length }
  })
}
export function recoveryText(e: ReturnType<typeof analyzeTask>[number]) {
  return `${e.enlargedAction} grew from ${e.previousWidth} to ${e.resultingWidth} px. ${e.requestedGrew?'The requested button grew.':'A different button grew.'} ${e.immediateRecovery===null?'Next click unavailable.':e.immediateRecovery?`The next click selected ${e.requestedAction}${e.region?' in the '+e.region:' (geometric classification unavailable)'}.`:`The next click was ${e.nextOutcome==='wrong'?'a wrong-action selection':'an empty-space miss'}.`} ${e.comparison?`Displayed width: ${e.comparison.displayedWidth} px; fixed-step: ${e.comparison.fixedWidth} px; miss-location: ${e.comparison.locationWidth} px. Recorded-click coverage: ${e.comparison.coverage ?? 'unavailable'}.`:'Width comparison unavailable or not eligible.'}`
}
