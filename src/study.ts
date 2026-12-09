export type Condition = 'fixed' | 'enlarged' | 'adaptive'
export type Point = { x: number; y: number }
export type Geometry = { width: number; height: number }
export type Attempt = Point & { diameter: number; elapsedMs: number; hit: boolean }
export type Enlargement = { previousDiameter: number; newDiameter: number; elapsedMs: number }
export type Trial = {
  condition: Condition; trialNumber: number; diameter: number; center: Point
  durationMs: number; misses: number; clicks: Attempt[]; enlargements: Enlargement[]
}
export type Run = {
  condition: Condition; status: 'ready' | 'running' | 'paused' | 'complete'
  diameter: number; geometry: Geometry; trials: Trial[]; clicks: Attempt[]; enlargements: Enlargement[]
  elapsedMs: number; activeSince: number; geometryChanged: boolean
}
export const labels: Record<Condition, string> = {
  fixed: 'Fixed', enlarged: 'Always enlarged', adaptive: 'Adaptive',
}
export const positions = [
  [.63, .51], [.70, .57], [.18, .24], [.25, .31], [.83, .77], [.75, .68],
  [.16, .79], [.23, .70], [.79, .18], [.68, .26], [.35, .58], [.43, .48],
] as const
export const trialCount = positions.length
export function initialDiameter(condition: Condition) { return condition === 'enlarged' ? 48 : 24 }
export function nextDiameter(condition: Condition, diameter: number, misses: number) {
  if (condition !== 'adaptive') return diameter
  if (misses === 2) return Math.max(diameter, 36)
  if (misses === 4) return 48
  return diameter
}
export function createRun(condition: Condition): Run {
  return { condition, status: 'ready', diameter: initialDiameter(condition), geometry: { width: 0, height: 0 },
    trials: [], clicks: [], enlargements: [], elapsedMs: 0, activeSince: 0, geometryChanged: false }
}
export function centerFor(index: number, geometry: Geometry): Point {
  const [x, y] = positions[Math.min(index, trialCount - 1)]
  return { x: 24 + x * (geometry.width - 48), y: 24 + y * (geometry.height - 48) }
}
export function start(run: Run, geometry: Geometry, now: number): Run {
  if (run.status !== 'ready' || geometry.width < 48 || geometry.height < 48) return run
  return { ...run, geometry, status: 'running', activeSince: now }
}
export function activeDuration(run: { elapsedMs: number; activeSince: number; status: string }, now: number) {
  return run.elapsedMs + (run.status === 'running' ? now - run.activeSince : 0)
}
export function pause(run: Run, now: number): Run {
  return run.status === 'running' ? { ...run, status: 'paused', elapsedMs: activeDuration(run, now) } : run
}
export function resume(run: Run, now: number): Run {
  return run.status === 'paused' && !run.geometryChanged ? { ...run, status: 'running', activeSince: now } : run
}
export function checkGeometry(run: Run, geometry: Geometry, now: number): Run {
  if (!['running', 'paused'].includes(run.status)) return run
  if (geometry.width === run.geometry.width && geometry.height === run.geometry.height) return run
  return { ...pause(run, now), geometryChanged: true }
}
export function attempt(run: Run, point: Point, now: number): Run {
  if (run.status !== 'running' || point.x < 0 || point.y < 0 || point.x >= run.geometry.width || point.y >= run.geometry.height) return run
  const center = centerFor(run.trials.length, run.geometry)
  const hit = Math.hypot(point.x - center.x, point.y - center.y) <= run.diameter / 2
  const durationMs = activeDuration(run, now)
  // Classify and record using the diameter BEFORE this click can enlarge the target.
  const clicks = [...run.clicks, { ...point, diameter: run.diameter, elapsedMs: durationMs, hit }]
  const misses = clicks.filter(click => !click.hit).length
  if (!hit) {
    const diameter = nextDiameter(run.condition, run.diameter, misses)
    const enlargements = diameter > run.diameter
      ? [...run.enlargements, { previousDiameter: run.diameter, newDiameter: diameter, elapsedMs: durationMs }]
      : run.enlargements
    return { ...run, clicks, diameter, enlargements }
  }
  const complete = run.trials.length + 1 === trialCount
  const trial: Trial = { condition: run.condition, trialNumber: run.trials.length + 1,
    diameter: run.diameter, center, durationMs, misses, clicks,
    enlargements: run.enlargements }
  return { ...run, trials: [...run.trials, trial], clicks: [], enlargements: [], elapsedMs: 0, activeSince: now,
    diameter: complete ? run.diameter : initialDiameter(run.condition), status: complete ? 'complete' : 'running' }
}
export function summarize(trials: Trial[]) {
  const misses = trials.reduce((sum, trial) => sum + trial.misses, 0)
  const clicks = trials.reduce((sum, trial) => sum + trial.clicks.length, 0)
  return { completed: trials.length, meanMs: trials.length ? trials.reduce((sum, trial) => sum + trial.durationMs, 0) / trials.length : 0,
    misses, missPercentage: clicks ? misses / clicks * 100 : 0 }
}
