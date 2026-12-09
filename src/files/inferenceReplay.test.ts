import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { FileClick, FileTrial, FileRun } from './engine'
import { createFileRun } from './engine'
import { buttonGeometries } from './geometry'
import { freshAssistance } from './policy'
import { replayTask, replaySummary, replayDecisions } from './inferenceReplay'
import { encodeRuns, summariesCsv } from './records'
function click(x:number,y=34,outcome:FileClick['outcome']='miss'):FileClick { return {x,y,outcome,elapsedMs:0,eventId:crypto.randomUUID(),buttons:buttonGeometries(freshAssistance().sizes),action:outcome==='wrong'?'Star':null,candidate:null,proximityRejected:false,ambiguityRejected:false} }
function task(clicks:FileClick[]):FileTrial { return {condition:'fixed',taskId:'t',instructedAction:'Preview',durationMs:100,clicks,enlargements:[]} }
function run(trials:FileTrial[]):FileRun {return {...createFileRun('fixed'),status:'complete',trials}}
test('agreement includes pairs that caused no live enlargement; scoring follows inference',()=>{
  const t=task([click(65),click(65)])
  assert.deepEqual(replayTask(t).decisions,{nearest:'Preview',selective:'Preview'})
  assert.equal(replayTask(t).scores?.nearest,'matched')
  assert.deepEqual(replayTask({...t,instructedAction:'Archive'}).decisions,replayTask(t).decisions)
  assert.equal(replayTask({...t,instructedAction:'Archive'}).scores?.selective,'other')
})
test('both waiting cases and denominators include distant pairs',()=>{
  const runs=[run([task([click(144,94),click(144,94)]),task([click(48,94),click(48,94)]),task([click(65),click(65)])])]
  const s=replaySummary(runs)
  assert.equal(s.completedTasks,3);assert.equal(s.qualifyingPairs,3);assert.equal(s.comparablePairs,3)
  assert.equal(s.nearestOtherSelectiveWaited,1);assert.equal(s.nearestMatchedSelectiveWaited,1)
  assert.equal(s.selectiveWaited,2);assert.equal(s.nearestWaited,0)
})
test('a button hit breaks the sequence; first pair never crosses tasks or skips unavailable evidence',()=>{
  assert.equal(replayTask(task([click(65),click(144,34,'wrong'),click(65)])).status,'No consecutive misses')
  assert.equal(replaySummary([run([task([click(65)]),task([click(65)])])]).qualifyingPairs,0)
  const missing=click(65);missing.buttons=[]
  assert.equal(replayTask(task([missing,click(65),click(65),click(65)])).status,'Geometry unavailable')
  assert.equal(replaySummary([run([task([missing,click(65)])])]).comparablePairs,0)
})
test('selective uses same-button checks and each click geometry; nearest ties use toolbar order',()=>{
  assert.equal(replayDecisions([click(65),click(161)])?.selective,'Wait')
  const a=click(65),b=click(96);b.buttons.reverse()
  assert.equal(replayDecisions([a,b])?.nearest,'Preview')
  assert.equal(replayDecisions([a,b])?.selective,'Wait')
  const moved=click(65);moved.buttons=moved.buttons.map(b=>({...b,x:b.x+200}))
  assert.equal(replayDecisions([moved,click(65)])?.selective,'Wait')
})
test('legacy missing IDs are not invented and exports reuse counts with unique CSV headers',()=>{
  const a=click(65);delete a.eventId
  const runs=[run([task([a,click(65)])])]
  const replay=replayTask(runs[0].trials[0])
  assert.equal(replay.supportingClickIds[0],null)
  const json=JSON.parse(encodeRuns(runs))
  assert.deepEqual(json.inferenceReplay.summary,replaySummary(runs))
  assert.deepEqual(json.inferenceReplay.runs[0].tasks[0],replay)
  const rows=summariesCsv(runs).split('\r\n').map(line=>Array.from(line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g),m=>m[1]))
  const headers=rows[0];assert.equal(new Set(headers).size,headers.length)
  assert.ok(rows.every(row=>row.length===headers.length))
  const summary=rows.find(row=>row[headers.indexOf('record_type')]==='inference_replay')!
  assert.equal(summary[headers.indexOf('inference_comparablePairs')],'1')
})
