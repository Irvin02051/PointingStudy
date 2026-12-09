import type { FileRun, FileTrial } from './engine'
import { replayTask, replaySummary } from './inferenceReplay'
export function PairReview({ task }: { task: FileTrial }) {
  const replay=replayTask(task)
  return <p>Offline replay — Requested action: {replay.requestedAction}. {replay.decisions?`Nearest button: ${replay.decisions.nearest} (${replay.scores!.nearest==='matched'?'matched the requested action':'picked another action'}). Selective: ${replay.decisions.selective} (${replay.scores!.selective==='matched'?'matched the requested action':replay.scores!.selective==='waited'?'waited':'picked another action'}).`:replay.status} Supporting click IDs: {replay.supportingClickIds.length?replay.supportingClickIds.map(id=>id ?? 'missing (legacy)').join(', '):'none'}.</p>
}
export function InferenceReplay({ runs }: { runs: FileRun[] }) {
  const s=replaySummary(runs)
  return <section><h3>Which button did the misses point to?</h3><p>Offline replay. A qualifying pair means the first two consecutive empty-space toolbar misses, whether or not they passed the selective checks or caused enlargement.</p><p>Completed tasks: {s.completedTasks}. Tasks with a qualifying pair: {s.qualifyingPairs} / {s.completedTasks}. Pairs with enough geometry: {s.comparablePairs} / {s.qualifyingPairs}.</p>
    <table><thead><tr><th>Rule</th><th>Matched the requested action</th><th>Picked another action</th><th>Waited</th></tr></thead><tbody>{[['Nearest button',s.nearestMatched,s.nearestOther,s.nearestWaited],['Selective',s.selectiveMatched,s.selectiveOther,s.selectiveWaited]].map(row=><tr key={row[0]}>{row.map((cell,i)=><td key={i}>{cell}{i>0?` / ${s.comparablePairs}`:''}</td>)}</tr>)}</tbody></table>
    {!s.comparablePairs && <p>No comparable pairs available.</p>}
    <p><strong>Nearest picked another action and Selective waited: {s.nearestOtherSelectiveWaited} / {s.comparablePairs}.</strong></p><p><strong>Nearest matched the requested action and Selective waited: {s.nearestMatchedSelectiveWaited} / {s.comparablePairs}.</strong></p><p>The instruction is the scoring reference; private intent was not measured. This replay does not estimate time saved or clicks under a different displayed rule.</p></section>
}
