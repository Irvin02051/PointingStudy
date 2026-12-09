import { encodeRuns, decodeRuns, summariesCsv, downloadRecords, storageKey } from './files/records'
import { RunReview } from './files/Review'
import { FileTasks, FileResults } from './files/FileTasks'
import { createFileRun, pauseFileRun } from './files/engine'
import type { FileRun } from './files/engine'
import { useLayoutEffect, useRef, useState } from 'react'
import { attempt, centerFor, checkGeometry, createRun, labels, pause, resume, start, summarize, trialCount } from './study'
import type { Condition, Geometry, Run } from './study'

function geometry(element: HTMLElement): Geometry {
  return { width: element.clientWidth, height: element.clientHeight }
}

export default function App() {
  const [page, setPage] = useState<'practice' | 'files' | 'results'>('practice')
  const [run, setRun] = useState(() => createRun('adaptive'))
  const [history, setHistory] = useState<Run[]>([])
  const [fileRun, setFileRun] = useState(() => createFileRun('selective'))
  const [saved] = useState(() => { try { const raw = localStorage.getItem(storageKey); return { runs: raw ? decodeRuns(raw) : [], error: '' } } catch (error) { return { runs: [], error: String(error) } } })
  const [fileHistory, setFileHistory] = useState<FileRun[]>(saved.runs)
  const [storageError, setStorageError] = useState(saved.error)
  function saveHistory(runs: FileRun[]) {
    setFileHistory(runs)
    if (saved.error) { setStorageError(saved.error); return }
    try { localStorage.setItem(storageKey, encodeRuns(runs)); setStorageError('') } catch (error) { setStorageError('Could not save locally: ' + String(error)) }
  }
  function exportHistory(csv: boolean) {
    try { downloadRecords(csv ? 'file-task-summaries.csv' : 'file-task-events.json', csv ? summariesCsv(fileHistory) : encodeRuns(fileHistory), csv ? 'text/csv' : 'application/json') } catch (error) { setStorageError('Export failed: ' + String(error)) }
  }
  const area = useRef<HTMLDivElement>(null)
  const running = run.status === 'running'
  const locked = run.status !== 'ready'

  useLayoutEffect(() => {
    const element = area.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const now = performance.now()
      setRun(current => checkGeometry(current, geometry(element), now))
    })
    observer.observe(element)
    const onVisibility = () => {
      if (document.hidden) setRun(current => pause(current, performance.now()))
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', onVisibility) }
  }, [page])

  function navigate(next: 'practice' | 'files' | 'results') {
    setRun(current => pause(current, performance.now()))
    setFileRun(current => pauseFileRun(current, performance.now()))
    setPage(next)
  }
  function reset() { setRun(createRun(run.condition)) }
  const center = centerFor(run.trials.length, run.geometry)

  return <div className={`shell ${page === 'files' ? 'file-page' : ''}`}>
    <header><h1>Pointing Study</h1><span>Research prototype</span></header>
    <nav aria-label="Main navigation">
      <button aria-current={page === 'practice' ? 'page' : undefined} onClick={() => navigate('practice')}>Pointing task</button>
      <button aria-current={page === 'files' ? 'page' : undefined} onClick={() => navigate('files')}>File tasks</button>
      <button aria-current={page === 'results' ? 'page' : undefined} onClick={() => navigate('results')}>Results</button>
    </nav>
    {page === 'practice' ? <main>
      <h2>Select the teal target</h2>
      <p className="instruction">Click the target as accurately and quickly as you can.</p>
      <div className="condition-row"><label htmlFor="condition">Condition</label>
        <select id="condition" value={run.condition} disabled={locked} onChange={event => setRun(createRun(event.target.value as Condition))}>
          {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select><span>12 trials per run</span>
      </div>
      <div ref={area} className={`task-area ${running ? 'active' : ''}`} aria-label="Pointing task area" onClick={event => {
        if (!area.current || event.detail === 0) return
        const bounds = area.current.getBoundingClientRect()
        const now = performance.now()
        const checked = checkGeometry(run, geometry(area.current), now)
        const next = attempt(checked, { x: event.clientX - bounds.left - area.current.clientLeft, y: event.clientY - bounds.top - area.current.clientTop }, now)
        setRun(next)
        if (next.status === 'complete' && run.status !== 'complete') {
          setHistory(previous => [...previous, next])
          setPage('results')
        }
      }}>
        <button className="target" type="button" aria-label={`Teal target, trial ${Math.min(run.trials.length + 1, trialCount)}`} disabled={!running}
          style={{ width: run.diameter, height: run.diameter, left: run.status === 'ready' ? '63%' : center.x, top: run.status === 'ready' ? '51%' : center.y }} />
        {!running && <p className="area-notice">{run.geometryChanged ? 'Task area changed. Restart to begin with the new geometry.' : run.status === 'ready' ? 'Press Start when you’re ready.' : run.status === 'complete' ? 'Run complete. View your practice results.' : 'Paused. Resume when you’re ready.'}</p>}
      </div>
      <div className="trial-row">
        <p aria-live="polite">{run.status === 'ready' ? '0 of 12 trials completed' : run.status === 'complete' ? '12 of 12 trials completed' : `Trial ${run.trials.length + 1} of 12`}<span className="progress-detail">{run.status === 'paused' ? 'Paused' : running ? `${run.trials.length} completed` : 'Practice run'}</span></p>
        <div className="controls">
          {run.status === 'ready' && <button className="primary" onClick={() => { if (area.current) setRun(start(run, geometry(area.current), performance.now())) }}>Start</button>}
          {running && <button onClick={() => setRun(pause(run, performance.now()))}>Pause</button>}
          {run.status === 'paused' && <button disabled={run.geometryChanged} onClick={() => {
            if (area.current) setRun(resume(checkGeometry(run, geometry(area.current), performance.now()), performance.now()))
          }}>Resume</button>}
          {locked && <button onClick={reset}>Restart</button>}
        </div>
      </div>
      <footer><p aria-live="polite">{labels[run.condition]} condition · {run.diameter} px diameter</p><p>{run.condition === 'adaptive' ? 'Enlarges after 2 and 4 misses · Resets each trial' : 'Target size stays fixed throughout the run'}</p></footer>
    </main> : page === 'files' ? <FileTasks run={fileRun} setRun={setFileRun} onComplete={completed => { saveHistory([...fileHistory, completed]); setPage('results') }} /> : <main>
      <h2>Practice results</h2>
      <p className="instruction">Your completed runs, measured from actual selections.</p>
      <h3>Pointing task</h3>
      {history.length ? <div className="table-wrap"><table><thead><tr><th>Condition</th><th>Completed trials</th><th>Mean selection time</th><th>Total misses</th><th>Miss percentage</th></tr></thead><tbody>
        {history.map((result, index) => { const stats = summarize(result.trials); return <tr key={index}><td>{labels[result.condition]}</td><td>{stats.completed} / 12</td><td>{Math.round(stats.meanMs)} ms</td><td>{stats.misses}</td><td>{stats.missPercentage.toFixed(1)}%</td></tr> })}
      </tbody></table></div> : <p className="empty">No completed runs yet. Complete 12 trials to see your practice results.</p>}
      <p className="result-note">Miss percentage = misses ÷ all task clicks × 100. Paused time is excluded. Results are kept only while this page is open.</p>
      <FileResults history={fileHistory} />
      {storageError && <p role="alert">{storageError} Current runs remain available in memory for export.</p>}
      <button onClick={()=>exportHistory(false)}>Export detailed JSON</button> <button onClick={()=>exportHistory(true)}>Export task CSV</button>
      <RunReview runs={fileHistory} onRatings={(index,ratings)=>saveHistory(fileHistory.map((run,i)=>i===index?{...run,ratings}:run))}/>
      <button className="primary" onClick={() => { if (run.status === 'complete') reset(); setPage('practice') }}>{run.status === 'paused' ? 'Return to practice' : 'Try pointing task'}</button>
      <button className="file-return" onClick={() => { if (fileRun.status === 'complete') setFileRun(createFileRun(fileRun.condition)); navigate('files') }}>Try file tasks</button>
    </main>}
  </div>
}
