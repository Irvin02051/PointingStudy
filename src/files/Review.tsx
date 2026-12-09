import { InferenceReplay, PairReview } from './ReplayPanel'
import { analyzeTask, recoverySummary, recoveryText } from './recovery'
import { useState } from 'react'
import type { FileRun, FileTrial } from './engine'
import { fileLabels } from './policy'
function TaskReview({ task }: { task: FileTrial }) {
  const [index, setIndex] = useState(0)
  const click = task.clicks[index]
  if (!click) return <details><summary>{task.taskId}</summary><p>No click records available.</p><PairReview task={task}/>{analyzeTask(task).map((event,i)=><p key={i}>{recoveryText(event)}</p>)}</details>
  return <details><summary>{task.taskId} · {task.instructedAction} · {Math.round(task.durationMs)} ms</summary>
    {analyzeTask(task).map((event,i)=><p key={i}>{recoveryText(event)}</p>)}
    <PairReview task={task}/>
    <label>Inspect click <select value={index} onChange={e=>setIndex(Number(e.target.value))}>{task.clicks.map((c,i)=><option key={i} value={i}>{i+1}: {c.outcome} · {Math.round(c.elapsedMs)} ms</option>)}</select></label>
    <svg viewBox="0 0 384 96" style={{display:'block',width:576,maxWidth:'100%',background:'white',border:'1px solid #aaa',margin:'12px 0'}} aria-label="Recorded toolbar and clicks">
      {(click.buttons ?? []).map(b=><g key={b.action}><rect x={b.x-b.size/2} y={b.y-b.size/2} width={b.size} height={b.size} fill="none" stroke="#555"/><text x={b.x} y={80} textAnchor="middle" fontSize="9">{b.action}</text></g>)}
      {task.clicks.map((c,i)=><circle key={i} cx={c.x} cy={c.y} r={i===index?4:2} fill={c.outcome==='correct'?'#22785e':c.outcome==='wrong'?'#b26816':'#b53e43'} opacity={i===index?1:.4}><title>Click {i+1}: {c.outcome}</title></circle>)}
    </svg><p>Green: correct · Amber: wrong action · Red: empty space. Outlines show geometry before the selected click.</p>
    <p>Candidate: {click.candidate ?? 'none'} · Rejection: {click.rejectionReason ?? (click.proximityRejected?'distant':click.ambiguityRejected?'ambiguous':'none')} · Event: {click.eventId ?? 'missing (legacy)'}</p>
    {task.decisions ? task.decisions.map((d,i)=><div key={i}><p>{d.action}: required {d.requiredWidth}px; selected {d.selectedWidth}px; {d.previousWidth} → {d.resultingWidth}px. Cap reached: {String(d.capReached)}; requirement exceeded cap: {String(d.exceededCap)}.</p>{d.supportingEventIds.map(id=><button key={id} onClick={()=>{const n=task.clicks.findIndex(c=>c.eventId===id);if(n>=0)setIndex(n)}}>Inspect supporting click {task.clicks.findIndex(c=>c.eventId===id)+1}</button>)}</div>) : <p>Sizing evidence unavailable in this legacy record.</p>}
  </details>
}
export function RunReview({ runs, onRatings }: { runs: FileRun[]; onRatings: (index: number, ratings: (number|null)[])=>void }) {
  return <section><InferenceReplay runs={runs}/><h3>Post-enlargement recovery</h3><p>Coverage compares the same recorded click under two possible widths. Only the displayed condition has an observed user outcome.</p>
    {recoverySummary(runs).map(s=>{const ratio=(n:number,d:number)=>d?`${n} / ${d}`:s.enlargements?'Unavailable':'No enlargements';return <div key={s.condition}><h4>{fileLabels[s.condition]}</h4><p>Tasks with growth: {s.completedTasks?`${s.enlargedTasks} / ${s.completedTasks}`:'Unavailable'} · Immediate recoveries: {ratio(s.recoveries,s.observedNext)} · Recovery after a different button grew: {ratio(s.otherRecoveries,s.otherObserved)} · Added-area successes: {ratio(s.addedAreaSuccesses,s.classifiableSuccesses)}</p><p>Recorded-click coverage ({s.comparisons} classifiable): both {s.both}; fixed-step only {s.fixedOnly}; miss-location only {s.locationsOnly}; neither {s.neither}. {!s.comparisons && (s.enlargements?'Unavailable':'No enlargements')}</p></div>})}
    <h3>File-task review and post-run ratings</h3>{runs.map((run,index)=><details key={run.runId ?? index} open={index===runs.length-1}><summary>{fileLabels[run.condition]} · {run.participantCode ?? 'Anonymous code missing (legacy)'} · Run {index+1}</summary>
    <p>Ratings can be skipped; skipped values are stored as missing.</p>
    {['How easy was it to select the requested controls?|Very difficult|Very easy','How predictable did the toolbar feel?|Very unpredictable|Very predictable','How distracting, if at all, did you find the toolbar?|Not at all distracting|Very distracting'].map((question,i)=>{const [label,low,high]=question.split('|');return <p key={label}><label>{label} <select value={run.ratings?.[i] ?? ''} onChange={e=>{const ratings=[...(run.ratings ?? [null,null,null])];ratings[i]=e.target.value?Number(e.target.value):null;onRatings(index,ratings)}}><option value="">Skip / missing</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}{n===1?' — '+low:n===5?' — '+high:''}</option>)}</select></label></p>})}
    {run.trials.map(task=><TaskReview key={task.taskId} task={task}/>)}
  </details>)}</section>
}
