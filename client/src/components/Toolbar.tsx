// Small file bar floating top-left over the workspace: back to the projects, the project's name
// and when it was saved, save / save as, export and the theme.
// The drawing tools and Design live in the ToolPalette strip below it.
import { useEffect, useRef, useState } from 'react'
import { ago, canSaveFiles } from '../project'
import { BackIcon, ChevronIcon, ExportIcon, MoonIcon, SunIcon } from './Icons'

interface Props {
  hasModel: boolean
  busy: boolean
  title: string
  /** The open project; null on the dev canvas, which is not saved. */
  project: { dirty: boolean; savedAt?: number } | null
  onSave: (as: boolean) => void
  onRename: (name: string) => void
  onBack: () => void
  onExport: () => void
  theme: 'light' | 'dark'
  onTheme: () => void
}

/** Re-renders every 30 s so "Saved 1 min ago" stays true. */
function useClock() {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(t)
  }, [])
}

export function Toolbar({ hasModel, busy, title, project, onSave, onRename, onBack, onExport, theme, onTheme }: Props) {
  useClock()
  const menu = useRef<HTMLDivElement>(null)
  const [renaming, setRenaming] = useState(false)
  const canSave = !!project && canSaveFiles && !busy
  const status = !project
    ? 'Sandbox: not saved'
    : project.dirty
      ? 'Unsaved changes'
      : project.savedAt
        ? `Saved ${ago(project.savedAt)}`
        : 'Not saved to a file yet'
  const state = !project ? 'sandbox' : project.dirty || !project.savedAt ? 'dirty' : 'saved'
  const run = (f: () => void) => () => (menu.current?.hidePopover(), f())

  if (!hasModel) return <header className="toolbar" role="toolbar" aria-label="File"><span className="toolbar-name">{title}</span>{themeToggle(theme, onTheme)}</header>
  return (
    <header className="toolbar" role="toolbar" aria-label="File">
      <button className="icon toolbar-back" title="Back to projects" aria-label="Back to projects" disabled={busy} onClick={onBack}>
        <BackIcon />
      </button>
      {renaming ? (
        <input
          className="toolbar-rename"
          aria-label="Project name"
          defaultValue={title}
          autoFocus
          onFocus={(e) => e.target.select()}
          onBlur={(e) => (setRenaming(false), e.target.value.trim() && onRename(e.target.value.trim()))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.currentTarget.value = title
              e.currentTarget.blur()
            }
          }}
        />
      ) : (
        <button
          className="project-pill"
          aria-haspopup="menu"
          title={project?.dirty && project.savedAt ? `Last saved ${ago(project.savedAt)}` : undefined}
          onClick={(e) => {
            // Under the whole bar, as wide as it.
            const r = e.currentTarget.closest('.toolbar')!.getBoundingClientRect()
            const m = menu.current!
            m.style.top = `${r.bottom + 6}px`
            m.style.left = `${r.left}px`
            m.style.width = `${r.width}px`
            m.togglePopover()
          }}
        >
          <span className="project-pill-text">
            <strong>{title}</strong>
            <span className="project-state" data-state={state}>
              {status}
            </span>
          </span>
          <ChevronIcon />
        </button>
      )}
      <div ref={menu} popover="auto" role="menu" className="menu project-menu">
        {project && (
          <>
            <button role="menuitem" onClick={run(() => setRenaming(true))}>
              Rename
            </button>
            <button role="menuitem" disabled={!canSave} title={canSaveFiles ? undefined : 'Needs Chrome, Edge or Chromium'} onClick={run(() => onSave(false))}>
              Save <kbd>Ctrl S</kbd>
            </button>
            <button role="menuitem" disabled={!canSave} title={canSaveFiles ? undefined : 'Needs Chrome, Edge or Chromium'} onClick={run(() => onSave(true))}>
              Save a copy… <kbd>Ctrl ⇧ S</kbd>
            </button>
            <hr />
          </>
        )}
        <button role="menuitem" onClick={run(onBack)}>
          Close project
        </button>
      </div>
      <span className="toolbar-sep" aria-hidden />
      <button className="primary" title="Export the model with the diffusers and AHUs, as IFC" disabled={busy} onClick={onExport}>
        <ExportIcon /> Export
      </button>
      {themeToggle(theme, onTheme)}
    </header>
  )
}

const themeToggle = (theme: 'light' | 'dark', onTheme: () => void) => (
  <button className="icon" title={`${theme === 'dark' ? 'Light' : 'Dark'} theme`} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={onTheme}>
    {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
  </button>
)
