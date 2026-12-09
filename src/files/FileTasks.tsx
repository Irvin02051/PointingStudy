import { useLayoutEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { checkFileGeometry, continueFileRun, createFileRun, fileAttempt, pauseFileRun, resumeFileRun, startFileRun, summarizeFiles } from './engine'
import type { FileRun } from './engine'
import { fileLabels, currentConditions } from './policy'
import type { FileCondition } from './policy'
import { files, tasks } from './tasks'
import { buttonGeometries } from './geometry'
import { createToolbarClickGate } from './pointer'
import { scenarioFor, folderFiles, canBrowse, taskMessage } from './workspace'
import type { Folder } from './workspace'
import { WorkspaceIcon, fileIcons } from './WorkspaceIcon'
import { DocumentPreview } from './DocumentPreview'
import './FileTasks.css'

export function FileTasks({ run, setRun, onComplete }: { run: FileRun; setRun: Dispatch<SetStateAction<FileRun>>; onComplete: (run: FileRun) => void }) {
  const workspace = useRef<HTMLDivElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const clickGate = useRef(createToolbarClickGate())
  const [folder, setFolder] = useState<Folder>('project')
  const [browsedId, setBrowsedId] = useState<string | null>(null)
  const measure = () => ({ width: workspace.current!.clientWidth, height: workspace.current!.clientHeight })
  const resetBrowsing = () => { setFolder('project'); setBrowsedId(null) }
  useLayoutEffect(() => {
    const element = workspace.current!
    const observer = new ResizeObserver(() => setRun(current => checkFileGeometry(current, { width: element.clientWidth, height: element.clientHeight }, performance.now())))
    observer.observe(element)
    const hide = () => { if (document.hidden) setRun(current => pauseFileRun(current, performance.now())) }
    document.addEventListener('visibilitychange', hide)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', hide) }
  }, [setRun])
  const task = tasks[run.index]
  const file = files[task.file]
  const done = run.status === 'feedback' || run.status === 'complete'
  const running = run.status === 'running'
  const browse = canBrowse(run)
  const scenario = scenarioFor(run)
  const visibleFiles = folderFiles(scenario.items, folder)
  const selected = scenario.items.find(item => item.id === (browse && browsedId !== null ? browsedId : scenario.selectedId))
  const status = run.geometryChanged ? 'Restart required' : running ? 'Active' : run.status === 'paused' ? 'Paused' : done ? 'Completed' : 'Ready'
  const folders: { id: Folder; label: string; icon: 'Folder' | 'Star' | 'Archive' }[] = [
    { id: 'project', label: 'Project files', icon: 'Folder' }, { id: 'starred', label: 'Starred', icon: 'Star' }, { id: 'archived', label: 'Archived', icon: 'Archive' },
  ]
  return <main className="file-screen">
    <div className="study-controls"><h2>File tasks</h2><div className="file-condition"><label htmlFor="file-condition">Condition</label><select id="file-condition" disabled={run.status !== 'ready'} value={run.condition} onChange={event => { resetBrowsing(); setRun(createFileRun(event.target.value as FileCondition)) }}>{currentConditions.map(value => <option key={value} value={value}>{fileLabels[value]}</option>)}</select></div>
      <div className="controls">
        {run.status === 'ready' && <button className="primary" onClick={() => { resetBrowsing(); setRun(startFileRun(run, measure(), performance.now())) }}>Start</button>}
        {running && <button onClick={() => setRun(pauseFileRun(run, performance.now()))}>Pause</button>}
        {run.status === 'paused' && <button className="primary" disabled={run.geometryChanged} onClick={() => setRun(resumeFileRun(checkFileGeometry(run, measure(), performance.now()), performance.now()))}>Resume</button>}
        {run.status !== 'ready' && <button onClick={() => { resetBrowsing(); setRun(createFileRun(run.condition)) }}>Restart</button>}
      </div><span className="practice-label">Practice run</span>
    </div>
    <section className="task-banner" aria-label="Current file task">
      <div className="task-copy"><h3>{task.action} {file.name}</h3><p>The file is already selected. Choose {task.action} from the toolbar.</p><p className="task-feedback" role="status">{taskMessage(run)}</p></div>
      <div className="task-progress"><div><span className={`run-status ${running ? 'is-active' : ''}`}>{status}</span><span>Task {run.index + 1} of {tasks.length}</span></div>
        {run.status === 'feedback' ? <button className="primary" disabled={run.geometryChanged} onClick={() => { const next = continueFileRun(checkFileGeometry(run, measure(), performance.now()), performance.now()); resetBrowsing(); setRun(next); if (next.status === 'complete') onComplete(next) }}>{run.index === tasks.length - 1 ? 'View results' : 'Continue'}</button> : <span className="task-completed">{run.trials.length} completed</span>}
      </div>
    </section>
    <div className="file-workspace" ref={workspace}>
      <div className="workspace-heading"><div><h3>Project files</h3><p>Documents <span>/</span> CSE 518</p></div><span className="demo-label">Demo workspace</span></div>
      <div className="workspace-body">
        <aside className="folder-sidebar" aria-label="Workspace folders"><p className="sidebar-caption">WORKSPACE</p>{folders.map(item => <button key={item.id} disabled={!browse} aria-current={folder === item.id ? 'page' : undefined} title={!browse ? 'Folders are locked during a task' : item.label} onClick={() => { setFolder(item.id); setBrowsedId(folderFiles(scenario.items, item.id)[0]?.id ?? '') }}><WorkspaceIcon name={item.icon}/><span>{item.label}</span><small>{folderFiles(scenario.items, item.id).length}</small></button>)}<p className="sidebar-note">{browse ? 'Local demonstration files' : 'Folders locked during task'}</p></aside>
        <section className="file-browser" aria-label="File list and actions">
          <div className="toolbar-strip"><div className="file-toolbar" ref={toolbar} aria-label="File actions"
            onPointerDown={event => clickGate.current.pointerDown(event)} onPointerCancel={() => clickGate.current.cancel()}
            onClick={event => {
              if (!clickGate.current.click(event.nativeEvent)) return
              const bounds = toolbar.current!.getBoundingClientRect()
              const now = performance.now()
              setRun(fileAttempt(checkFileGeometry(run, measure(), now), { x: event.clientX - bounds.left, y: event.clientY - bounds.top }, now))
            }}>
            {buttonGeometries(run.assistance.sizes).map(button => <div key={button.action}><button type="button" className="file-action" aria-label={button.action} title={button.action} disabled={!running || run.geometryChanged} style={{ left: button.x, top: button.y, width: button.size, height: button.size }}><WorkspaceIcon name={button.action}/></button><span className="action-label" style={{ left: button.x }}>{button.action}</span></div>)}
          </div></div>
          <div className="file-table-scroll"><table className="document-table"><colgroup><col className="name-column"/><col className="type-column"/><col className="size-column"/></colgroup><thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Size</th></tr></thead><tbody>{visibleFiles.map(item => <tr key={item.id} className={item.id === selected?.id ? 'selected-file' : undefined}><td><button className="file-name" disabled={!browse} aria-pressed={item.id === selected?.id} onClick={() => setBrowsedId(item.id)}><WorkspaceIcon name={fileIcons[item.fixture]}/><span>{item.name}</span>{item.starred && <span className="star-mark" aria-label="Starred"><WorkspaceIcon name="Star"/></span>}</button></td><td>{item.type}</td><td>{item.size}</td></tr>)}</tbody></table>{!visibleFiles.length && <p className="folder-empty">No {folder === 'archived' ? 'archived' : folder === 'starred' ? 'starred' : ''} files in this scenario.</p>}</div>
          <div className="file-list-footer"><span>{visibleFiles.length} files</span><span>{browse ? 'Select a file to inspect' : 'Task file selected for you'}</span></div>
        </section>
        <DocumentPreview file={selected} opened={done && task.action === 'Preview' && selected?.fixture === task.file}/>
      </div>
    </div>
    <footer><p>{fileLabels[run.condition]} condition</p><p>Simulated files · Changes reset with each task</p></footer>
  </main>
}
export function FileResults({ history }: { history: FileRun[] }) {
  return <section className="file-results"><h3>File tasks</h3>{history.length ? <div className="table-wrap"><table><thead><tr>{['Condition', 'Completed tasks', 'Mean time', 'Empty-space misses', 'Wrong actions', 'Enlargements', 'Other-action enlargements'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{history.map((run, i) => { const stats = summarizeFiles(run); return <tr key={i}><td>{fileLabels[run.condition]}</td><td>{stats.completed} / 8</td><td>{Math.round(stats.meanMs)} ms</td><td>{stats.misses}</td><td>{stats.wrong}</td><td>{stats.enlargements}</td><td>{stats.otherEnlargements}</td></tr> })}</tbody></table></div> : <p className="empty">No completed file-task runs yet.</p>}<p className="result-note">Other-action enlargements count buttons other than the instructed action. Completion feedback and paused time are excluded.</p></section>
}
