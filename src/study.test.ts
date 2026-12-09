import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attempt, centerFor, checkGeometry, createRun, nextDiameter, pause, resume, start, summarize, trialCount } from './study'
import type { Condition } from './study'
const geometry = { width: 1000, height: 400 }
const hit = (run: ReturnType<typeof createRun>, now: number) => attempt(run, centerFor(run.trials.length, run.geometry), now)

test('only the second and fourth misses enlarge, up to 48 pixels', () => {
  let diameter = 24
  const expected = [24, 24, 36, 36, 48, 48, 48, 48]
  expected.forEach((size, misses) => {
    diameter = nextDiameter('adaptive', diameter, misses)
    assert.equal(diameter, size)
  })
  assert.equal(nextDiameter('adaptive', 48, 2), 48)
  assert.equal(nextDiameter('adaptive', 48, 20), 48)
})
test('triggering clicks remain misses with original diameters and fixed center', () => {
  let run = start(createRun('adaptive'), geometry, 100)
  const center = centerFor(0, geometry)
  const points = [
    { x: 0, y: 0 }, { x: center.x + 15, y: center.y },
    { x: 0, y: 0 }, { x: center.x + 21, y: center.y },
    { x: 0, y: 0 },
  ]
  points.forEach((point, index) => {
    run = attempt(run, point, 200 + index * 100)
    assert.equal(run.trials.length, 0)
    assert.equal(run.diameter, [24, 36, 36, 48, 48][index])
    assert.deepEqual(centerFor(run.trials.length, run.geometry), center)
    assert.deepEqual(run.clicks[index], {
      ...point, diameter: [24, 24, 36, 36, 48][index], elapsedMs: 100 + index * 100, hit: false,
    })
  })
  run = attempt(run, { x: center.x + 21, y: center.y }, 700)
  const trial = run.trials[0]
  assert.equal(trial.diameter, 48)
  assert.equal(trial.misses, 5)
  assert.equal(trial.durationMs, 600)
  assert.deepEqual(trial.enlargements, [
    { previousDiameter: 24, newDiameter: 36, elapsedMs: 200 },
    { previousDiameter: 36, newDiameter: 48, elapsedMs: 400 },
  ])
  assert.equal(trial.clicks[5].hit, true)
  assert.equal(trial.clicks[5].diameter, 48)
  assert.deepEqual(summarize(run.trials), { completed: 1, meanMs: 600, misses: 5, missPercentage: 5 / 6 * 100 })
  assert.equal(run.diameter, 24)
  assert.deepEqual(run.clicks, [])
  assert.deepEqual(run.enlargements, [])
  run = hit(run, 800)
  assert.equal(run.trials[1].diameter, 24)
  assert.equal(run.trials[1].durationMs, 100)
  assert.deepEqual(run.trials[1].enlargements, [])
})
test('restart clears an enlarged in-progress trial and resets size', () => {
  let run = createRun('adaptive')
  assert.equal(attempt(run, { x: 0, y: 0 }, 1), run)
  run = start(run, geometry, 100)
  for (let i = 0; i < 4; i++) run = attempt(run, { x: 0, y: 0 }, 200 + i)
  assert.equal(run.diameter, 48)
  run = createRun(run.condition)
  assert.equal(run.status, 'ready')
  assert.equal(run.diameter, 24)
  assert.deepEqual(run.trials, [])
  assert.deepEqual(run.clicks, [])
  assert.deepEqual(run.enlargements, [])
  assert.equal(run.elapsedMs, 0)
})
test('Fixed and Always enlarged never change size on misses or new trials', () => {
  for (const condition of ['fixed', 'enlarged'] as Condition[]) {
    const diameter = condition === 'fixed' ? 24 : 48
    let run = start(createRun(condition), geometry, 0)
    for (let i = 1; i <= 8; i++) {
      run = attempt(run, { x: 0, y: 0 }, i * 10)
      assert.equal(run.diameter, diameter)
    }
    run = hit(run, 100)
    assert.equal(run.diameter, diameter)
    assert.deepEqual(run.trials[0].enlargements, [])
    assert.ok(run.trials[0].clicks.every(click => click.diameter === diameter))
    assert.equal(createRun(condition).diameter, diameter)
  }
})
test('enlargement retains all active time across pauses', () => {
  let run = start(createRun('adaptive'), geometry, 100)
  run = attempt(run, { x: 0, y: 0 }, 150)
  run = pause(run, 200)
  assert.equal(attempt(run, { x: 0, y: 0 }, 500), run)
  run = resume(run, 1000)
  run = attempt(run, { x: 0, y: 0 }, 1100)
  assert.equal(run.diameter, 36)
  run = pause(run, 1200)
  run = resume(run, 2000)
  run = attempt(run, { x: 0, y: 0 }, 2050)
  run = attempt(run, { x: 0, y: 0 }, 2100)
  run = hit(run, 2200)
  assert.equal(run.trials[0].durationMs, 500)
  assert.deepEqual(run.trials[0].enlargements.map(event => event.elapsedMs), [200, 400])
  assert.deepEqual(run.trials[0].clicks.map(click => click.elapsedMs), [50, 200, 350, 400, 500])
})
test('pause disables attempts and excludes multiple paused intervals', () => {
  let run = start(createRun('fixed'), geometry, 100)
  run = pause(run, 200)
  assert.equal(hit(run, 500), run)
  run = resume(run, 1000)
  run = pause(run, 1100)
  run = resume(run, 2000)
  run = hit(run, 2100)
  assert.equal(run.trials[0].durationMs, 300)
  assert.equal(run.trials[0].clicks[0].elapsedMs, 300)
})
test('only task-area attempts count and hit geometry is circular', () => {
  let run = start(createRun('fixed'), geometry, 0)
  assert.equal(attempt(run, { x: -1, y: 0 }, 1), run)
  assert.equal(attempt(run, { x: 1000, y: 10 }, 1), run)
  const center = centerFor(0, geometry)
  run = attempt(run, { x: center.x + 11, y: center.y + 11 }, 20)
  assert.equal(run.trials.length, 0)
  run = attempt(run, { x: center.x + 11, y: center.y }, 30)
  assert.equal(run.trials.length, 1)
  assert.equal(run.trials[0].misses, 1)
})
test('geometry change pauses and requires a fresh run, even if restored', () => {
  let run = start(createRun('adaptive'), geometry, 100)
  assert.equal(checkGeometry(run, geometry, 150), run)
  run = checkGeometry(run, { ...geometry, width: 999 }, 200)
  assert.equal(run.status, 'paused')
  assert.equal(run.geometryChanged, true)
  assert.equal(resume(run, 300), run)
  assert.equal(checkGeometry(run, geometry, 400).geometryChanged, true)
  assert.equal(createRun(run.condition).geometryChanged, false)
})
test('every mode completes 12 trials at the same centers with real summaries', () => {
  const centers: unknown[] = []
  for (const condition of ['fixed', 'enlarged', 'adaptive'] as Condition[]) {
    let run = start(createRun(condition), geometry, 0)
    run = attempt(run, { x: 0, y: 0 }, 50)
    for (let i = 0; i < trialCount; i++) run = hit(run, (i + 1) * 100)
    assert.equal(run.status, 'complete')
    assert.equal(hit(run, 2000), run)
    assert.deepEqual(summarize(run.trials), { completed: 12, meanMs: 100, misses: 1, missPercentage: 1 / 13 * 100 })
    centers.push(run.trials.map(trial => trial.center))
    for (const { center } of run.trials) {
      assert.ok(center.x >= 24 && center.x <= geometry.width - 24)
      assert.ok(center.y >= 24 && center.y <= geometry.height - 24)
    }
  }
  assert.deepEqual(centers[0], centers[1])
  assert.deepEqual(centers[1], centers[2])
})
test('each trial including the last enlarges independently and resets for the next', () => {
  let run = start(createRun('adaptive'), geometry, 0)
  for (let i = 0; i < trialCount; i++) {
    assert.equal(run.diameter, 24)
    run = attempt(run, { x: 0, y: 0 }, i * 100 + 10)
    run = attempt(run, { x: 0, y: 0 }, i * 100 + 20)
    assert.equal(run.diameter, 36)
    run = hit(run, i * 100 + 90)
  }
  assert.equal(run.status, 'complete')
  assert.ok(run.trials.every(trial => trial.diameter === 36 && trial.enlargements.length === 1))
  assert.equal(createRun(run.condition).diameter, 24)
})
