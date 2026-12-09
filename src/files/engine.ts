import { missLocationSizing } from './config'
import type { Geometry, Point } from '../study'
import { activeDuration } from '../study'
import { boundaryDistance, buttonGeometries, insideToolbar } from './geometry'
import type { ButtonGeometry } from './geometry'
import { assist, freshAssistance, inferCandidate, fixedStepWidth } from './policy'
import type { Assistance, FileCondition } from './policy'
import { tasks } from './tasks'
import type { Action } from './tasks'
export type FileClick = Point & { eventId?: string; sessionId?: string; runId?: string; taskId?: string; condition?: FileCondition; rejectionReason?: string | null; elapsedMs: number; buttons: ButtonGeometry[]; outcome: 'correct' | 'wrong' | 'miss'; action: Action | null; candidate: Action | null; proximityRejected: boolean; ambiguityRejected: boolean }
export type FileEnlargement = { action: Action; previousSize: number; newSize: number; elapsedMs: number }
export type SizingDecision = { supportingEventIds: string[]; action: Action; requiredWidth: number; selectedWidth: number; previousWidth: number; resultingWidth: number; capReached: boolean; exceededCap: boolean; elapsedMs: number }
export type FileTrial = { decisions?: SizingDecision[]; condition: FileCondition; taskId: string; instructedAction: Action; durationMs: number; clicks: FileClick[]; enlargements: FileEnlargement[] }
export type FileRun = {
  sessionId?: string; runId?: string; participantCode?: string; ratings?: (number | null)[]; decisions?: SizingDecision[];
  condition: FileCondition; status: 'ready' | 'running' | 'paused' | 'feedback' | 'complete'; index: number
  assistance: Assistance; clicks: FileClick[]; enlargements: FileEnlargement[]; trials: FileTrial[]
  activeSince: number; elapsedMs: number; geometry: Geometry; geometryChanged: boolean; feedback: string
}
const sessionId = crypto.randomUUID()
export function locationWidth(points: Point[], center: Point) {
  const requiredWidth = 2 * (Math.max(...points.flatMap(p => [Math.abs(p.x-center.x), Math.abs(p.y-center.y)])) + missLocationSizing.safetyMarginPx)
  return { requiredWidth, selectedWidth: missLocationSizing.candidates.find(w => w >= requiredWidth) ?? 48 }
}
export function createFileRun(condition: FileCondition): FileRun {
  return { sessionId, runId: crypto.randomUUID(), participantCode: 'P-' + crypto.randomUUID().slice(0, 8), ratings: [null, null, null], decisions: [], condition, status: 'ready', index: 0, assistance: freshAssistance(condition), clicks: [], enlargements: [], trials: [], activeSince: 0, elapsedMs: 0, geometry: { width: 0, height: 0 }, geometryChanged: false, feedback: '' }
}
function elapsed(run: FileRun, now: number) { return activeDuration(run, now) }
export function startFileRun(run: FileRun, geometry: Geometry, now: number): FileRun {
  return run.status === 'ready' ? { ...run, status: 'running', geometry, activeSince: now } : run
}
export function pauseFileRun(run: FileRun, now: number): FileRun {
  return run.status === 'running' ? { ...run, status: 'paused', elapsedMs: elapsed(run, now) } : run
}
export function checkFileGeometry(run: FileRun, geometry: Geometry, now: number): FileRun {
  if (run.status === 'ready' || run.status === 'complete' || (run.geometry.width === geometry.width && run.geometry.height === geometry.height)) return run
  return { ...pauseFileRun(run, now), geometryChanged: true }
}
export function resumeFileRun(run: FileRun, now: number): FileRun {
  return run.status === 'paused' && !run.geometryChanged ? { ...run, status: 'running', activeSince: now } : run
}
export function continueFileRun(run: FileRun, now: number): FileRun {
  if (run.status !== 'feedback' || run.geometryChanged) return run
  if (run.index === tasks.length - 1) return { ...run, status: 'complete' }
  return { ...run, status: 'running', index: run.index + 1, decisions: [], assistance: freshAssistance(run.condition), clicks: [], enlargements: [], activeSince: now, elapsedMs: 0, feedback: '' }
}
export function fileAttempt(run: FileRun, point: Point, now: number): FileRun {
  if (run.status !== 'running' || run.geometryChanged || !insideToolbar(point)) return run
  const buttons = buttonGeometries(run.assistance.sizes).map(b => ({ ...b, bounds: { left: b.x-b.size/2, top: b.y-b.size/2, right: b.x+b.size/2, bottom: b.y+b.size/2 } }))
  const hit = buttons.find(button => boundaryDistance(point, button) === 0)
  const durationMs = elapsed(run, now)
  const task = tasks[run.index]
  const inference = hit ? { candidate: null, proximityRejected: false, ambiguityRejected: false } : inferCandidate(point, buttons, run.condition)
  const outcome = hit ? hit.action === task.action ? 'correct' : 'wrong' : 'miss'
  const clicks: FileClick[] = [...run.clicks, { ...point, eventId: crypto.randomUUID(), sessionId: run.sessionId, runId: run.runId, taskId: task.id, condition: run.condition, rejectionReason: inference.proximityRejected && inference.ambiguityRejected ? 'distant and ambiguous' : inference.proximityRejected ? 'distant' : inference.ambiguityRejected ? 'ambiguous' : null, elapsedMs: durationMs, buttons, outcome, action: hit?.action ?? null, ...inference }]
  const assistance = hit ? { ...run.assistance, pending: null, count: 0 } : assist(run.assistance, inference)
  const decisions = [...(run.decisions ?? [])]
  if (!hit && inference.candidate && !inference.proximityRejected && !inference.ambiguityRejected && run.assistance.pending === inference.candidate && run.assistance.count === 1) {
    const button = buttons.find(b => b.action === inference.candidate)!
    const supporting = [run.clicks.at(-1)!, clicks.at(-1)!]
    const choice = locationWidth(supporting, button)
    const selectedWidth = run.condition === 'locations' ? choice.selectedWidth : fixedStepWidth(button.size)
    assistance.sizes = { ...assistance.sizes, [button.action]: Math.max(button.size, selectedWidth) }
    decisions.push({ action: button.action, supportingEventIds: supporting.map(c => c.eventId!), requiredWidth: choice.requiredWidth, selectedWidth, previousWidth: button.size, resultingWidth: assistance.sizes[button.action], capReached: assistance.sizes[button.action] === 48, exceededCap: choice.requiredWidth > 48, elapsedMs: durationMs })
  }
  const enlargements = [...run.enlargements]
  for (const button of buttons) {
    if (assistance.sizes[button.action] > button.size) enlargements.push({ action: button.action, previousSize: button.size, newSize: assistance.sizes[button.action], elapsedMs: durationMs })
  }
  if (outcome !== 'correct') return { ...run, assistance, clicks, enlargements, decisions, feedback: outcome === 'wrong' ? `${hit!.action} selected. Try the requested action.` : 'No action selected. Try again.' }
  const trial: FileTrial = { condition: run.condition, taskId: task.id, instructedAction: task.action, durationMs, clicks, enlargements, decisions }
  return { ...run, status: 'feedback', decisions, assistance, clicks, enlargements, elapsedMs: durationMs, trials: [...run.trials, trial], feedback: `${task.action} complete.` }
}
export function summarizeFiles(run: FileRun) {
  const clicks = run.trials.flatMap(trial => trial.clicks)
  return { completed: run.trials.length, meanMs: run.trials.length ? run.trials.reduce((sum, trial) => sum + trial.durationMs, 0) / run.trials.length : 0,
    misses: clicks.filter(click => click.outcome === 'miss').length, wrong: clicks.filter(click => click.outcome === 'wrong').length,
    enlargements: run.trials.reduce((sum, trial) => sum + trial.enlargements.length, 0),
    otherEnlargements: run.trials.reduce((sum, trial) => sum + trial.enlargements.filter(event => event.action !== trial.instructedAction).length, 0) }
}
