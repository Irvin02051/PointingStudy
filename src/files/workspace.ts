import { files, tasks } from './tasks'
import type { FileRun } from './engine'
export type Folder = 'project' | 'starred' | 'archived'
export type WorkspaceFile = typeof files[number] & { id: string; fixture: number; starred: boolean; archived: boolean }
export function scenarioFor(run: FileRun) {
  const task = tasks[run.index]
  const items: WorkspaceFile[] = files.map((file, i) => ({ ...file, id: String(i), fixture: i, starred: false, archived: false }))
  let selectedId = String(task.file)
  if (run.status === 'feedback' || run.status === 'complete') {
    if (task.action === 'Star') items[task.file].starred = true
    if (task.action === 'Archive') items[task.file].archived = true
    if (task.action === 'Duplicate') {
      selectedId = `${task.file}-copy`
      items.push({ ...items[task.file], id: selectedId, name: copyName(items[task.file].name) })
    }
  }
  return { items, selectedId }
}
export function copyName(name: string) { return name.replace(/(\.[^.]+)$/, ' copy$1') }
export function folderFiles(items: WorkspaceFile[], folder: Folder) {
  return items.filter(file => folder === 'archived' ? file.archived : !file.archived && (folder === 'project' || file.starred))
}
export function canBrowse(run: FileRun) {
  return !run.geometryChanged && ['ready', 'feedback', 'complete'].includes(run.status)
}
export function taskMessage(run: FileRun) {
  const task = tasks[run.index]
  const name = files[task.file].name
  if (run.geometryChanged) return 'Workspace size changed. Restart this run to continue.'
  if (run.status === 'ready') return 'Press Start when you’re ready.'
  if (run.status === 'paused') return 'The task is paused. Press Resume to continue.'
  if (run.status === 'feedback' || run.status === 'complete') {
    return { Preview: `${name} is open in the document preview.`, Star: `${name} added to Starred.`,
      Duplicate: `${copyName(name)} created and selected.`, Archive: `${name} moved to Archived.` }[task.action]
  }
  const last = run.clicks.at(-1)
  if (last?.outcome === 'wrong') return `You chose ${last.action}. This task asks you to ${task.action} ${name}.`
  if (last?.outcome === 'miss') return 'No action selected. Click inside an outlined icon button.'
  return 'Select the outlined icon button above its label.'
}
