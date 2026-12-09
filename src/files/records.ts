import { replayTask, replaySummary } from './inferenceReplay'
import { analyzeTask, recoverySummary } from './recovery'
import type { FileRun } from './engine'
export const storageKey = 'pointing-study-file-runs'
export function encodeRuns(runs: FileRun[]) { return JSON.stringify({ version: 1, runs, inferenceReplay: { summary: replaySummary(runs), runs: runs.filter(run=>run.status==='complete').map(run=>({runId:run.runId ?? null, condition:run.condition, tasks:run.trials.map(replayTask)})) }, recovery: { summary: recoverySummary(runs), runs: runs.map(run=>({runId:run.runId ?? null, condition:run.condition, tasks:run.trials.map(task=>({taskId:task.taskId, events:analyzeTask(task)}))})) } }) }
export function decodeRuns(text: string): FileRun[] {
  const data = JSON.parse(text)
  const runs = Array.isArray(data) ? data : data.version === 1 ? data.runs : null
  if (!Array.isArray(runs) || !runs.every(run => run && run.status === 'complete' && Array.isArray(run.trials) && ['fixed', 'large', 'selective', 'nearest', 'locations'].includes(run.condition))) throw new Error('Unsupported or damaged saved records. Existing storage was not overwritten.')
  return runs // Legacy missing fields remain missing, never reconstructed.
}
export function summariesCsv(runs: FileRun[]) {
  const rows: unknown[][] = [['session','run','participant','condition','task','duration_ms','misses','wrong_actions','enlargements','ease','predictability','distraction']]
  for (const run of runs) for (const task of run.trials) rows.push([run.sessionId,run.runId,run.participantCode,run.condition,task.taskId,task.durationMs,task.clicks.filter(c=>c.outcome==='miss').length,task.clicks.filter(c=>c.outcome==='wrong').length,task.enlargements.length,...(run.ratings ?? [null,null,null])])
  const summaries = recoverySummary(runs)
  const keys = Object.keys(summaries[0]).filter(key=>key!=='condition') as (keyof typeof summaries[number])[]
  rows[0].push('record_type',...keys.map(key=>key==='enlargements'?'condition_enlargements':key))
  for(const row of rows.slice(1)) row.push('task',...keys.map(()=>null))
  for(const summary of summaries) rows.push([null,null,null,summary.condition,...Array(8).fill(null),'condition_recovery',...keys.map(key=>summary[key])])
  const replay = replaySummary(runs)
  const replayKeys = Object.keys(replay) as (keyof typeof replay)[]
  const existingWidth = rows[0].length
  rows[0].push(...replayKeys.map(key=>'inference_'+key))
  for(const row of rows.slice(1)) row.push(...replayKeys.map(()=>null))
  const replayRow: unknown[] = Array(existingWidth).fill(null)
  replayRow[12]='inference_replay'
  rows.push([...replayRow,...replayKeys.map(key=>replay[key])])
  return rows.map(row=>row.map(value=>'"'+String(value ?? '').replaceAll('"','""')+'"').join(',')).join('\r\n')
}
export function downloadRecords(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a'); link.href = url; link.download = name
  document.body.append(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000)
}
