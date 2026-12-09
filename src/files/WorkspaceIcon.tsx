import type { Action } from './tasks'
export type IconName = Action | 'Folder' | 'PDF' | 'Sheet' | 'Text' | 'Outline'
export function WorkspaceIcon({ name }: { name: IconName }) {
  const paths = {
    Preview: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>,
    Star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>,
    Duplicate: <><rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/></>,
    Archive: <><path d="M4 8v12h16V8M3 4h18v4H3Z"/><path d="M9 12h6"/></>,
    Folder: <path d="M3 6h7l2 3h9v11H3ZM3 6V4h7l2 2h8v3"/>,
    PDF: <><path d="M5 2h9l5 5v15H5ZM14 2v6h5M8 13h8M8 17h6"/></>,
    Sheet: <><path d="M5 2h9l5 5v15H5ZM14 2v6h5M8 11h8v8H8ZM8 15h8M12 11v8"/></>,
    Text: <><path d="M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8M8 15h8M8 18h5"/></>,
    Outline: <><path d="M5 2h9l5 5v15H5ZM14 2v6h5M11 12h5M11 16h5M8 12h.1M8 16h.1"/></>,
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}
export const fileIcons: IconName[] = ['PDF', 'Sheet', 'Text', 'Outline']
