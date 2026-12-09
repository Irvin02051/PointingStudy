import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFileRun, fileAttempt, startFileRun, continueFileRun, pauseFileRun } from './engine'
import { scenarioFor, folderFiles, canBrowse, taskMessage } from './workspace'
import { buttonGeometries } from './geometry'
import { tasks, files } from './tasks'
const geometry = { width: 1200, height: 450 }

test('successful operations produce concrete folder and selected-file states; each scenario resets', () => {
  let run = startFileRun(createFileRun('fixed'), geometry, 0)
  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i]
    assert.equal(canBrowse(run), false)
    const before = scenarioFor(run)
    assert.equal(before.items.length, 4)
    assert.ok(before.items.every(file => !file.starred && !file.archived))
    assert.equal(before.selectedId, String(task.file))
    const button = buttonGeometries(run.assistance.sizes).find(item => item.action === task.action)!
    run = fileAttempt(run, button, i * 1000 + 100)
    const after = scenarioFor(run)
    const original = after.items[task.file]
    const selected = after.items.find(file => file.id === after.selectedId)!
    assert.equal(canBrowse(run), true)
    if (task.action === 'Star') {
      assert.equal(original.starred, true)
      assert.deepEqual(folderFiles(after.items, 'starred'), [original])
      assert.equal(taskMessage(run), `${original.name} added to Starred.`)
    }
    if (task.action === 'Archive') {
      assert.equal(original.archived, true)
      assert.ok(!folderFiles(after.items, 'project').includes(original))
      assert.deepEqual(folderFiles(after.items, 'archived'), [original])
      assert.equal(taskMessage(run), `${original.name} moved to Archived.`)
    }
    if (task.action === 'Duplicate') {
      assert.equal(after.items.length, 5)
      assert.notEqual(selected.id, original.id)
      assert.equal(selected.fixture, original.fixture)
      assert.equal(selected.type, original.type)
      assert.equal(selected.size, original.size)
      assert.equal(selected.content, original.content)
      assert.match(selected.name, / copy\./)
      assert.equal(taskMessage(run), `${selected.name} created and selected.`)
    }
    if (task.action === 'Preview') assert.equal(taskMessage(run), `${original.name} is open in the document preview.`)
    run = continueFileRun(run, (i + 1) * 1000)
  }
  assert.equal(run.status, 'complete')
  assert.equal(scenarioFor(createFileRun('fixed')).items.length, 4)
})
test('wrong actions preserve files and measurements and show the requested instruction', () => {
  let run = startFileRun(createFileRun('selective'), geometry, 0)
  run = fileAttempt(run, { x: 336, y: 34 }, 100)
  assert.equal(run.clicks[0].outcome, 'wrong')
  assert.equal(run.status, 'running')
  assert.equal(run.enlargements.length, 0)
  assert.equal(taskMessage(run), 'You chose Archive. This task asks you to Preview proposal.pdf.')
  assert.ok(scenarioFor(run).items.every(file => !file.archived && !file.starred))
  assert.equal(scenarioFor(run).items[0].name, files[0].name)
})
test('folder browsing stays locked while running, paused or invalidated', () => {
  assert.equal(canBrowse(createFileRun('fixed')), true)
  const active = startFileRun(createFileRun('fixed'), geometry, 0)
  assert.equal(canBrowse(active), false)
  assert.equal(canBrowse(pauseFileRun(active, 100)), false)
  const completed = fileAttempt(active, { x: 48, y: 34 }, 200)
  assert.equal(canBrowse(completed), true)
  assert.equal(canBrowse({ ...completed, geometryChanged: true }), false)
})

test('miss-location sizing chooses the smallest covering candidate and caps', async () => {
  const { locationWidth } = await import('./engine')
  for (const [offset, expected] of [[13,32],[15,40],[18,40],[19,48],[25,48]]) {
    const choice = locationWidth([{x:offset,y:0},{x:0,y:offset}],{x:0,y:0})
    assert.equal(choice.requiredWidth,2*(offset+2)); assert.equal(choice.selectedWidth,expected)
  }
})
test('location pairs retain evidence, reject distant/wrong hits, reset and round-trip', async () => {
  const { encodeRuns, decodeRuns, summariesCsv } = await import('./records')
  let run = startFileRun(createFileRun('locations'),geometry,0)
  run = fileAttempt(run,{x:61,y:34},10)
  run = fileAttempt(run,{x:61,y:34},20)
  assert.equal(run.assistance.sizes.Preview,32)
  assert.equal(run.decisions?.[0].supportingEventIds.length,2)
  assert.equal(run.clicks[1].outcome,'miss')
  run = fileAttempt(run,{x:48,y:94},30)
  assert.equal(run.assistance.pending,null)
  run = fileAttempt(run,{x:144,y:34},40)
  assert.equal(run.clicks[3].outcome,'wrong')
  run = fileAttempt(run,{x:48,y:34},50)
  run = continueFileRun(run,100)
  assert.equal(run.assistance.sizes.Preview,24)
  for(let i=1;i<tasks.length;i++) {
    const b=buttonGeometries(run.assistance.sizes).find(b=>b.action===tasks[i].action)!
    run=fileAttempt(run,b,100*i+50);run=continueFileRun(run,100*(i+1))
  }
  assert.deepEqual(decodeRuns(encodeRuns([run])),[run])
  assert.ok(summariesCsv([run]).includes(run.runId!))
  assert.throws(()=>decodeRuns('{"version":99,"runs":[]}'))
  const legacy={...run,runId:undefined,sessionId:undefined,ratings:undefined}
  assert.equal(decodeRuns(JSON.stringify([legacy]))[0].runId,undefined)
})
