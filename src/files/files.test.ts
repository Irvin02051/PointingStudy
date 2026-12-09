import { createToolbarClickGate } from './pointer'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boundaryDistance, buttonGeometries } from './geometry'
import { assist, freshAssistance, inferCandidate } from './policy'
import { checkFileGeometry, continueFileRun, createFileRun, fileAttempt, pauseFileRun, resumeFileRun, startFileRun, summarizeFiles } from './engine'
import { tasks } from './tasks'
const geometry = { width: 1000, height: 430 }
const start = () => startFileRun(createFileRun('selective'), geometry, 0)
const miss = { x: 65, y: 34 }

test('square boundary distances include edges and corners', () => {
  const button = buttonGeometries(freshAssistance().sizes)[0]
  assert.equal(boundaryDistance({ x: 48, y: 34 }, button), 0)
  assert.equal(boundaryDistance({ x: 60, y: 34 }, button), 0)
  assert.equal(boundaryDistance({ x: 65, y: 34 }, button), 5)
  assert.equal(boundaryDistance({ x: 63, y: 50 }, button), 5)
})
test('selective proximity and ambiguity cutoffs, baseline ignores rejection', () => {
  const buttons = buttonGeometries(freshAssistance().sizes)
  assert.equal(inferCandidate({ x: 72, y: 34 }, buttons, 'selective').proximityRejected, false)
  assert.equal(inferCandidate({ x: 73, y: 34 }, buttons, 'selective').proximityRejected, true)
  assert.equal(inferCandidate({ x: 96, y: 34 }, buttons, 'selective').ambiguityRejected, true)
  assert.equal(inferCandidate({ x: 92, y: 34 }, buttons, 'selective').ambiguityRejected, false)
  assert.equal(inferCandidate({ x: 93, y: 34 }, buttons, 'selective').ambiguityRejected, true)
  const nearest = inferCandidate({ x: 96, y: 95 }, buttons, 'nearest')
  assert.equal(nearest.proximityRejected, false)
  assert.equal(nearest.ambiguityRejected, false)
})
test('pairs must be consecutive, same candidate; rejected misses clear them', () => {
  let state = freshAssistance()
  const infer = (x: number) => inferCandidate({ x, y: 34 }, buttonGeometries(state.sizes), 'selective')
  state = assist(state, infer(65))
  state = assist(state, infer(161))
  assert.equal(state.count, 1)
  assert.equal(state.pending, 'Star')
  state = assist(state, infer(96))
  assert.equal(state.pending, null)
  state = assist(state, infer(161))
  assert.equal(state.sizes.Star, 24)
  state = assist(state, infer(161))
  assert.equal(state.sizes.Star, 36)
  assert.equal(state.count, 0)
})
test('growth records old geometries, never executes triggering miss, caps and resets', () => {
  let run = start()
  for (let pair = 0; pair < 3; pair++) {
    const x = 48 + run.assistance.sizes.Preview / 2 + 5
    run = fileAttempt(run, { x, y: 34 }, pair * 100 + 10)
    run = fileAttempt(run, { x, y: 34 }, pair * 100 + 20)
    assert.equal(run.status, 'running')
    assert.equal(run.assistance.sizes.Preview, pair === 0 ? 36 : 48)
  }
  assert.equal(run.enlargements.length, 2)
  assert.equal(run.clicks[1].buttons[0].size, 24)
  assert.equal(run.clicks[1].outcome, 'miss')
  assert.equal(run.clicks[3].buttons[0].size, 36)
  assert.deepEqual(run.enlargements.map(event => event.elapsedMs), [20, 120])
  run = fileAttempt(run, { x: 48, y: 34 }, 300)
  assert.equal(run.status, 'feedback')
  assert.equal(run.trials[0].durationMs, 300)
  assert.equal(fileAttempt(run, miss, 500), run)
  run = continueFileRun(run, 1000)
  assert.deepEqual(run.assistance, freshAssistance())
  assert.deepEqual(run.clicks, [])
  assert.deepEqual(run.enlargements, [])
  assert.equal(run.activeSince, 1000)
  assert.deepEqual(createFileRun(run.condition).assistance, freshAssistance())
})
test('wrong-action hits clear pairs and never cause assistance', () => {
  let run = fileAttempt(start(), miss, 10)
  run = fileAttempt(run, { x: 144, y: 34 }, 20)
  assert.equal(run.status, 'running')
  assert.equal(run.clicks[1].outcome, 'wrong')
  assert.equal(run.clicks[1].candidate, null)
  assert.equal(run.assistance.pending, null)
  run = fileAttempt(run, miss, 30)
  assert.equal(run.assistance.sizes.Preview, 24)
  assert.equal(run.enlargements.length, 0)
})
test('distant misses grow baseline but not selective; fixed never grows', () => {
  for (const condition of ['fixed', 'nearest', 'selective'] as const) {
    let run = startFileRun(createFileRun(condition), geometry, 0)
    for (let i = 1; i <= 4; i++) run = fileAttempt(run, { x: 144, y: 94 }, i * 10)
    assert.equal(run.assistance.sizes.Star, condition === 'nearest' ? 48 : 24)
    if (condition === 'selective') assert.ok(run.clicks.every(click => click.proximityRejected))
  }
})
test('pause, geometry invalidation and out-of-region clicks preserve measurements', () => {
  let run = start()
  assert.equal(fileAttempt(run, { x: 400, y: 34 }, 10), run)
  run = fileAttempt(run, miss, 20)
  run = pauseFileRun(run, 100)
  assert.equal(fileAttempt(run, miss, 500), run)
  run = resumeFileRun(run, 1000)
  run = fileAttempt(run, miss, 1100)
  assert.equal(run.enlargements[0].elapsedMs, 200)
  run = fileAttempt(run, { x: 48, y: 34 }, 1200)
  assert.equal(run.trials[0].durationMs, 300)
  run = checkFileGeometry(run, { width: 999, height: 430 }, 1300)
  assert.equal(run.geometryChanged, true)
  assert.equal(continueFileRun(run, 2000), run)
  let active = checkFileGeometry(start(), { width: 900, height: 430 }, 100)
  assert.equal(active.status, 'paused')
  active = resumeFileRun(active, 200)
  assert.equal(active.status, 'paused')
})
test('eight tasks complete with actual summaries excluding feedback time', () => {
  let run = startFileRun(createFileRun('nearest'), geometry, 0)
  let time = 0
  for (const task of tasks) {
    // Grow a button unrelated to the requested action.
    const other = buttonGeometries(run.assistance.sizes).find(button => button.action !== task.action)!
    run = fileAttempt(run, { x: other.x, y: 94 }, time + 10)
    run = fileAttempt(run, { x: other.x, y: 94 }, time + 20)
    run = fileAttempt(run, { x: other.x, y: other.y }, time + 30)
    const correct = buttonGeometries(run.assistance.sizes).find(button => button.action === task.action)!
    run = fileAttempt(run, correct, time + 100)
    assert.equal(run.status, 'feedback')
    time += 1000
    run = continueFileRun(run, time)
  }
  assert.equal(run.status, 'complete')
  assert.deepEqual(summarizeFiles(run), { completed: 8, meanMs: 100, misses: 16, wrong: 8, enlargements: 8, otherEnlargements: 8 })
})

test('Resume and unchanged resize observations keep Preview active and completable', () => {
  let run = pauseFileRun(start(), 100)
  run = resumeFileRun(checkFileGeometry(run, geometry, 500), 500)
  run = checkFileGeometry(run, geometry, 510)
  assert.equal(run.status, 'running')
  assert.equal(run.geometryChanged, false)
  run = fileAttempt(run, { x: 48, y: 34 }, 600)
  assert.equal(run.status, 'feedback')
  assert.equal(run.trials[0].clicks[0].action, 'Preview')
  assert.equal(run.trials[0].durationMs, 200)
  assert.equal(run.feedback, 'Preview complete.')
  assert.equal(continueFileRun(run, 900).index, 1)
})
test('Preview border is a hit; its label remains empty space', () => {
  const border = fileAttempt(start(), { x: 36.5, y: 34 }, 100)
  assert.equal(border.status, 'feedback')
  const label = fileAttempt(start(), { x: 48, y: 70 }, 100)
  assert.equal(label.status, 'running')
  assert.equal(label.clicks[0].outcome, 'miss')
})

test('primary pointer gesture accepts a click with default isPrimary false', () => {
  const gate = createToolbarClickGate()
  gate.pointerDown({ isPrimary: true, button: 0, pointerId: 1 })
  const click = { isPrimary: false, button: 0, detail: 1, pointerId: 1 }
  assert.equal(gate.click(click), true)
  assert.equal(gate.click(click), false)
  gate.pointerDown({ isPrimary: true, button: 0, pointerId: 1 })
  // Older browsers expose MouseEvent, without pointerId, for click.
  assert.equal(gate.click({ button: 0, detail: 1 }), true)
})
test('click gate rejects non-primary, secondary-button, keyboard and canceled input', () => {
  const gate = createToolbarClickGate()
  const click = { button: 0, detail: 1, pointerId: 1 }
  gate.pointerDown({ isPrimary: false, button: 0, pointerId: 1 })
  assert.equal(gate.click(click), false)
  gate.pointerDown({ isPrimary: true, button: 2, pointerId: 1 })
  assert.equal(gate.click(click), false)
  gate.pointerDown({ isPrimary: true, button: 0, pointerId: 1 })
  assert.equal(gate.click({ ...click, detail: 0 }), false)
  gate.pointerDown({ isPrimary: true, button: 0, pointerId: 1 })
  gate.cancel()
  assert.equal(gate.click(click), false)
  gate.pointerDown({ isPrimary: true, button: 0, pointerId: 1 })
  assert.equal(gate.click({ ...click, pointerId: 2 }), false)
})
