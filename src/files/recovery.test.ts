import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFileRun, startFileRun, fileAttempt } from './engine'
import type { FileRun, FileTrial } from './engine'
import { analyzeTask, coverage, recoverySummary } from './recovery'
import { encodeRuns, summariesCsv } from './records'

test('CSV headers uniquely identify task and condition enlargement counts', () => {
  const run: FileRun = { ...createFileRun('selective'), status: 'complete', trials: [fixture(), fixture('Star')] }
  // This fixture has no embedded newlines; parse quoted CSV cells, including escaped quotes.
  const [headers, ...rows] = summariesCsv([run]).split('\r\n').map(line =>
    Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g), match => match[1].replaceAll('""', '"')))
  assert.equal(new Set(headers).size, headers.length)
  assert.equal(headers.indexOf('enlargements'), 8)
  const summaryKeys = Object.keys(recoverySummary([run])[0]).filter(key => key !== 'condition')
  assert.equal(headers.indexOf('condition_enlargements'), 13 + summaryKeys.indexOf('enlargements'))
  const records = rows.map(row => {
    assert.equal(row.length, headers.length)
    return Object.fromEntries(headers.map((header, index) => [header, row[index]]))
  })
  const tasks = records.filter(row => row.record_type === 'task')
  assert.equal(tasks.length, 2)
  for (const task of tasks) {
    assert.equal(task.enlargements, '1')
    assert.equal(task.condition_enlargements, '')
  }
  const condition = records.find(row => row.record_type === 'condition_recovery' && row.condition === 'selective')!
  assert.equal(condition.condition_enlargements, '2')
  assert.equal(condition.enlargements, '')
})
function fixture(action: 'Preview'|'Star' = 'Preview', nextX=48, nextY=34): FileTrial {
  let run=startFileRun(createFileRun('selective'),{width:1000,height:430},0)
  const x=action==='Preview'?65:161
  run=fileAttempt(run,{x,y:34},10);run=fileAttempt(run,{x,y:34},20)
  run=fileAttempt(run,{x:nextX,y:nextY},30)
  if(run.trials.length) return run.trials[0]
  return {condition:'selective',taskId:'file-01',instructedAction:'Preview',durationMs:30,clicks:run.clicks,enlargements:run.enlargements,decisions:run.decisions}
}
test('recovery separates old area, added area, miss, wrong action, and other-button growth',()=>{
  assert.equal(analyzeTask(fixture())[0].region,'old area')
  assert.equal(analyzeTask(fixture('Preview',65))[0].region,'added area')
  assert.equal(analyzeTask(fixture('Preview',90))[0].immediateRecovery,false)
  assert.equal(analyzeTask(fixture('Preview',144))[0].nextOutcome,'wrong')
  const other=analyzeTask(fixture('Star'))[0]
  assert.equal(other.requestedGrew,false);assert.equal(other.immediateRecovery,true);assert.equal(other.region,null)
})
test('no follow-up is unavailable; legacy geometry does not suppress observed recovery',()=>{
  const task=fixture();task.clicks=task.clicks.slice(0,2)
  assert.equal(analyzeTask(task)[0].immediateRecovery,null)
  const legacy=fixture();delete legacy.decisions
  legacy.clicks.forEach(c=>{delete c.eventId;c.buttons=[]})
  const e=analyzeTask(legacy)[0]
  assert.equal(e.immediateRecovery,true);assert.equal(e.region,null);assert.equal(e.comparison,null)
})
test('trigger excluded, tasks isolated and summary denominators are explicit',()=>{
  const missing=fixture();missing.clicks=missing.clicks.slice(0,2)
  const tasks=[fixture(),fixture('Preview',65),fixture('Preview',90),fixture('Preview',144),fixture('Star'),missing]
  const run={...createFileRun('selective'),status:'complete',trials:tasks} as FileRun
  const s=recoverySummary([run])[0]
  assert.equal(s.enlargedTasks,6);assert.equal(s.completedTasks,6)
  assert.equal(s.observedNext,5);assert.equal(s.recoveries,3)
  assert.equal(s.otherObserved,1);assert.equal(s.otherRecoveries,1)
  assert.equal(s.classifiableSuccesses,2);assert.equal(s.addedAreaSuccesses,1)
  assert.equal(analyzeTask(missing)[0].immediateRecovery,null)
  assert.equal(analyzeTask(tasks[0])[0].triggerIndex,1)
  const exported=JSON.parse(encodeRuns([run]))
  assert.deepEqual(exported.recovery.summary,recoverySummary([run]))
  assert.ok(summariesCsv([run]).includes('condition_recovery'))
})
test('coverage uses inclusive square boundaries, all four outcomes and equal widths',()=>{
  const center={x:48,y:34}
  assert.equal(coverage({x:48,y:34},center,36,40),'both')
  assert.equal(coverage({x:66,y:34},center,36,32),'fixed-only')
  assert.equal(coverage({x:68,y:34},center,36,40),'locations-only')
  assert.equal(coverage({x:69,y:34},center,36,40),'neither')
  assert.equal(coverage({x:66,y:52},center,36,36),'both')
  assert.equal(coverage({x:66.01,y:34},center,36,36),'neither')
  const e=analyzeTask(fixture('Preview',65))[0]
  assert.equal(e.comparison?.fixedWidth,36);assert.equal(e.comparison?.locationWidth,40)
})
test('second growth uses immediate previous width and does not repeat initial comparison',()=>{
  let run=startFileRun(createFileRun('selective'),{width:1000,height:430},0)
  for(const [x,t] of [[65,10],[65,20],[69,30],[69,40],[65,50]]) run=fileAttempt(run,{x,y:34},t)
  const events=analyzeTask(run.trials[0])
  assert.equal(events[1].previousWidth,36);assert.equal(events[1].region,'old area');assert.equal(events[1].comparison,null)
})
